using System.Collections;
using System.Collections.Generic;
using System.Linq;
using CodeDungeon.Bridge;
using CodeDungeon.Interaction;
using CodeDungeon.Player;
using CodeDungeon.Presentation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>Plays the real Graveyard scene through the page's messages.</summary>
    public class LevelDirectorTests
    {
        private readonly List<string> _sent = new();
        private LevelDirector _director;
        private ThirdPersonMotor _motor;
        private PlayerInputReader _input;
        private GateView _gate;
        private MonsterView[] _monsters;

        [UnitySetUp]
        public IEnumerator LoadScene()
        {
            _sent.Clear();
            Time.captureDeltaTime = 1f / 30f;
            yield return SceneManager.LoadSceneAsync("Graveyard", LoadSceneMode.Single);
            _director = Object.FindFirstObjectByType<LevelDirector>();
            _motor = Object.FindFirstObjectByType<ThirdPersonMotor>();
            _input = _motor.GetComponent<PlayerInputReader>();
            _gate = Object.FindFirstObjectByType<GateView>();
            _monsters = Object.FindObjectsByType<MonsterView>(FindObjectsSortMode.None).OrderBy(m => m.transform.position.z).ToArray();
            Object.FindFirstObjectByType<WorldBridge>().MessageSent += _sent.Add;
            yield return null;
            _sent.Clear();
        }

        [UnityTearDown]
        public IEnumerator UnloadScene()
        {
            Time.captureDeltaTime = 0f;
            Scene loaded = SceneManager.GetSceneByName("Graveyard");
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterGraveyard" + Time.frameCount));
            yield return SceneManager.UnloadSceneAsync(loaded);
        }

        private static void FromPage(string method, string json = "{}") => GameObject.Find("WorldBridge").SendMessage(method, json);

        private static void Start(params bool[] beaten) => FromPage("StartLevel", "{\"levelId\":\"py.one\",\"monsters\":[" +
            string.Join(",", beaten.Select((b, i) => $"{{\"challengeId\":\"c{i + 1}\",\"beaten\":{(b ? "true" : "false")}}}")) + "]}");

        private static void Outcome(string id, string outcome) =>
            FromPage("PlayOutcome", $"{{\"challengeId\":\"{id}\",\"outcome\":\"{outcome}\"}}");

        private void StandAt(Vector3 position)
        {
            var controller = _motor.GetComponent<CharacterController>();
            controller.enabled = false;
            _motor.transform.position = position;
            controller.enabled = true;
        }

        private IEnumerator Meet(int index)
        {
            StandAt(_monsters[index].transform.position + new Vector3(0f, 0.1f, -4f));
            yield return Until(() => _sent.Any(m => m.Contains("MonsterEngaged") && m.Contains($"\"c{index + 1}\"")));
        }

        private static IEnumerator Until(System.Func<bool> done)
        {
            for (int i = 0; i < 400 && !done(); i++)
                yield return null;
            Assert.That(done(), Is.True, "timed out");
        }

        [UnityTest]
        public IEnumerator Monster_RisesAndTakesTheControlsWhenThePlayerComesNear()
        {
            Start(false, false, false);
            Assert.That(_monsters.Select(m => m.State), Is.All.EqualTo(MonsterState.Buried));
            yield return Meet(0);
            Assert.That(_sent, Is.EqualTo(new[] { "{\"event\":\"MonsterEngaged\",\"payload\":{\"challengeId\":\"c1\"}}" }));
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Fighting));
            Assert.That(_input.enabled, Is.False);
        }

        [UnityTest]
        public IEnumerator Monster_StaysBuriedUntilThePageStartsTheLevel()
        {
            StandAt(_monsters[0].transform.position + new Vector3(0f, 0.1f, -3f));
            yield return new WaitForSeconds(1f);
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Buried));
            Assert.That(_sent, Is.Empty);
        }

        [UnityTest]
        public IEnumerator Miss_KeepsFightingAndHitBeats()
        {
            Start(false, false, false);
            yield return Meet(0);
            Outcome("c1", "miss");
            yield return new WaitForSeconds(2f);
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Fighting));
            Outcome("c1", "hit");
            yield return Until(() => _monsters[0].State == MonsterState.Beaten);
            Assert.That(_input.enabled, Is.False, "the page still shows the explanation");
            FromPage("ClosePanel");
            yield return null;
            Assert.That(_input.enabled, Is.True);
            Assert.That(_director.Engaged, Is.Null);
            Assert.That(_gate.State, Is.EqualTo(GateState.Sealed));
        }

        [UnityTest]
        public IEnumerator Outcome_ForAnotherMonsterOrNoFightChangesNothing()
        {
            Start(false, false, false);
            Outcome("c1", "hit");
            yield return new WaitForSeconds(1f);
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Buried));
            yield return Meet(0);
            Outcome("c2", "hit");
            yield return new WaitForSeconds(2f);
            Assert.That(_monsters.Select(m => m.State),
                Is.EqualTo(new[] { MonsterState.Fighting, MonsterState.Buried, MonsterState.Buried }));
        }

        [UnityTest]
        public IEnumerator SteppingBack_LeavesTheMonsterWaitingAndTheFightCanRestart()
        {
            Start(false, false, false);
            yield return Meet(0);
            FromPage("ClosePanel");
            yield return new WaitForSeconds(1f);
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Risen));
            Assert.That(_input.enabled, Is.True);
            _sent.Clear();
            _monsters[0].Fight.Use();
            yield return Until(() => _sent.Count > 0);
            Assert.That(_sent[0], Does.Contain("MonsterEngaged").And.Contain("c1"));
        }

        [UnityTest]
        public IEnumerator ClosingThePanelMidSpell_KeepsTheWin()
        {
            Start(false, false, false);
            yield return Meet(0);
            Outcome("c1", "hit");
            yield return null;
            FromPage("ClosePanel");
            yield return null;
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Beaten));
        }

        [UnityTest]
        public IEnumerator Refresh_ShowsBeatenMonstersAndStartsBeforeTheNext()
        {
            Start(true, false, false);
            yield return null;
            Assert.That(_monsters[0].State, Is.EqualTo(MonsterState.Beaten));
            float z = _motor.transform.position.z;
            Assert.That(z, Is.GreaterThan(_monsters[0].transform.position.z).And.LessThan(_monsters[1].transform.position.z - 5f));
            yield return new WaitForSeconds(1f);
            Assert.That(_sent, Is.Empty, "the next fight waits for the player to walk up");
        }

        [UnityTest]
        public IEnumerator Gate_OpensOnlyWhenEveryMonsterIsBeaten()
        {
            Start(true, true, false);
            Assert.That(_gate.State, Is.EqualTo(GateState.Sealed));
            yield return Meet(2);
            Outcome("c3", "hit");
            yield return Until(() => _gate.State == GateState.Open);
            FromPage("ClosePanel");
            _sent.Clear();
            _gate.GetComponent<Interactable>().Use();
            yield return Until(() => _sent.Count > 0);
            Assert.That(_sent[0], Is.EqualTo("{\"event\":\"GateReached\",\"payload\":{\"levelId\":\"py.one\"}}"));
            yield return new WaitForSeconds(5f);
            Assert.That(_input.enabled, Is.False, "the victory panel is open");
        }

        [UnityTest]
        public IEnumerator Rune_OpensItsPartOncePerUse()
        {
            Start(false, false, false);
            RuneStone[] runes = Object.FindObjectsByType<RuneStone>(FindObjectsSortMode.None).OrderBy(r => r.transform.position.z).ToArray();
            Assert.That(runes, Has.Length.EqualTo(2));
            runes[1].GetComponent<Interactable>().Use();
            runes[1].GetComponent<Interactable>().Use();
            yield return null;
            Assert.That(_sent, Is.EqualTo(new[] { "{\"event\":\"RuneTouched\",\"payload\":{\"index\":1}}" }));
            Assert.That(runes[1].IsRead, Is.True);
            Assert.That(_input.enabled, Is.False);
            FromPage("ClosePanel");
            Assert.That(_input.enabled, Is.True);
        }

        [UnityTest]
        public IEnumerator Hero_WalksThePathFromStartToTheFirstFight()
        {
            Start(false, false, false);
            Vector3 goal = _monsters[0].transform.position;
            _input.enabled = false; // drive the motor directly
            _motor.SetCamera(null);
            for (int i = 0; i < 600 && _director.Engaged == null; i++)
            {
                Vector3 way = goal - _motor.transform.position;
                _motor.SetMoveInput(new Vector2(way.x, way.z).normalized);
                yield return null;
            }
            Assert.That(_director.Engaged, Is.EqualTo(_monsters[0]), "something blocks the path");
        }

        [UnityTest]
        public IEnumerator BadMessages_AreReported()
        {
            FromPage("StartLevel", "nope");
            FromPage("PlayOutcome", "{\"challengeId\":\"c1\",\"outcome\":\"win\"}");
            yield return null;
            Assert.That(_sent, Is.EqualTo(new[]
            {
                "{\"event\":\"WorldError\",\"payload\":{\"code\":\"bad_level\"}}",
                "{\"event\":\"WorldError\",\"payload\":{\"code\":\"bad_outcome\"}}"
            }));
        }
    }
}

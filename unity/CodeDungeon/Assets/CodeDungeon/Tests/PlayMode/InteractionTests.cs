using System.Collections;
using System.Linq;
using CodeDungeon.Camera;
using CodeDungeon.Interaction;
using CodeDungeon.Player;
using CodeDungeon.Presentation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UI;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>Plays the real OvergrownGate scene: examine points, prompt and gate.</summary>
    public class InteractionTests : InputTestFixture
    {
        private const string SceneName = "OvergrownGate";

        private Keyboard _keyboard;
        private Gamepad _gamepad;
        private ThirdPersonMotor _motor;
        private PlayerInputReader _reader;
        private GateView _gate;
        private GateRevealCamera _reveal;
        private int _enterRequests;

        public override void Setup()
        {
            base.Setup();
            _keyboard = InputSystem.AddDevice<Keyboard>();
            InputSystem.AddDevice<Mouse>();
            _gamepad = InputSystem.AddDevice<Gamepad>();
            Time.captureDeltaTime = 1f / 60f;
            _enterRequests = 0;
        }

        public override void TearDown()
        {
            Time.captureDeltaTime = 0f;
            base.TearDown();
        }

        [UnityTearDown]
        public IEnumerator UnloadScene()
        {
            Scene loaded = SceneManager.GetSceneByName(SceneName);
            if (!loaded.isLoaded)
                yield break;
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterInteraction" + Time.frameCount));
            yield return SceneManager.UnloadSceneAsync(loaded);
        }

        private IEnumerator LoadScene()
        {
            yield return SceneManager.LoadSceneAsync(SceneName, LoadSceneMode.Single);
            _motor = Object.FindFirstObjectByType<ThirdPersonMotor>();
            _reader = _motor.GetComponent<PlayerInputReader>();
            _gate = Object.FindFirstObjectByType<GateView>();
            _reveal = Object.FindFirstObjectByType<GateRevealCamera>();
            Assert.That(_gate, Is.Not.Null, "the scene needs a gate");
            _gate.EnterRequested += () => _enterRequests++;
            yield return new WaitForSeconds(0.3f);
        }

        private IEnumerator StandAt(Vector3 position)
        {
            var controller = _motor.GetComponent<CharacterController>();
            controller.enabled = false;
            _motor.transform.position = new Vector3(position.x, 0.1f, position.z);
            controller.enabled = true;
            yield return null;
            yield return null;
        }

        private IEnumerator StandAtGate(GateState state)
        {
            yield return LoadScene();
            _gate.SetState(state);
            yield return StandAt(_gate.transform.position + Vector3.back * 2f);
        }

        private IEnumerator PressInteract()
        {
            Press(_keyboard.eKey);
            yield return null;
            Release(_keyboard.eKey);
            yield return null;
        }

        /// <summary>The visible text of a UI panel, or null when it is hidden.</summary>
        private static string Shown(string panel)
        {
            Text text = Object.FindObjectsByType<Text>(FindObjectsInactive.Exclude, FindObjectsSortMode.None)
                .FirstOrDefault(t => t.transform.parent.name == panel);
            return text != null ? text.text : null;
        }

        private static Interactable[] ExaminePoints() =>
            Object.FindObjectsByType<Interactable>(FindObjectsSortMode.None)
                .Where(i => i.GetComponent<GateView>() == null).ToArray();

        private float DoorAngle() => Quaternion.Angle(Quaternion.identity, _gate.transform.Find("LeftDoor").localRotation);

        // ---- examine points --------------------------------------------------------------------

        [UnityTest]
        public IEnumerator Prompt_ShowsOnlyWithinRange()
        {
            yield return LoadScene();
            Assert.That(Shown("PromptPanel"), Is.Null, "no prompt at the spawn point");

            foreach (Interactable point in ExaminePoints())
            {
                Vector3 away = Vector3.back;
                yield return StandAt(point.transform.position + away * (point.Range - 0.2f));
                Assert.That(Shown("PromptPanel"), Is.EqualTo("E: Examine"), $"inside the range of {point.name}");
                yield return StandAt(point.transform.position + away * (point.Range + 0.2f));
                Assert.That(Shown("PromptPanel"), Is.Null, $"outside the range of {point.name}");
            }
        }

        [UnityTest]
        public IEnumerator Examine_ThreePointsEachShowTheirOwnLine()
        {
            yield return LoadScene();
            Interactable[] points = ExaminePoints();
            Assert.That(points, Has.Length.EqualTo(3));
            Assert.That(points.Select(p => p.Message).Distinct().Count(), Is.EqualTo(3));

            foreach (Interactable point in points)
            {
                yield return StandAt(point.transform.position + Vector3.back * (point.Range - 0.3f));
                Assert.That(Shown("MessagePanel"), Is.Null, "closed until examined");
                yield return PressInteract();
                Assert.That(Shown("MessagePanel"), Is.EqualTo(point.Message).And.Not.Empty);
                Assert.That(Shown("PromptPanel"), Is.EqualTo("E: Close"));
                yield return PressInteract();
                Assert.That(Shown("MessagePanel"), Is.Null, "a second press closes it");
            }
        }

        [UnityTest]
        public IEnumerator Examine_WalkingAwayClosesTheMessage()
        {
            yield return LoadScene();
            Interactable point = ExaminePoints()[0];
            yield return StandAt(point.transform.position + Vector3.back * (point.Range - 0.3f));
            yield return PressInteract();
            Assert.That(Shown("MessagePanel"), Is.Not.Null);
            yield return StandAt(point.transform.position + Vector3.back * (point.Range + 1f));
            Assert.That(Shown("MessagePanel"), Is.Null);
        }

        [UnityTest]
        public IEnumerator Prompt_NamesTheGamepadButtonForGamepadPlayers()
        {
            yield return LoadScene();
            Interactable point = ExaminePoints()[0];
            yield return StandAt(point.transform.position + Vector3.back * (point.Range - 0.3f));
            Set(_gamepad.rightStick, Vector2.right);
            yield return null;
            Set(_gamepad.rightStick, Vector2.zero);
            yield return null;
            yield return null;
            Assert.That(Shown("PromptPanel"), Does.EndWith(": Examine").And.Not.StartsWith("E:").And.Not.StartsWith(":"));
        }

        // ---- gate ------------------------------------------------------------------------------

        [UnityTest]
        public IEnumerator Gate_SealedShowsMessageAndNeverAsksToEnter()
        {
            yield return StandAtGate(GateState.Sealed);
            yield return PressInteract();
            Assert.That(Shown("MessagePanel"), Does.Contain("sealed"));
            yield return new WaitForSeconds(4f);
            Assert.That(_enterRequests, Is.Zero);
            Assert.That(DoorAngle(), Is.LessThan(0.1f), "doors stay shut");
            Assert.That(_reveal.IsPlaying, Is.False);
        }

        [UnityTest]
        public IEnumerator Gate_OpenPlaysRevealSwingsDoorsAndAsksOnce()
        {
            yield return StandAtGate(GateState.Open);
            Assert.That(Shown("PromptPanel"), Is.EqualTo("E: Open the gate"));
            yield return PressInteract();
            Assert.That(_reveal.IsPlaying, Is.True);
            Assert.That(Shown("PromptPanel"), Is.Null, "no prompt while the gate opens");
            for (int i = 0; i < 5; i++)
                yield return PressInteract();
            Assert.That(_enterRequests, Is.Zero, "the request waits for the doors");

            yield return new WaitForSeconds(3f);
            Assert.That(_gate.State, Is.EqualTo(GateState.Opened));
            Assert.That(DoorAngle(), Is.GreaterThan(80f));
            Assert.That(_enterRequests, Is.EqualTo(1));
        }

        [UnityTest]
        public IEnumerator Gate_OpensAtOnceWithReducedMotion()
        {
            yield return StandAtGate(GateState.Open);
            _reveal.ReducedMotion = true;
            yield return PressInteract();
            Assert.That(_reveal.IsPlaying, Is.False);
            Assert.That(DoorAngle(), Is.GreaterThan(80f));
            Assert.That(_enterRequests, Is.EqualTo(1));
        }

        [UnityTest]
        public IEnumerator Gate_AlreadyOpenedAsksToEnterWithoutReveal()
        {
            yield return StandAtGate(GateState.Opened);
            Assert.That(Shown("PromptPanel"), Is.EqualTo("E: Enter"));
            yield return PressInteract();
            Assert.That(_enterRequests, Is.EqualTo(1));
            Assert.That(_reveal.IsPlaying, Is.False);
        }

        [UnityTest]
        public IEnumerator Gate_SealedAgainWhileOpeningCancelsTheRequest()
        {
            yield return StandAtGate(GateState.Open);
            yield return PressInteract();
            yield return new WaitForSeconds(1.5f);
            Assert.That(_gate.IsOpening, Is.True);
            Assert.That(DoorAngle(), Is.GreaterThan(1f), "the doors should be moving by now");
            _gate.SetState(GateState.Sealed);
            yield return new WaitForSeconds(4f);
            Assert.That(_enterRequests, Is.Zero);
            Assert.That(DoorAngle(), Is.LessThan(0.1f));
        }

        [UnityTest]
        public IEnumerator Gate_OpenedCannotBeWalkedThrough()
        {
            yield return StandAtGate(GateState.Opened);
            _reader.enabled = false;
            _motor.SetCamera(null);
            _motor.SetMoveInput(Vector2.up);
            _motor.SetSprint(true);
            yield return new WaitForSeconds(2f);
            Assert.That(_motor.transform.position.z, Is.LessThan(_gate.transform.position.z),
                "only the shell can take the player through");
        }
    }
}

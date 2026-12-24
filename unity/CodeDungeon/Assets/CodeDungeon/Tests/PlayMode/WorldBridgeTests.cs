using System.Collections;
using System.Collections.Generic;
using CodeDungeon.Bridge;
using CodeDungeon.Camera;
using CodeDungeon.Interaction;
using CodeDungeon.Presentation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>Sends the page's messages to the real scene, through SendMessage as the browser does.</summary>
    public class WorldBridgeTests
    {
        private const string SceneName = "OvergrownGate";

        private readonly List<string> _sent = new();
        private WorldBridge _bridge;
        private LevelGate _levelGate;
        private GateView _gate;

        [UnitySetUp]
        public IEnumerator LoadScene()
        {
            _sent.Clear();
            SceneManager.sceneLoaded += Listen;
            yield return SceneManager.LoadSceneAsync(SceneName, LoadSceneMode.Single);
            SceneManager.sceneLoaded -= Listen;
            _levelGate = Object.FindFirstObjectByType<LevelGate>();
            _gate = _levelGate.GetComponent<GateView>();
            yield return null;
        }

        [UnityTearDown]
        public IEnumerator UnloadScene()
        {
            Scene loaded = SceneManager.GetSceneByName(SceneName);
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterBridge" + Time.frameCount));
            yield return SceneManager.UnloadSceneAsync(loaded);
        }

        // sceneLoaded runs before Start, in time to hear WorldReady.
        private void Listen(Scene scene, LoadSceneMode mode)
        {
            _bridge = Object.FindFirstObjectByType<WorldBridge>();
            _bridge.MessageSent += _sent.Add;
        }

        private static void FromPage(string method, string json) =>
            GameObject.Find("WorldBridge").SendMessage(method, json);

        private static string Snapshot(string resume, string firstStatus, string secondStatus, int version = 0) =>
            $"{{\"bridgeVersion\":{version},\"resumeLevelId\":\"{resume}\",\"lastCheckpoint\":\"\",\"levels\":[" +
            $"{{\"id\":\"py.one\",\"number\":1,\"zoneKey\":\"overgrown-gate\",\"status\":\"{firstStatus}\",\"mastered\":false}}," +
            $"{{\"id\":\"py.two\",\"number\":2,\"zoneKey\":\"overgrown-gate\",\"status\":\"{secondStatus}\",\"mastered\":false}}]}}";

        [UnityTest]
        public IEnumerator Ready_IsSentOnceAndTheGateStaysSealedUntilASnapshot()
        {
            yield return null;
            Assert.That(_sent, Is.EqualTo(new[] { "{\"event\":\"WorldReady\",\"payload\":{\"bridgeVersion\":0}}" }));
            Assert.That(_gate.State, Is.EqualTo(GateState.Sealed));
        }

        [UnityTest]
        public IEnumerator Snapshot_ShowsTheResumeLevelAndEnteringAsksForIt()
        {
            _sent.Clear();
            FromPage("SetReducedMotion", "{\"reduced\":true}");
            FromPage("ApplySnapshot", Snapshot("py.two", "completed", "available"));
            Assert.That(_levelGate.LevelId, Is.EqualTo("py.two"));
            Assert.That(_gate.State, Is.EqualTo(GateState.Open));

            _gate.GetComponent<Interactable>().Use();
            yield return null;
            Assert.That(_sent, Is.EqualTo(new[] { "{\"event\":\"RequestEnterLevel\",\"payload\":{\"levelId\":\"py.two\"}}" }));
        }

        [UnityTest]
        public IEnumerator Snapshot_LockedLevelStaysSealedAndNeverAsks()
        {
            _sent.Clear();
            FromPage("ApplySnapshot", Snapshot("py.two", "available", "locked"));
            _gate.GetComponent<Interactable>().Use();
            yield return null;
            Assert.That(_gate.State, Is.EqualTo(GateState.Sealed));
            Assert.That(_sent, Is.Empty);
        }

        [UnityTest]
        public IEnumerator Snapshot_WithNothingLeftToPlayShowsTheLastLevel()
        {
            FromPage("ApplySnapshot", Snapshot("", "completed", "completed"));
            yield return null;
            Assert.That(_levelGate.LevelId, Is.EqualTo("py.two"));
            Assert.That(_gate.State, Is.EqualTo(GateState.Opened));
        }

        [UnityTest]
        public IEnumerator Snapshot_ThatCannotBeUsedIsReportedAndTheLastOneKept()
        {
            FromPage("ApplySnapshot", Snapshot("py.one", "available", "locked"));
            _sent.Clear();
            FromPage("ApplySnapshot", "not json");
            FromPage("ApplySnapshot", "{}");
            FromPage("ApplySnapshot", Snapshot("py.two", "completed", "completed", version: 1));
            yield return null;
            Assert.That(_sent, Is.EqualTo(new[]
            {
                "{\"event\":\"WorldError\",\"payload\":{\"code\":\"bad_snapshot\"}}",
                "{\"event\":\"WorldError\",\"payload\":{\"code\":\"bad_snapshot\"}}",
                "{\"event\":\"WorldError\",\"payload\":{\"code\":\"version_mismatch\"}}"
            }));
            Assert.That(_levelGate.LevelId, Is.EqualTo("py.one"));
            Assert.That(_gate.State, Is.EqualTo(GateState.Open));
        }

        [UnityTest]
        public IEnumerator ReducedMotion_ReachesTheRevealCamera()
        {
            var reveal = Object.FindFirstObjectByType<GateRevealCamera>();
            FromPage("SetReducedMotion", "{\"reduced\":true}");
            Assert.That(reveal.ReducedMotion, Is.True);
            FromPage("SetReducedMotion", "{\"reduced\":false}");
            Assert.That(reveal.ReducedMotion, Is.False);
            yield return null;
        }
    }
}

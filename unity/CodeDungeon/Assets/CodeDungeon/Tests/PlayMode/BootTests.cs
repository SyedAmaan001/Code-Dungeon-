using System.Collections;
using CodeDungeon.Player;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    public class BootTests
    {
        [UnityTest]
        public IEnumerator Boot_LoadsTheGateWithAPlayer()
        {
            yield return SceneManager.LoadSceneAsync("Boot", LoadSceneMode.Single);
            float giveUp = Time.realtimeSinceStartup + 10f;
            while (SceneManager.GetActiveScene().name != "OvergrownGate" && Time.realtimeSinceStartup < giveUp)
                yield return null;

            Scene gate = SceneManager.GetActiveScene();
            Assert.That(gate.name, Is.EqualTo("OvergrownGate"));
            Assert.That(Object.FindFirstObjectByType<PlayerInputReader>(), Is.Not.Null);

            // Leave an empty scene behind so the rigs built by other fixtures are not affected.
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterBoot"));
            yield return SceneManager.UnloadSceneAsync(gate);
        }
    }
}

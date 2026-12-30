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
        public IEnumerator Boot_LoadsTheGraveyardWithAPlayer()
        {
            yield return SceneManager.LoadSceneAsync("Boot", LoadSceneMode.Single);
            float giveUp = Time.realtimeSinceStartup + 10f;
            while (SceneManager.GetActiveScene().name != "Graveyard" && Time.realtimeSinceStartup < giveUp)
                yield return null;

            Scene yard = SceneManager.GetActiveScene();
            Assert.That(yard.name, Is.EqualTo("Graveyard"));
            Assert.That(Object.FindFirstObjectByType<PlayerInputReader>(), Is.Not.Null);

            // Leave an empty scene behind so the rigs built by other fixtures are not affected.
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterBoot"));
            yield return SceneManager.UnloadSceneAsync(yard);
        }
    }
}

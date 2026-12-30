using System.Linq;
using NUnit.Framework;
using UnityEditor;

namespace CodeDungeon.Tests.EditMode
{
    public class ScaffoldSmokeTests
    {
        private const string BootPath = "Assets/CodeDungeon/Scenes/Boot.unity";
        private const string OvergrownGatePath = "Assets/CodeDungeon/Scenes/OvergrownGate.unity";

        private const string GraveyardPath = "Assets/CodeDungeon/Scenes/Graveyard.unity";

        [Test]
        public void ScenesExistAndAreInBuildOrder()
        {
            Assert.That(AssetDatabase.LoadAssetAtPath<SceneAsset>(BootPath), Is.Not.Null, BootPath);
            Assert.That(AssetDatabase.LoadAssetAtPath<SceneAsset>(GraveyardPath), Is.Not.Null, GraveyardPath);
            Assert.That(AssetDatabase.LoadAssetAtPath<SceneAsset>(OvergrownGatePath), Is.Not.Null, OvergrownGatePath);

            var enabledScenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            Assert.That(enabledScenes, Is.EqualTo(new[] { BootPath, GraveyardPath, OvergrownGatePath }));
        }
    }
}

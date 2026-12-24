using CodeDungeon.Presentation;
using NUnit.Framework;
using UnityEditor;

namespace CodeDungeon.Tests.EditMode
{
    public class GateStateTests
    {
        [TestCase("locked", GateState.Sealed)]
        [TestCase("available", GateState.Open)]
        [TestCase("in_progress", GateState.Open)]
        [TestCase("completed", GateState.Opened)]
        [TestCase("", GateState.Sealed)]
        [TestCase(null, GateState.Sealed)]
        [TestCase("Available", GateState.Sealed)]
        [TestCase("something_new", GateState.Sealed)]
        public void LevelStatus_MapsToGateState(string status, GateState expected)
            => Assert.That(GateStates.FromLevelStatus(status), Is.EqualTo(expected));

        [Test]
        public void GatePrefab_IsSealedUntilToldOtherwise()
        {
            var gate = AssetDatabase.LoadAssetAtPath<GateView>("Assets/CodeDungeon/Prefabs/Gate.prefab");
            Assert.That(gate, Is.Not.Null);
            Assert.That(gate.State, Is.EqualTo(GateState.Sealed));
        }
    }
}

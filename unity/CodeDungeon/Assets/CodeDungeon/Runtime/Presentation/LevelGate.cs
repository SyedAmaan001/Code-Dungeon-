using CodeDungeon.Bridge;
using CodeDungeon.Camera;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>Makes a gate the entrance to the player's current level, as told by the page.</summary>
    [RequireComponent(typeof(GateView))]
    public class LevelGate : MonoBehaviour
    {
        [SerializeField] private WorldBridge bridge;
        [SerializeField] private GateRevealCamera reveal;

        private GateView _gate;

        /// <summary>The level behind this gate, or null until a snapshot arrives.</summary>
        public string LevelId { get; private set; }

        private void Awake() => _gate = GetComponent<GateView>();

        private void OnEnable()
        {
            bridge.SnapshotApplied += OnSnapshot;
            bridge.ReducedMotionChanged += OnReducedMotion;
            _gate.EnterRequested += OnEnterRequested;
            if (bridge.Snapshot != null)
                OnSnapshot(bridge.Snapshot);
        }

        private void OnDisable()
        {
            bridge.SnapshotApplied -= OnSnapshot;
            bridge.ReducedMotionChanged -= OnReducedMotion;
            _gate.EnterRequested -= OnEnterRequested;
        }

        private void OnSnapshot(WorldSnapshot snapshot)
        {
            LevelSnapshot level = snapshot.CurrentLevel();
            LevelId = level?.id;
            _gate.SetState(GateStates.FromLevelStatus(level?.status));
        }

        private void OnReducedMotion(bool reduced)
        {
            if (reveal != null)
                reveal.ReducedMotion = reduced;
        }

        private void OnEnterRequested()
        {
            if (!string.IsNullOrEmpty(LevelId))
                bridge.RequestEnterLevel(LevelId);
        }
    }
}

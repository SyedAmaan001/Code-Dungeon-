using Unity.Cinemachine;
using UnityEngine;

namespace CodeDungeon.Camera
{
    /// <summary>
    /// A shot of the hero and a monster facing each other. Both stand in the left half of the
    /// picture, because the page shows the question on the right.
    /// </summary>
    [RequireComponent(typeof(CinemachineCamera))]
    public class FightCamera : MonoBehaviour
    {
        private const int ActivePriority = 30; // above the gate reveal's 20

        [SerializeField, Min(1f)] private float distance = 6.9f;
        [SerializeField] private float height = 1.9f;
        [Tooltip("Metres the camera sits to the right of the fight.")]
        [SerializeField] private float shift = 1.75f;
        [Tooltip("0 looks straight across the path. Higher values look past the hero's shoulder.")]
        [SerializeField, Range(0f, 80f)] private float turn = 38f;

        private CinemachineCamera _shot;

        public bool IsActive => _shot.Priority.Value == ActivePriority;

        private void Awake()
        {
            _shot = GetComponent<CinemachineCamera>();
            _shot.Priority = 0;
        }

        public void Enter(Vector3 hero, Vector3 monster)
        {
            Vector3 along = Vector3.ProjectOnPlane(monster - hero, Vector3.up).normalized;
            Vector3 look = Quaternion.AngleAxis(turn, Vector3.up) * Vector3.Cross(along, Vector3.up);
            Vector3 right = Vector3.Cross(Vector3.up, look);
            transform.position = (hero + monster) * 0.5f - look * distance + right * shift + Vector3.up * height;
            transform.rotation = Quaternion.LookRotation(look + Vector3.down * 0.08f);
            _shot.Priority = ActivePriority;
        }

        public void Exit() => _shot.Priority = 0;
    }
}

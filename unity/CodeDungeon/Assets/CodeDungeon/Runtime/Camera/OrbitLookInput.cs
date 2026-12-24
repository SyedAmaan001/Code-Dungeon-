using CodeDungeon.Player;
using Unity.Cinemachine;
using UnityEngine;

namespace CodeDungeon.Camera
{
    /// <summary>
    /// Turns the player's Look input into orbit angles for the follow camera.
    /// A mouse reports how far it moved since the last frame, so its value is used as is. A stick
    /// reports how far it is held, so its value is a turning rate and is scaled by frame time.
    /// </summary>
    [RequireComponent(typeof(CinemachineOrbitalFollow))]
    public class OrbitLookInput : MonoBehaviour
    {
        [SerializeField] private PlayerInputReader input;
        [Tooltip("Degrees turned per unit of mouse movement.")]
        [SerializeField, Min(0f)] private float mouseDegreesPerUnit = 0.12f;
        [Tooltip("Degrees per second at full stick, horizontal and vertical.")]
        [SerializeField] private Vector2 stickDegreesPerSecond = new(160f, 100f);
        [SerializeField] private bool invertY;

        private CinemachineOrbitalFollow _orbit;

        private void Awake() => _orbit = GetComponent<CinemachineOrbitalFollow>();

        private void Update()
        {
            if (input == null)
                return;
            Vector2 look = input.Look;
            if (look == Vector2.zero)
                return;

            Vector2 degrees = input.LookIsPointerDelta
                ? look * mouseDegreesPerUnit
                : Vector2.Scale(look, stickDegreesPerSecond) * Time.deltaTime;

            // Looking up lowers the camera, so the vertical axis runs against the input.
            float pitch = invertY ? degrees.y : -degrees.y;
            _orbit.HorizontalAxis.Value = _orbit.HorizontalAxis.ClampValue(_orbit.HorizontalAxis.Value + degrees.x);
            _orbit.VerticalAxis.Value = _orbit.VerticalAxis.ClampValue(_orbit.VerticalAxis.Value + pitch);
        }
    }
}

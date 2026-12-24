using UnityEngine;

namespace CodeDungeon.Player
{
    /// <summary>
    /// Camera-relative third-person locomotion built on Unity's <see cref="CharacterController"/>.
    /// Presentation only: it moves a capsule, holds no game state and talks to no network.
    /// Input is supplied through <see cref="SetMoveInput"/>/<see cref="SetSprint"/> — by
    /// <see cref="PlayerInputReader"/> at runtime, or directly by PlayMode tests (no real keyboard).
    /// All tuning values are serialized so designers can edit them in the Inspector.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class ThirdPersonMotor : MonoBehaviour
    {
        [Header("Speeds (metres/second)")]
        [SerializeField, Min(0f)] private float walkSpeed = 4f;
        [SerializeField, Min(0f)] private float sprintSpeed = 7f;

        [Header("Turning")]
        [Tooltip("Seconds to smoothly face the movement direction. 0 = snap.")]
        [SerializeField, Min(0f)] private float turnSmoothTime = 0.08f;

        [Header("Gravity and grounding")]
        [SerializeField] private float gravity = -20f;
        [Tooltip("Small constant downward speed applied while grounded so the controller hugs slopes and steps.")]
        [SerializeField, Min(0f)] private float groundedStickSpeed = 2f;

        [Header("Slope and step (applied to the CharacterController)")]
        [SerializeField, Range(1f, 89f)] private float slopeLimit = 45f;
        [SerializeField, Min(0f)] private float stepOffset = 0.3f;

        [Header("References")]
        [Tooltip("Camera that movement is relative to. Null falls back to world axes (used by tests).")]
        [SerializeField] private Transform cameraTransform;

        private CharacterController _controller;
        private float _verticalVelocity;
        private float _turnVelocity;
        private Vector2 _moveInput;
        private bool _sprintHeld;

        /// <summary>True while the controller reports ground contact.</summary>
        public bool IsGrounded => _controller != null && _controller.isGrounded;

        /// <summary>World-space velocity from the controller's last move (read-only, for tests/telemetry).</summary>
        public Vector3 Velocity { get; private set; }

        /// <summary>Horizontal (XZ) speed in metres/second from the last move.</summary>
        public float HorizontalSpeed => new Vector2(Velocity.x, Velocity.z).magnitude;

        /// <summary>Movement intent on the XZ plane, components in [-1, 1]. The motor API tests drive.</summary>
        public void SetMoveInput(Vector2 move) => _moveInput = Vector2.ClampMagnitude(move, 1f);

        /// <summary>Hold to move at <c>sprintSpeed</c> instead of <c>walkSpeed</c>.</summary>
        public void SetSprint(bool held) => _sprintHeld = held;

        /// <summary>Assign the camera that movement is relative to (null = world axes).</summary>
        public void SetCamera(Transform cam) => cameraTransform = cam;

        private void Awake()
        {
            _controller = GetComponent<CharacterController>();
            _controller.slopeLimit = slopeLimit;
            _controller.stepOffset = stepOffset;
            // The 0.001 m default drops every move at very high frame rates (seen at 5000 fps headless).
            _controller.minMoveDistance = 0f;
        }

        private void Update() => Step(Time.deltaTime);

        /// <summary>
        /// One locomotion step. Public so a PlayMode test can advance the motor with a fixed
        /// delta; <see cref="Update"/> calls it every frame with <c>Time.deltaTime</c>.
        /// </summary>
        public void Step(float deltaTime)
        {
            if (_controller == null || deltaTime <= 0f)
                return;

            // Build the horizontal basis. Camera-relative when a camera is set, else world axes.
            Vector3 forward, right;
            if (cameraTransform != null)
            {
                forward = Vector3.ProjectOnPlane(cameraTransform.forward, Vector3.up);
                if (forward.sqrMagnitude < 1e-4f)
                    forward = Vector3.ProjectOnPlane(cameraTransform.up, Vector3.up);
                forward.Normalize();
                right = Vector3.Cross(Vector3.up, forward);
            }
            else
            {
                forward = Vector3.forward;
                right = Vector3.right;
            }

            Vector3 wish = right * _moveInput.x + forward * _moveInput.y;
            if (wish.sqrMagnitude > 1f)
                wish.Normalize();

            float speed = _sprintHeld ? sprintSpeed : walkSpeed;
            Vector3 horizontal = wish * speed;

            // Face the movement direction.
            if (wish.sqrMagnitude > 1e-4f)
            {
                float targetYaw = Mathf.Atan2(wish.x, wish.z) * Mathf.Rad2Deg;
                float yaw = turnSmoothTime > 0f
                    ? Mathf.SmoothDampAngle(transform.eulerAngles.y, targetYaw, ref _turnVelocity, turnSmoothTime)
                    : targetYaw;
                transform.rotation = Quaternion.Euler(0f, yaw, 0f);
            }

            // Gravity / ground stick.
            if (_controller.isGrounded && _verticalVelocity < 0f)
                _verticalVelocity = -groundedStickSpeed;
            else
                _verticalVelocity += gravity * deltaTime;

            Vector3 motion = horizontal + Vector3.up * _verticalVelocity;
            _controller.Move(motion * deltaTime);
            Velocity = _controller.velocity;
        }
    }
}

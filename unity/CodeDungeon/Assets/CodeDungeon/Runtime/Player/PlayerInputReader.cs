using System;
using UnityEngine;
using UnityEngine.InputSystem;

namespace CodeDungeon.Player
{
    /// <summary>
    /// Reads the "Player" action map from an <see cref="InputActionAsset"/> (keyboard/mouse and
    /// gamepad) and feeds it to the <see cref="ThirdPersonMotor"/>. Uses only the Input System —
    /// never the legacy <c>UnityEngine.Input</c> class. Look is exposed for the camera rig.
    /// </summary>
    [RequireComponent(typeof(ThirdPersonMotor))]
    public class PlayerInputReader : MonoBehaviour
    {
        [SerializeField] private InputActionAsset actions;
        [SerializeField] private string actionMapName = "Player";
        [Tooltip("Ignore the mouse for looking until the game has captured it, so reaching for a page button doesn't turn the camera.")]
        [SerializeField] private bool mouseLookNeedsCapture;

        private ThirdPersonMotor _motor;
        private InputActionAsset _actions;
        private InputAction _move;
        private InputAction _look;
        private InputAction _sprint;
        private InputAction _interact;
        private bool _usingGamepad;

        /// <summary>Current move intent on the XZ plane.</summary>
        public Vector2 Move => _move != null ? _move.ReadValue<Vector2>() : Vector2.zero;

        /// <summary>Current look input for the camera rig. See <see cref="LookIsPointerDelta"/> for its meaning.</summary>
        public Vector2 Look => _look == null || (MouseLookNeedsCapture && LookIsPointerDelta && Cursor.lockState != CursorLockMode.Locked)
            ? Vector2.zero
            : _look.ReadValue<Vector2>();

        internal bool MouseLookNeedsCapture { get => mouseLookNeedsCapture; set => mouseLookNeedsCapture = value; }

        /// <summary>True when <see cref="Look"/> is pointer movement since the last frame, false when it is a held stick.</summary>
        public bool LookIsPointerDelta => _look?.activeControl?.device is Pointer;

        /// <summary>True while the sprint control is held.</summary>
        public bool Sprint => _sprint != null && _sprint.IsPressed();

        /// <summary>Name of the Interact control on the device the player used last, for on-screen prompts.</summary>
        public string InteractLabel => _interact == null
            ? ""
            : _interact.GetBindingDisplayString(InputBinding.MaskByGroup(_usingGamepad ? "Gamepad" : "Keyboard&Mouse"));

        /// <summary>Raised when the Interact control is pressed.</summary>
        public event Action Interacted;

        private void Awake()
        {
            _motor = GetComponent<ThirdPersonMotor>();
            if (actions == null)
            {
                Debug.LogWarning($"{nameof(PlayerInputReader)}: no InputActionAsset assigned; input disabled.", this);
                return;
            }

            // Own copy: the shared asset keeps its binding state between scene loads.
            _actions = Instantiate(actions);
            InputActionMap map = _actions.FindActionMap(actionMapName, throwIfNotFound: false);
            if (map == null)
            {
                Debug.LogWarning($"{nameof(PlayerInputReader)}: action map '{actionMapName}' not found.", this);
                return;
            }

            _move = map.FindAction("Move");
            _look = map.FindAction("Look");
            _sprint = map.FindAction("Sprint");
            _interact = map.FindAction("Interact");
        }

        private void OnEnable()
        {
            if (_interact != null)
                _interact.performed += OnInteractPerformed;
            _move?.Enable();
            _look?.Enable();
            _sprint?.Enable();
            _interact?.Enable();
        }

        private void OnDisable()
        {
            if (_interact != null)
                _interact.performed -= OnInteractPerformed;
            _move?.Disable();
            _look?.Disable();
            _sprint?.Disable();
            _interact?.Disable();

            // The motor keeps its last intent, so clear it or the player walks on with input off.
            if (_motor != null)
            {
                _motor.SetMoveInput(Vector2.zero);
                _motor.SetSprint(false);
            }
        }

        private void OnDestroy()
        {
            if (_actions != null)
                Destroy(_actions);
        }

        private void Update()
        {
            if (_motor == null)
                return;
            _motor.SetMoveInput(Move);
            _motor.SetSprint(Sprint);
            NoteDevice(_move);
            NoteDevice(_look);
            NoteDevice(_interact);
        }

        private void NoteDevice(InputAction action)
        {
            InputDevice device = action?.activeControl?.device;
            if (device != null)
                _usingGamepad = device is Gamepad;
        }

        private void OnInteractPerformed(InputAction.CallbackContext _) => Interacted?.Invoke();
    }
}

using System;
using System.Collections;
using CodeDungeon.Camera;
using CodeDungeon.Interaction;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>
    /// Shows a level's gate and asks to enter the level when the player uses it. Asking is all it
    /// does: the shell navigates and the server checks the lock, so nothing here unlocks a level.
    /// </summary>
    [RequireComponent(typeof(Interactable))]
    public class GateView : MonoBehaviour
    {
        [Tooltip("Sealed is the safe default until a snapshot arrives.")]
        [SerializeField] private GateState state = GateState.Sealed;
        [SerializeField] private string sealedMessage = "The gate is sealed. Its sigil is dark.";

        [Header("Parts")]
        [SerializeField] private Transform leftDoor;
        [SerializeField] private Transform rightDoor;
        [SerializeField] private Renderer sigil;
        [SerializeField] private Material sigilSealed;
        [SerializeField] private Material sigilLit;

        [Header("Opening")]
        [Tooltip("Optional shot of the gate. The gate opens without it.")]
        [SerializeField] private GateRevealCamera reveal;
        [SerializeField, Range(0f, 120f)] private float openAngle = 85f;
        [Tooltip("Seconds for the camera to arrive before the doors move.")]
        [SerializeField, Min(0f)] private float delaySeconds = 1f;
        [SerializeField, Min(0.01f)] private float openSeconds = 1.6f;

        private Interactable _interactable;

        public GateState State => state;

        /// <summary>True from the player using the gate until the doors are open.</summary>
        public bool IsOpening { get; private set; }

        /// <summary>The player wants to enter this gate's level. The bridge passes it to the shell (T-09).</summary>
        public event Action EnterRequested;

        private void Awake() => _interactable = GetComponent<Interactable>();

        private void OnEnable()
        {
            _interactable.Used += OnUsed;
            Show();
        }

        private void OnDisable()
        {
            _interactable.Used -= OnUsed;
            StopAllCoroutines();
            IsOpening = false;
            _interactable.enabled = true;
        }

        /// <summary>Shows a state at once. A repeat of the current state doesn't interrupt the opening.</summary>
        public void SetState(GateState next)
        {
            if (next == state)
                return;
            StopAllCoroutines();
            IsOpening = false;
            state = next;
            if (_interactable != null)
                Show();
        }

        private void OnUsed()
        {
            if (state == GateState.Opened)
                EnterRequested?.Invoke();
            else if (state == GateState.Open && !IsOpening)
                StartCoroutine(OpenThenEnter());
        }

        private IEnumerator OpenThenEnter()
        {
            IsOpening = true;
            _interactable.enabled = false; // one request per opening
            bool reducedMotion = reveal != null && reveal.ReducedMotion;
            if (!reducedMotion)
            {
                if (reveal != null && reveal.Play())
                    yield return new WaitForSeconds(delaySeconds);
                for (float t = 0f; t < openSeconds; t += Time.deltaTime)
                {
                    SetDoors(Mathf.SmoothStep(0f, 1f, t / openSeconds));
                    yield return null;
                }
            }
            IsOpening = false;
            state = GateState.Opened;
            Show();
            EnterRequested?.Invoke();
        }

        private void Show()
        {
            SetDoors(state == GateState.Opened ? 1f : 0f);
            if (sigil != null)
                sigil.sharedMaterial = state == GateState.Sealed ? sigilSealed : sigilLit;
            _interactable.enabled = true;
            _interactable.Prompt = state switch
            {
                GateState.Sealed => "Examine the gate",
                GateState.Open => "Open the gate",
                _ => "Enter"
            };
            _interactable.Message = state == GateState.Sealed ? sealedMessage : "";
        }

        /// <summary>0 is shut, 1 is fully open. The doors swing away from the player, into the passage.</summary>
        private void SetDoors(float open)
        {
            leftDoor.localRotation = Quaternion.Euler(0f, -openAngle * open, 0f);
            rightDoor.localRotation = Quaternion.Euler(0f, openAngle * open, 0f);
        }
    }
}

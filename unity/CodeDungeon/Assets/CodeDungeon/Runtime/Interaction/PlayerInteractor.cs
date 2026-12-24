using CodeDungeon.Player;
using UnityEngine;

namespace CodeDungeon.Interaction
{
    /// <summary>Tracks the nearest <see cref="Interactable"/> and uses it when Interact is pressed.</summary>
    [RequireComponent(typeof(PlayerInputReader))]
    public class PlayerInteractor : MonoBehaviour
    {
        private PlayerInputReader _input;

        /// <summary>What Interact would use now, or null when nothing is in range or input is off.</summary>
        public Interactable Current { get; private set; }

        /// <summary>True while the current object's message is open.</summary>
        public bool MessageOpen { get; private set; }

        private void Awake() => _input = GetComponent<PlayerInputReader>();
        private void OnEnable() => _input.Interacted += OnInteracted;

        private void OnDisable()
        {
            _input.Interacted -= OnInteracted;
            SetCurrent(null);
        }

        private void Update() => SetCurrent(_input.isActiveAndEnabled ? Interactable.Nearest(transform.position) : null);

        private void SetCurrent(Interactable next)
        {
            if (next == Current)
                return;
            Current = next;
            MessageOpen = false; // walking away closes the message
        }

        private void OnInteracted()
        {
            if (Current == null)
                return;
            MessageOpen = !MessageOpen && !string.IsNullOrEmpty(Current.Message);
            Current.Use();
        }
    }
}

using System.Collections;
using CodeDungeon.Player;
using Unity.Cinemachine;
using UnityEngine;

namespace CodeDungeon.Camera
{
    /// <summary>
    /// Blends from the follow camera to a fixed shot of the gate, holds it, then blends back.
    /// Player input is off meanwhile, because movement is relative to the camera that is moving.
    /// Presentation only: it knows nothing about whether the gate is locked. T-07 calls
    /// <see cref="Play"/> when the player activates the gate.
    /// </summary>
    public class GateRevealCamera : MonoBehaviour
    {
        private const int ActivePriority = 20; // above the follow camera's 10
        private const int IdlePriority = 0;

        [SerializeField] private CinemachineCamera revealCamera;
        [SerializeField] private CinemachineBrain brain;
        [SerializeField] private PlayerInputReader input;
        [SerializeField, Min(0f)] private float holdSeconds = 1.5f;
        [Tooltip("Skip the shot entirely. A sweep is motion and a cut is a fast cut, so neither is a safe substitute.")]
        [SerializeField] private bool reducedMotion;

        /// <summary>Set from the shell's reduced-motion setting. Applies from the next reveal.</summary>
        public bool ReducedMotion
        {
            get => reducedMotion;
            set => reducedMotion = value;
        }

        /// <summary>True from the start of the blend out until the blend back has finished.</summary>
        public bool IsPlaying { get; private set; }

        /// <summary>
        /// Starts the reveal. Returns false, and moves nothing, when reduced motion is set, a
        /// reveal is already playing, or the cameras aren't active.
        /// </summary>
        public bool Play()
        {
            if (reducedMotion || IsPlaying || !isActiveAndEnabled)
                return false;
            if (revealCamera == null || !revealCamera.isActiveAndEnabled || brain == null || !brain.isActiveAndEnabled)
                return false;
            StartCoroutine(Run());
            return true;
        }

        [ContextMenu("Play reveal (Play mode)")]
        private void PlayFromInspector()
        {
            if (Application.isPlaying)
                Play();
        }

        private IEnumerator Run()
        {
            IsPlaying = true;
            if (input != null)
                input.enabled = false;

            revealCamera.Priority = ActivePriority;
            while (!IsLive() || brain.IsBlending)
                yield return null;
            yield return new WaitForSeconds(holdSeconds);

            revealCamera.Priority = IdlePriority;
            while (IsLive() || brain.IsBlending)
                yield return null;
            Finish();
        }

        private bool IsLive() => ReferenceEquals(brain.ActiveVirtualCamera, revealCamera);

        private void OnDisable()
        {
            if (!IsPlaying)
                return;
            StopAllCoroutines();
            if (revealCamera != null)
                revealCamera.Priority = IdlePriority;
            Finish();
        }

        private void Finish()
        {
            if (input != null)
                input.enabled = true;
            IsPlaying = false;
        }
    }
}

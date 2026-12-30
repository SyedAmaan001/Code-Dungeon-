using CodeDungeon.Player;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>
    /// Plays one character's animations: standing, walking and running from its speed, and single
    /// moves such as a cast on top. The clip names are the ones in the KayKit models.
    /// </summary>
    [RequireComponent(typeof(Animation))]
    public class CharacterView : MonoBehaviour
    {
        private const float Blend = 0.15f;

        [SerializeField] private string idle = "Idle";
        [Tooltip("Optional. The hero's legs follow this; monsters stand still.")]
        [SerializeField] private ThirdPersonMotor motor;

        private Animation _animation;
        private float _busyUntil;
        private bool _held;

        /// <summary>The clip shown now.</summary>
        public string Current { get; private set; }

        private void Awake()
        {
            _animation = GetComponent<Animation>();
            _animation.playAutomatically = false;
            foreach (AnimationState state in _animation)
                state.wrapMode = WrapMode.ClampForever;
            foreach (string looping in new[] { idle, "Walking_A", "Running_A" })
                if (_animation[looping] != null)
                    _animation[looping].wrapMode = WrapMode.Loop;
        }

        /// <summary>Plays one move and returns how long it takes. With <paramref name="hold"/> its last pose stays.</summary>
        public float Play(string clip, float speed = 1f, bool hold = false)
        {
            AnimationState state = _animation[clip];
            if (state == null)
            {
                Debug.LogError($"{name} has no animation called {clip}.", this);
                return 0f;
            }
            state.speed = speed;
            state.time = 0f;
            float seconds = state.length / speed;
            _busyUntil = Time.time + seconds;
            _held = hold;
            Show(clip);
            return seconds;
        }

        /// <summary>Jumps to a move's last pose and stays there.</summary>
        public void PoseAtEnd(string clip)
        {
            Play(clip, hold: true);
            _animation.Play(clip);
            _animation[clip].time = _animation[clip].length;
        }

        /// <summary>Back to standing, from any pose.</summary>
        public void Release()
        {
            _held = false;
            _busyUntil = 0f;
        }

        private void Update()
        {
            if (_held || Time.time < _busyUntil)
                return;
            float speed = motor != null && motor.enabled ? motor.HorizontalSpeed : 0f;
            string clip = speed < 0.3f ? idle : speed < 5f ? "Walking_A" : "Running_A";
            if (clip != idle)
                _animation[clip].speed = clip == "Walking_A" ? speed / 2.6f : speed / 5.5f;
            Show(clip);
        }

        private void Show(string clip)
        {
            if (clip == Current && _animation.IsPlaying(clip))
                return;
            Current = clip;
            _animation.CrossFade(clip, Blend);
        }
    }
}

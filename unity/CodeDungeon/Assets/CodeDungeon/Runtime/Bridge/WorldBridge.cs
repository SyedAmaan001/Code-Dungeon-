using System;
using UnityEngine;
#if UNITY_WEBGL && !UNITY_EDITOR
using System.Runtime.InteropServices;
#endif

namespace CodeDungeon.Bridge
{
    /// <summary>
    /// The only code that talks to the web page. The page calls the public methods by name with
    /// SendMessage, so the object must be called "WorldBridge" and the methods must not be renamed.
    /// It carries requests, never progress: the server decides what the player may enter.
    /// </summary>
    public class WorldBridge : MonoBehaviour
    {
        public const int Version = 0;

        /// <summary>The last valid snapshot, or null before one arrives.</summary>
        public WorldSnapshot Snapshot { get; private set; }

        public event Action<WorldSnapshot> SnapshotApplied;
        public event Action<bool> ReducedMotionChanged;

        /// <summary>Raised with each message to the page, so tests can read them without a browser.</summary>
        public event Action<string> MessageSent;

        private void Awake()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            // Keys reach the game only while the canvas has focus, so the rest of the page stays usable.
            WebGLInput.captureAllKeyboardInput = false;
#endif
        }

        // Start runs after every OnEnable in the scene, so listeners are ready when the page replies.
        private void Start() => Send("WorldReady", JsonUtility.ToJson(new ReadyPayload { bridgeVersion = Version }));

        /// <summary>Called by the page. A snapshot that can't be used is refused and the last one is kept.</summary>
        public void ApplySnapshot(string json)
        {
            WorldSnapshot next = Parse<WorldSnapshot>(json);
            if (next == null || next.levels == null)
                SendError("bad_snapshot");
            else if (next.bridgeVersion != Version)
                SendError("version_mismatch");
            else
            {
                Snapshot = next;
                SnapshotApplied?.Invoke(next);
            }
        }

        /// <summary>Called by the page with the player's reduced-motion preference.</summary>
        public void SetReducedMotion(string json)
        {
            ReducedMotionPayload payload = Parse<ReducedMotionPayload>(json);
            if (payload == null)
                SendError("bad_reduced_motion");
            else
                ReducedMotionChanged?.Invoke(payload.reduced);
        }

        /// <summary>Asks the page to open a level. The page and the server check that it is allowed.</summary>
        public void RequestEnterLevel(string levelId) =>
            Send("RequestEnterLevel", JsonUtility.ToJson(new EnterLevelPayload { levelId = levelId }));

        private void SendError(string code) => Send("WorldError", JsonUtility.ToJson(new ErrorPayload { code = code }));

        private void Send(string eventName, string payloadJson)
        {
            string message = $"{{\"event\":\"{eventName}\",\"payload\":{payloadJson}}}";
            MessageSent?.Invoke(message);
#if UNITY_WEBGL && !UNITY_EDITOR
            CodeDungeonSendToShell(message);
#endif
        }

        private static T Parse<T>(string json) where T : class
        {
            try
            {
                return JsonUtility.FromJson<T>(json);
            }
            catch (ArgumentException)
            {
                return null; // reported to the page by the caller
            }
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void CodeDungeonSendToShell(string message);
#endif

        [Serializable] private class ReadyPayload { public int bridgeVersion; }
        [Serializable] private class EnterLevelPayload { public string levelId; }
        [Serializable] private class ErrorPayload { public string code; }
        [Serializable] private class ReducedMotionPayload { public bool reduced; }
    }
}

using System;
using System.Collections.Generic;
using UnityEngine;

namespace CodeDungeon.Interaction
{
    /// <summary>
    /// Something the player can act on when close enough. If <see cref="Message"/> has text it is
    /// shown on use. Scenery only: it never holds curriculum, answers or progress.
    /// </summary>
    public class Interactable : MonoBehaviour
    {
        private static readonly List<Interactable> Active = new();

        [SerializeField] private string prompt = "Examine";
        [SerializeField, TextArea] private string message = "";
        [Tooltip("Distance on the ground, in metres, from this object's origin.")]
        [SerializeField, Min(0.1f)] private float range = 2.5f;

        /// <summary>The verb shown next to the key, for example "Examine".</summary>
        public string Prompt { get => prompt; set => prompt = value; }

        /// <summary>Text shown on use, or empty for none.</summary>
        public string Message { get => message; set => message = value; }

        public float Range => range;

        /// <summary>Raised each time the player uses this object.</summary>
        public event Action Used;

        public void Use() => Used?.Invoke();

        /// <summary>The closest enabled interactable whose range covers <paramref name="position"/>, or null.</summary>
        public static Interactable Nearest(Vector3 position)
        {
            Interactable best = null;
            float bestDistance = float.MaxValue;
            foreach (Interactable candidate in Active)
            {
                float distance = Vector3.ProjectOnPlane(candidate.transform.position - position, Vector3.up).magnitude;
                if (distance <= candidate.range && distance < bestDistance)
                    (best, bestDistance) = (candidate, distance);
            }
            return best;
        }

        private void OnEnable() => Active.Add(this);
        private void OnDisable() => Active.Remove(this);
    }
}

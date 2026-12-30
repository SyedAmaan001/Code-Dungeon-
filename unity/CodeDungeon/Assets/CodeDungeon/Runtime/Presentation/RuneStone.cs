using System;
using CodeDungeon.Interaction;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>A stone that opens one part of the lesson. It stays bright once read.</summary>
    [RequireComponent(typeof(Interactable))]
    public class RuneStone : MonoBehaviour
    {
        [SerializeField] private Renderer sigil;
        [SerializeField] private Material readMaterial;
        [SerializeField] private Light glow;

        public bool IsRead { get; private set; }
        public event Action<RuneStone> Touched;

        private void OnEnable() => GetComponent<Interactable>().Used += OnUsed;
        private void OnDisable() => GetComponent<Interactable>().Used -= OnUsed;

        private void OnUsed()
        {
            if (!IsRead)
            {
                IsRead = true;
                sigil.sharedMaterial = readMaterial;
                glow.intensity *= 1.8f;
            }
            Touched?.Invoke(this);
        }
    }
}

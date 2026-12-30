using System.Collections;
using CodeDungeon.Interaction;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    public enum MonsterState
    {
        /// <summary>Hidden in its grave until the player comes near.</summary>
        Buried,
        /// <summary>Out of the grave and waiting. The player can start the fight again.</summary>
        Risen,
        Fighting,
        /// <summary>A pile of bones. The path past it is clear.</summary>
        Beaten
    }

    /// <summary>One monster, which stands for one question. It only plays what it is told.</summary>
    public class MonsterView : MonoBehaviour
    {
        [SerializeField] private CharacterView body;
        [Tooltip("Lets the player return to a fight they stepped back from.")]
        [SerializeField] private Interactable fight;
        [SerializeField] private ParticleSystem dirt;
        [SerializeField] private Light glow;
        [SerializeField] private string attack = "1H_Melee_Attack_Chop";

        public string ChallengeId { get; set; }
        public MonsterState State { get; private set; } = MonsterState.Buried;
        public Interactable Fight => fight;

        /// <summary>Shows a state at once, with no animation.</summary>
        public void Show(MonsterState next)
        {
            StopAllCoroutines();
            State = next;
            body.gameObject.SetActive(next != MonsterState.Buried);
            fight.enabled = next == MonsterState.Risen;
            glow.enabled = next is MonsterState.Risen or MonsterState.Fighting;
            if (next == MonsterState.Beaten)
                body.PoseAtEnd("Death_C_Skeletons");
        }

        /// <summary>Climbs out of the ground, or only turns to fight if it is already out.</summary>
        public IEnumerator Rise(bool reducedMotion)
        {
            bool buried = State == MonsterState.Buried;
            Show(MonsterState.Fighting);
            body.Release();
            if (!buried || reducedMotion)
                yield break;
            dirt.Play();
            yield return new WaitForSeconds(body.Play("Spawn_Ground_Skeletons", 1.6f));
            yield return new WaitForSeconds(body.Play("Taunt", 1.5f));
        }

        /// <summary>The player's spell landed: collapses into bones.</summary>
        public void Collapse()
        {
            State = MonsterState.Beaten;
            glow.enabled = false;
            body.Play("Death_C_Skeletons", hold: true);
        }

        /// <summary>Strikes at the player. Returns the seconds until the blow lands.</summary>
        public float Strike() => body.Play(attack, 1.1f) * 0.45f;
    }
}

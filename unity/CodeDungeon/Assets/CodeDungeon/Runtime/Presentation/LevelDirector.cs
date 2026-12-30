using System;
using System.Collections;
using CodeDungeon.Bridge;
using CodeDungeon.Camera;
using CodeDungeon.Player;
using Unity.Cinemachine;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>
    /// Runs a level: runes, monsters, then the gate. The page shows every panel and the server
    /// judges every answer; this plays the outcome it is given and never decides one.
    /// </summary>
    public class LevelDirector : MonoBehaviour
    {
        [SerializeField] private WorldBridge bridge;
        [SerializeField] private PlayerInputReader input;
        [SerializeField] private ThirdPersonMotor motor;
        [SerializeField] private CursorLockOnClick cursorLock;
        [SerializeField] private CharacterView hero;
        [SerializeField] private Transform staff;
        [SerializeField] private SpellBolt bolt;
        [SerializeField] private FightCamera fightCamera;
        [SerializeField] private GateRevealCamera gateReveal;
        [SerializeField] private CinemachineBrain brain;
        [SerializeField] private GateView gate;
        [SerializeField] private RuneStone[] runes;
        [Tooltip("In the order the player meets them.")]
        [SerializeField] private MonsterView[] monsters;
        [SerializeField, Min(1f)] private float wakeRange = 5f;
        [SerializeField, Min(1f)] private float fightDistance = 3f;

        private string _levelId;
        private bool _reducedMotion;
        private bool _winPending;
        private CinemachineBlendDefinition _blend;

        /// <summary>The monster being fought, or null.</summary>
        public MonsterView Engaged { get; private set; }

        /// <summary>True while the page has a panel open, or is about to.</summary>
        public bool PanelOpen { get; private set; }

        private void Awake() => _blend = brain.DefaultBlend;

        private void OnEnable()
        {
            bridge.LevelStarted += OnLevelStarted;
            bridge.OutcomePlayed += OnOutcome;
            bridge.PanelClosed += OnPanelClosed;
            bridge.ReducedMotionChanged += OnReducedMotion;
            gate.EnterRequested += OnGateEntered;
            foreach (RuneStone rune in runes)
                rune.Touched += OnRuneTouched;
            foreach (MonsterView monster in monsters)
            {
                monster.Show(MonsterState.Buried);
                monster.Fight.Used += OnFightAgain;
            }
        }

        private void OnDisable()
        {
            bridge.LevelStarted -= OnLevelStarted;
            bridge.OutcomePlayed -= OnOutcome;
            bridge.PanelClosed -= OnPanelClosed;
            bridge.ReducedMotionChanged -= OnReducedMotion;
            gate.EnterRequested -= OnGateEntered;
            foreach (RuneStone rune in runes)
                rune.Touched -= OnRuneTouched;
            foreach (MonsterView monster in monsters)
                monster.Fight.Used -= OnFightAgain;
        }

        private void Update()
        {
            // The gate's own shot hands the controls back when it ends, which can be too early.
            if (PanelOpen && input.enabled)
                input.enabled = false;
            if (PanelOpen || _levelId == null)
                return;
            foreach (MonsterView monster in monsters)
                if (monster.State == MonsterState.Buried && Flat(monster.transform.position - motor.transform.position).magnitude < wakeRange)
                {
                    Engage(monster);
                    return;
                }
        }

        private void OnReducedMotion(bool reduced)
        {
            _reducedMotion = reduced;
            gateReveal.ReducedMotion = reduced;
            brain.DefaultBlend = reduced ? new CinemachineBlendDefinition(CinemachineBlendDefinition.Styles.Cut, 0f) : _blend;
        }

        private void OnLevelStarted(LevelSetup setup)
        {
            if (_levelId != null || setup.monsters.Length != monsters.Length)
                return; // already playing, or a level this scene doesn't show
            _levelId = setup.levelId;
            int beaten = 0;
            for (int i = 0; i < monsters.Length; i++)
            {
                monsters[i].ChallengeId = setup.monsters[i].challengeId;
                monsters[i].Show(setup.monsters[i].beaten ? MonsterState.Beaten : MonsterState.Buried);
                if (setup.monsters[i].beaten)
                    beaten++;
            }
            if (beaten > 0)
            {
                MonsterView next = Array.Find(monsters, m => m.State != MonsterState.Beaten);
                Vector3 goal = next != null ? next.transform.position : gate.transform.position;
                MoveHero(goal + Vector3.back * (wakeRange + 3f), goal);
            }
            ShowGate();
        }

        private void ShowGate()
        {
            if (Array.TrueForAll(monsters, m => m.State == MonsterState.Beaten))
                gate.SetState(GateState.Open);
        }

        private void OnRuneTouched(RuneStone rune)
        {
            if (PanelOpen)
                return;
            TakeControls();
            hero.Play("Interact");
            bridge.RuneTouched(Array.IndexOf(runes, rune));
        }

        private void OnFightAgain()
        {
            if (PanelOpen)
                return;
            MonsterView nearest = null;
            foreach (MonsterView monster in monsters)
                if (monster.State == MonsterState.Risen && (nearest == null || Distance(monster) < Distance(nearest)))
                    nearest = monster;
            if (nearest != null)
                Engage(nearest);
        }

        private float Distance(MonsterView monster) => Flat(monster.transform.position - motor.transform.position).magnitude;

        private void Engage(MonsterView monster)
        {
            Engaged = monster;
            TakeControls();
            StopAllCoroutines();
            StartCoroutine(BeginFight(monster));
        }

        private IEnumerator BeginFight(MonsterView monster)
        {
            // Every fight is staged the same way round, whichever side the player came from.
            Vector3 foe = monster.transform.position;
            Vector3 spot = foe - Vector3.forward * fightDistance;
            monster.transform.rotation = Quaternion.LookRotation(Vector3.back);
            fightCamera.Enter(spot, foe);
            Vector3 start = motor.transform.position;
            motor.enabled = false;
            if (!_reducedMotion)
                for (float t = 0f; t < 0.4f; t += Time.deltaTime)
                {
                    MoveHero(Vector3.Lerp(start, spot, Mathf.SmoothStep(0f, 1f, t / 0.4f)), foe);
                    yield return null;
                }
            MoveHero(spot, foe);
            yield return monster.Rise(_reducedMotion);
            bridge.MonsterEngaged(monster.ChallengeId);
        }

        private void OnOutcome(string challengeId, bool hit)
        {
            if (Engaged == null || Engaged.State != MonsterState.Fighting || Engaged.ChallengeId != challengeId)
                return;
            StopAllCoroutines();
            _winPending = hit;
            StartCoroutine(hit ? Hit(Engaged) : Miss(Engaged));
        }

        private IEnumerator Hit(MonsterView monster)
        {
            float cast = hero.Play("Spellcast_Shoot", 1.1f);
            yield return new WaitForSeconds(cast * 0.4f);
            yield return bolt.Fly(staff.position, monster.transform.position + Vector3.up * 1.1f);
            monster.Collapse();
            ShowGate();
        }

        private IEnumerator Miss(MonsterView monster)
        {
            yield return new WaitForSeconds(monster.Strike());
            hero.Play("Hit_A");
        }

        private void OnPanelClosed()
        {
            if (!PanelOpen)
                return;
            PanelOpen = false;
            if (Engaged != null)
            {
                // Closing the panel mid-spell must not lose a win the server has already recorded.
                if (Engaged.State != MonsterState.Beaten)
                {
                    if (_winPending)
                        Engaged.Collapse();
                    else
                        Engaged.Show(MonsterState.Risen);
                }
                StopAllCoroutines();
                _winPending = false;
                Engaged = null;
                fightCamera.Exit();
                ShowGate();
            }
            motor.enabled = true;
            input.enabled = true;
            cursorLock.enabled = true;
        }

        private void OnGateEntered()
        {
            if (_levelId == null)
                return;
            TakeControls();
            bridge.GateReached(_levelId);
        }

        private void TakeControls()
        {
            PanelOpen = true;
            input.enabled = false;
            cursorLock.enabled = false; // also frees the mouse for the page
        }

        private void MoveHero(Vector3 to, Vector3 facing)
        {
            // A CharacterController ignores a changed position while it is on.
            var controller = motor.GetComponent<CharacterController>();
            controller.enabled = false;
            Vector3 look = Flat(facing - to);
            motor.transform.SetPositionAndRotation(new Vector3(to.x, 0.02f, to.z),
                look.sqrMagnitude > 0.01f ? Quaternion.LookRotation(look) : motor.transform.rotation);
            controller.enabled = true;
        }

        private static Vector3 Flat(Vector3 v) => Vector3.ProjectOnPlane(v, Vector3.up);
    }
}

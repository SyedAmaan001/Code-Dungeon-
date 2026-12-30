using System;
using System.Linq;
using CodeDungeon.Bridge;
using CodeDungeon.Camera;
using CodeDungeon.Interaction;
using CodeDungeon.Player;
using CodeDungeon.Presentation;
using Unity.Cinemachine;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace CodeDungeon.EditorTools
{
    /// <summary>The hero, the rune stones, the three monsters, the gate and the director that runs them.</summary>
    public static partial class GraveyardBuilder
    {
        private const float GateZ = 24f;
        private static readonly string[] Moves = { "Idle", "Walking_A", "Running_A", "Interact", "Spellcast_Shoot", "Hit_A" };

        private static readonly string[] MonsterMoves =
            { "Idle_Combat", "Spawn_Ground_Skeletons", "Taunt", "1H_Melee_Attack_Chop", "Death_C_Skeletons" };

        private static void Actors()
        {
            var input = Object.FindFirstObjectByType<PlayerInputReader>();
            GameObject player = input.gameObject;
            player.transform.SetPositionAndRotation(OnPath(-21.5f) + Vector3.up * 0.1f, Quaternion.identity);
            foreach (string part in new[] { "Body", "FacingMarker" })
                Object.DestroyImmediate(player.transform.Find(part).gameObject);

            var reader = new SerializedObject(input);
            reader.FindProperty("mouseLookNeedsCapture").boolValue = true;
            reader.ApplyModifiedPropertiesWithoutUndo();

            CharacterView hero = Character("Adventurers/Mage", player.transform, _hero, Moves, "Idle");
            Assign(hero, "motor", player.GetComponent<ThirdPersonMotor>());
            foreach (string prop in new[] { "Spellbook", "Spellbook_open", "1H_Wand" })
                Part(hero.transform, prop).gameObject.SetActive(false);
            var tip = new GameObject("StaffTip").transform;
            tip.SetParent(Part(hero.transform, "2H_Staff"), false);
            Bounds staff = tip.parent.GetComponent<MeshFilter>().sharedMesh.bounds;
            tip.localPosition = new Vector3(staff.center.x, staff.max.y, staff.center.z);
            PointLight(tip.position, Rune, 1.6f, 4f, tip);

            RuneStone[] runes = { Stone(-17f, 2.3f), Stone(-11.5f, -2.4f) };
            MonsterView[] monsters =
            {
                Monster("Skeleton_Minion", -4.5f, 1f, "Skeleton_Blade", null),
                Monster("Skeleton_Rogue", 6f, 1.05f, "Skeleton_Axe", null),
                Monster("Skeleton_Warrior", 16.5f, 1.3f, "Skeleton_Axe", "Skeleton_Shield_Large_A")
            };
            var brain = Object.FindFirstObjectByType<CinemachineBrain>();
            var reveal = Object.FindFirstObjectByType<GateRevealCamera>();
            GateView gate = Gate(reveal);

            var shot = new GameObject("FightShot", typeof(CinemachineCamera), typeof(FightCamera));
            LensSettings lens = shot.GetComponent<CinemachineCamera>().Lens;
            lens.FieldOfView = 48f;
            lens.FarClipPlane = 140f;
            shot.GetComponent<CinemachineCamera>().Lens = lens;
            foreach (CinemachineCamera camera in Object.FindObjectsByType<CinemachineCamera>(FindObjectsSortMode.None))
                camera.Lens.FarClipPlane = 140f;

            var director = new GameObject("LevelDirector").AddComponent<LevelDirector>();
            Assign(director, "bridge", Object.FindFirstObjectByType<WorldBridge>());
            Assign(director, "input", input);
            Assign(director, "motor", player.GetComponent<ThirdPersonMotor>());
            Assign(director, "cursorLock", player.GetComponent<CursorLockOnClick>());
            Assign(director, "hero", hero);
            Assign(director, "staff", tip);
            Assign(director, "bolt", Bolt());
            Assign(director, "fightCamera", shot.GetComponent<FightCamera>());
            Assign(director, "gateReveal", reveal);
            Assign(director, "brain", brain);
            Assign(director, "gate", gate);
            Assign(director, "runes", runes.Cast<Object>().ToArray());
            Assign(director, "monsters", monsters.Cast<Object>().ToArray());

            EditorBuildSettings.scenes = new[] { "Boot", "Graveyard", "OvergrownGate" }
                .Select(name => new EditorBuildSettingsScene(Root + $"Scenes/{name}.unity", true)).ToArray();
        }

        private static void Assign(Object target, string field, params Object[] values)
        {
            var serialized = new SerializedObject(target);
            SerializedProperty property = serialized.FindProperty(field) ??
                throw new ArgumentException($"{target.GetType().Name} has no field {field}");
            if (property.isArray)
            {
                property.arraySize = values.Length;
                for (int i = 0; i < values.Length; i++)
                    property.GetArrayElementAtIndex(i).objectReferenceValue = values[i];
            }
            else
                property.objectReferenceValue = values[0];
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void AssignText(Object target, string field, string value)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(field).stringValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        private static Transform Part(Transform root, string name) =>
            root.GetComponentsInChildren<Transform>(true).First(t => t.name == name);

        private static CharacterView Character(string model, Transform parent, Material material, string[] moves, string idle)
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(Art + model + ".glb");
            var body = (GameObject)PrefabUtility.InstantiatePrefab(prefab, parent);
            PrefabUtility.UnpackPrefabInstance(body, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
            body.name = "Model";
            body.transform.localPosition = Vector3.zero;
            Material eyes = Glow("Eyes", new Color(1f, 0.42f, 0.12f), 4f);
            foreach (Renderer renderer in body.GetComponentsInChildren<Renderer>(true))
                renderer.sharedMaterial = renderer.name.EndsWith("Eyes") ? eyes : material;

            // The models carry up to 95 moves. Only the ones named here go into the download.
            var animation = body.GetComponentInChildren<Animation>(true);
            var kept = AnimationUtility.GetAnimationClips(animation.gameObject).Where(c => moves.Contains(c.name)).Distinct().ToArray();
            string missing = string.Join(", ", moves.Except(kept.Select(c => c.name)));
            if (missing != "")
                throw new InvalidOperationException($"{model} has no {missing}");
            AnimationUtility.SetAnimationClips(animation, kept);
            animation.clip = kept.First(c => c.name == idle);
            animation.playAutomatically = false;
            animation.cullingType = AnimationCullingType.AlwaysAnimate;

            var view = animation.gameObject.AddComponent<CharacterView>();
            AssignText(view, "idle", idle);
            return view;
        }

        private static Interactable Touch(GameObject target, string prompt, float range)
        {
            var interactable = target.AddComponent<Interactable>();
            interactable.Prompt = prompt;
            var serialized = new SerializedObject(interactable);
            serialized.FindProperty("range").floatValue = range;
            serialized.ApplyModifiedPropertiesWithoutUndo();
            return interactable;
        }

        private static RuneStone Stone(float z, float side)
        {
            GameObject stone = Place("Graveyard/shrine", OnPath(z, side), side > 0f ? -100f : 100f, 1.05f);
            stone.name = "RuneStone";
            Touch(stone, "Read the runes", 3.6f);
            Vector3 above = stone.transform.position + Vector3.up * 3.15f;
            GameObject sigil = Card("Sigil", above, 1.35f, Clear("RuneSigil", Tex("Original/sigil.png"), Rune * 1.5f, true), stone.transform);
            sigil.AddComponent<FaceCamera>();
            Card("Halo", above, 3f, Clear("RuneHalo", Tex("Original/glow.png"), Rune * 0.28f, true), stone.transform)
                .AddComponent<FaceCamera>();
            Light glow = PointLight(above + Vector3.down * 0.3f, Rune, 5f, 7f, stone.transform);

            var rune = stone.AddComponent<RuneStone>();
            Assign(rune, "sigil", sigil.GetComponent<Renderer>());
            Assign(rune, "readMaterial", Clear("RuneSigilRead", Tex("Original/sigil.png"), Lantern * 2.2f, true));
            Assign(rune, "glow", glow);
            return rune;
        }

        private static MonsterView Monster(string model, float z, float scale, string weapon, string shield)
        {
            var root = new GameObject(model);
            root.transform.SetPositionAndRotation(OnPath(z), Quaternion.Euler(0f, 180f, 0f));
            CharacterView body = Character("Skeletons/" + model, root.transform, _skeleton, MonsterMoves, "Idle_Combat");
            body.transform.localScale *= scale;
            Hold(weapon, Part(body.transform, "handslot.r"));
            if (shield != null)
                Hold(shield, Part(body.transform, "handslot.l"));

            ParticleSystem dirt = Emitter("Dirt", root.transform.position + Vector3.up * 0.1f, new Vector3(1.4f, 0.1f, 1.4f),
                Clear("Dirt", Tex("Original/mist.png"), Color.white, false), 0f, 1.4f, 0.4f, 1.5f, new Color(0.30f, 0.24f, 0.18f, 0.75f));
            dirt.transform.SetParent(root.transform);
            ParticleSystem.MainModule main = dirt.main;
            main.loop = false;
            main.prewarm = false;
            main.playOnAwake = false;
            main.duration = 1.2f;
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.4f, 1.6f);
            ParticleSystem.EmissionModule emission = dirt.emission;
            emission.rateOverTime = 34f;
            ParticleSystem.ShapeModule shape = dirt.shape;
            shape.rotation = new Vector3(-90f, 0f, 0f);

            // Lit cold from below, so it stands out against the lanterns.
            Light glow = PointLight(root.transform.TransformPoint(new Vector3(0.9f, 0.7f, 1.5f)), new Color(0.35f, 1f, 0.72f), 5f, 5.5f, root.transform);

            var view = root.AddComponent<MonsterView>();
            Assign(view, "body", body);
            Assign(view, "fight", Touch(root, "Face it again", 4.5f));
            Assign(view, "dirt", dirt);
            Assign(view, "glow", glow);
            return view;
        }

        /// <summary>Puts an item in a hand, keeping the size and turn its file was made with.</summary>
        private static void Hold(string item, Transform hand)
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(Art + $"Skeletons/{item}.fbx");
            var held = (GameObject)PrefabUtility.InstantiatePrefab(prefab, hand);
            foreach (MeshRenderer renderer in held.GetComponentsInChildren<MeshRenderer>())
                renderer.sharedMaterial = _skeleton;
        }

        private static SpellBolt Bolt()
        {
            var root = new GameObject("SpellBolt");
            var ball = new GameObject("Ball");
            ball.transform.SetParent(root.transform);
            Material glow = Clear("Spell", Tex("Original/glow.png"), Rune * 2.6f, true);
            Card("Core", Vector3.zero, 0.9f, glow, ball.transform).AddComponent<FaceCamera>();
            Card("Rune", Vector3.zero, 0.55f, Clear("RuneSigil", Tex("Original/sigil.png"), Rune * 1.5f, true), ball.transform)
                .AddComponent<FaceCamera>();
            PointLight(Vector3.zero, Rune, 14f, 7f, ball.transform);
            var trail = ball.AddComponent<TrailRenderer>();
            trail.sharedMaterial = glow;
            trail.time = 0.22f;
            trail.widthCurve = AnimationCurve.Linear(0f, 0.55f, 1f, 0f);
            trail.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;

            ParticleSystem burst = Emitter("Burst", Vector3.zero, Vector3.one * 0.3f, glow, 0f, 0.7f, 0.12f, 0.5f, Color.white);
            burst.transform.SetParent(root.transform);
            ParticleSystem.MainModule main = burst.main;
            main.loop = false;
            main.prewarm = false;
            main.playOnAwake = false;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.startSpeed = new ParticleSystem.MinMaxCurve(1.5f, 6f);
            ParticleSystem.EmissionModule emission = burst.emission;
            emission.SetBursts(new[] { new ParticleSystem.Burst(0f, 46) });
            ParticleSystem.ShapeModule shape = burst.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.2f;
            shape.scale = Vector3.one;

            var bolt = root.AddComponent<SpellBolt>();
            Assign(bolt, "bolt", ball);
            Assign(bolt, "burst", burst);
            ball.SetActive(false);
            return bolt;
        }

        private static GateView Gate(GateRevealCamera reveal)
        {
            const float size = 1.25f;
            var at = new Vector3(0f, 0f, GateZ);
            GameObject arch = Place("Graveyard/arch_gate", at, 0f, size, solid: false);
            PrefabUtility.UnpackPrefabInstance(arch, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
            arch.name = "Gate";
            foreach (MeshRenderer renderer in arch.GetComponentsInChildren<MeshRenderer>())
                renderer.gameObject.isStatic = false;

            Transform Door(string leaf, string name, float hinge)
            {
                var pivot = new GameObject(name).transform;
                pivot.SetParent(arch.transform);
                pivot.localPosition = new Vector3(hinge, 0f, 0f);
                pivot.localRotation = Quaternion.identity;
                pivot.localScale = Vector3.one;
                Part(arch.transform, leaf).SetParent(pivot, true);
                return pivot;
            }
            Transform left = Door("arch_gate_left", "LeftDoor", -1.5f);
            Transform right = Door("arch_gate_right", "RightDoor", 1.5f);

            // The player never walks out: the page takes over when the doors have opened.
            var barrier = new GameObject("EntranceBarrier").AddComponent<BoxCollider>();
            barrier.transform.SetParent(arch.transform, false);
            barrier.center = new Vector3(0f, 2f, 0f);
            barrier.size = new Vector3(5f, 5f, 0.7f);

            GameObject sigil = Card("Sigil", at + new Vector3(0f, 3.1f, -0.35f), 1.5f, null, arch.transform);
            Material dark = Clear("GateSealed", Tex("Original/sigil.png"), new Color(0.55f, 0.16f, 0.1f, 0.9f), true);
            Material lit = Clear("GateLit", Tex("Original/sigil.png"), Rune * 2f, true);
            sigil.GetComponent<Renderer>().sharedMaterial = dark;

            Touch(arch, "Examine the gate", 4f);
            var gate = arch.AddComponent<GateView>();
            Assign(gate, "leftDoor", left);
            Assign(gate, "rightDoor", right);
            Assign(gate, "sigil", sigil.GetComponent<Renderer>());
            Assign(gate, "sigilSealed", dark);
            Assign(gate, "sigilLit", lit);
            Assign(gate, "reveal", reveal);
            AssignText(gate, "sealedMessage", "The gate is sealed. Something still guards this place.");
            Lamp(new Vector3(-4.2f, 0f, GateZ - 1.2f), 90f);
            Lamp(new Vector3(4.2f, 0f, GateZ - 1.2f), -90f);

            Transform shot = GameObject.Find("GateRevealShot").transform;
            shot.position = new Vector3(-2.8f, 1.5f, GateZ - 8.5f);
            shot.rotation = Quaternion.LookRotation(at + Vector3.up * 2.4f - shot.position);
            return gate;
        }
    }
}

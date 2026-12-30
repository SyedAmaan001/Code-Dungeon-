using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace CodeDungeon.EditorTools
{
    /// <summary>
    /// Builds Graveyard.unity (level 1) from the grey-box scene's player and camera rig, the CC0 kits
    /// and our own textures. Run it again after changing this file: hand edits to the scene are lost.
    /// </summary>
    public static partial class GraveyardBuilder
    {
        private const string Root = "Assets/CodeDungeon/";
        private const string Art = Root + "Art/";
        private const string Mats = Art + "Materials/";
        public const string ScenePath = Root + "Scenes/Graveyard.unity";

        private static readonly Color Mist = new(0.23f, 0.37f, 0.35f);
        private static readonly Color Lantern = new(1f, 0.56f, 0.2f);
        private static readonly Color Rune = new(0.25f, 0.95f, 0.85f);

        private static System.Random _random;
        private static Transform _scenery;
        private static Material _stone, _darkWood, _bone, _dungeon, _hero, _skeleton;

        [MenuItem("Code Dungeon/Build Graveyard")]
        public static void Build()
        {
            _random = new System.Random(11);
            System.IO.Directory.CreateDirectory(Mats);
            EditorSceneManager.OpenScene(Root + "Scenes/OvergrownGate.unity", OpenSceneMode.Single);
            EditorSceneManager.SaveScene(EditorSceneManager.GetActiveScene(), ScenePath);
            foreach (string old in new[] { "GreyBox", "ExaminePoints", "Directional Light", "Gate" })
                Object.DestroyImmediate(GameObject.Find(old));

            _scenery = new GameObject("Scenery").transform;
            MakeMaterials();
            Atmosphere();
            Ground();
            Path();
            Graves();
            Edges();
            Grass();
            Particles();
            Actors();

            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveScene(EditorSceneManager.GetActiveScene());
            AssetDatabase.SaveAssets();
        }

        /// <summary>The path's sideways bend at a distance along it.</summary>
        private static float PathX(float z) => 2.4f * Mathf.Sin((z + 20f) * 0.13f) * Mathf.InverseLerp(24f, 14f, z);

        private static Vector3 OnPath(float z, float side = 0f) => new(PathX(z) + side, 0f, z);

        private static float Range(float min, float max) => Mathf.Lerp(min, max, (float)_random.NextDouble());

        // ---- Materials ----------------------------------------------------------------------

        private static Material Asset(string name, string shader)
        {
            string path = Mats + name + ".mat";
            var material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material == null)
            {
                material = new Material(Shader.Find(shader));
                AssetDatabase.CreateAsset(material, path);
            }
            material.shader = Shader.Find(shader);
            return material;
        }

        private static Texture2D Tex(string path) => AssetDatabase.LoadAssetAtPath<Texture2D>(Art + path);

        private static Material Lit(string name, Texture texture, Color tint, float smoothness = 0.05f)
        {
            Material m = Asset(name, "Universal Render Pipeline/Lit");
            m.SetTexture("_BaseMap", texture);
            m.SetColor("_BaseColor", tint);
            m.SetFloat("_Smoothness", smoothness);
            EditorUtility.SetDirty(m);
            return m;
        }

        private static Material Glow(string name, Color colour, float intensity)
        {
            Material m = Asset(name, "Universal Render Pipeline/Unlit");
            m.SetColor("_BaseColor", colour * intensity);
            EditorUtility.SetDirty(m);
            return m;
        }

        /// <summary>A see-through, unlit material: additive for light, blended for mist.</summary>
        private static Material Clear(string name, Texture texture, Color colour, bool additive)
        {
            Material m = Asset(name, "Universal Render Pipeline/Particles/Unlit");
            m.SetTexture("_BaseMap", texture);
            m.SetColor("_BaseColor", colour);
            m.SetFloat("_Surface", 1f);
            m.SetFloat("_Blend", additive ? 2f : 0f);
            m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            m.SetFloat("_DstBlend", (float)(additive ? BlendMode.One : BlendMode.OneMinusSrcAlpha));
            m.SetFloat("_ZWrite", 0f);
            m.SetFloat("_Cull", (float)CullMode.Off);
            m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            m.SetOverrideTag("RenderType", "Transparent");
            m.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(m);
            return m;
        }

        private static void MakeMaterials()
        {
            foreach (string wrap in new[] { "grass", "sigil", "mist", "glow" })
            {
                var importer = (TextureImporter)AssetImporter.GetAtPath(Art + $"Original/{wrap}.png");
                if (importer.wrapMode == TextureWrapMode.Clamp && importer.alphaIsTransparency)
                    continue;
                importer.wrapMode = TextureWrapMode.Clamp;
                importer.alphaIsTransparency = true;
                importer.SaveAndReimport();
            }
            string atlas = AssetDatabase.FindAssets("t:Texture2D", new[] { Art + "Graveyard" })
                .Select(AssetDatabase.GUIDToAssetPath).First().Substring(Art.Length);
            _stone = Lit("Stone", Tex(atlas), new Color(0.62f, 0.72f, 0.70f));
            _darkWood = Lit("DeadTree", Tex(atlas), new Color(0.20f, 0.22f, 0.24f));
            _bone = Lit("Bone", Tex(atlas), new Color(0.80f, 0.76f, 0.62f));
            _dungeon = Lit("Dungeon", Tex("Dungeon/dungeon_texture.png"), new Color(0.62f, 0.70f, 0.70f));
            _hero = Lit("Mage", Tex("Adventurers/mage_texture.png"), new Color(0.92f, 0.92f, 0.95f), 0.15f);
            _skeleton = Lit("Skeleton", Tex("Skeletons/skeleton_texture.png"), new Color(0.92f, 0.88f, 0.78f), 0.1f);
        }

        // ---- Pieces -------------------------------------------------------------------------

        private static GameObject Place(string model, Vector3 at, float yaw, float scale = 1f, Material material = null,
            Transform parent = null, bool solid = true)
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(Art + model + ".fbx");
            var piece = (GameObject)PrefabUtility.InstantiatePrefab(prefab, parent != null ? parent : _scenery);
            piece.transform.SetPositionAndRotation(at, Quaternion.Euler(0f, yaw, 0f));
            piece.transform.localScale = Vector3.one * scale;
            foreach (MeshRenderer renderer in piece.GetComponentsInChildren<MeshRenderer>())
            {
                renderer.sharedMaterial = material != null ? material : _stone;
                if (solid)
                    renderer.gameObject.AddComponent<BoxCollider>();
                renderer.gameObject.isStatic = parent == null;
            }
            return piece;
        }

        private static Light PointLight(Vector3 at, Color colour, float intensity, float range, Transform parent = null)
        {
            var light = new GameObject("Light").AddComponent<Light>();
            light.transform.SetParent(parent != null ? parent : _scenery);
            light.transform.position = at;
            light.type = LightType.Point;
            light.color = colour;
            light.intensity = intensity;
            light.range = range;
            light.shadows = LightShadows.None;
            return light;
        }

        private static GameObject Card(string name, Vector3 at, float size, Material material, Transform parent = null)
        {
            var quad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Object.DestroyImmediate(quad.GetComponent<Collider>());
            quad.name = name;
            quad.transform.SetParent(parent != null ? parent : _scenery);
            quad.transform.position = at;
            quad.transform.localScale = Vector3.one * size;
            var renderer = quad.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            return quad;
        }

        private static void Lamp(Vector3 at, float yaw)
        {
            GameObject post = Place("Graveyard/post_lantern", at, yaw);
            Vector3 flame = post.transform.TransformPoint(new Vector3(0f, 2.05f, 1.15f));
            PointLight(flame, Lantern, 9f, 9f);
            GameObject halo = Card("Halo", flame, 2.6f, Clear("LanternHalo", Tex("Original/glow.png"), Lantern * 0.55f, true));
            halo.AddComponent<Presentation.FaceCamera>();
        }

        // ---- Scene --------------------------------------------------------------------------

        private static void Atmosphere()
        {
            // The browser renderer lights each object with this many lamps. Fewer leaves seams on the ground.
            var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>("Assets/Settings/Mobile_RPAsset.asset");
            pipeline.maxAdditionalLightsCount = 8;
            EditorUtility.SetDirty(pipeline);

            Material sky = Asset("Sky", "Skybox/Panoramic");
            sky.SetTexture("_MainTex", Tex("Original/sky.png"));
            sky.SetFloat("_Exposure", 0.85f);
            sky.SetFloat("_Rotation", 90f);
            RenderSettings.skybox = sky;
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = Mist;
            RenderSettings.fogDensity = 0.026f;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.26f, 0.40f, 0.40f);
            RenderSettings.ambientEquatorColor = new Color(0.17f, 0.25f, 0.25f);
            RenderSettings.ambientGroundColor = new Color(0.09f, 0.09f, 0.08f);

            // Low and ahead of the player, so stones and trees read as dark shapes with lit edges.
            var sun = new GameObject("Dusk").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = new Color(0.86f, 0.90f, 0.66f);
            sun.intensity = 1.25f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.85f;
            sun.transform.rotation = Quaternion.Euler(24f, 205f, 0f);

            const string path = Art + "Materials/GraveyardVolume.asset";
            AssetDatabase.DeleteAsset(path);
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, path);
            T Add<T>() where T : VolumeComponent
            {
                T component = profile.Add<T>(true);
                AssetDatabase.AddObjectToAsset(component, profile);
                return component;
            }
            var bloom = Add<Bloom>();
            bloom.threshold.value = 0.95f;
            bloom.intensity.value = 0.9f;
            bloom.scatter.value = 0.65f;
            var vignette = Add<Vignette>();
            vignette.intensity.value = 0.36f;
            vignette.smoothness.value = 0.5f;
            vignette.color.value = new Color(0.02f, 0.05f, 0.06f);
            Add<Tonemapping>().mode.value = TonemappingMode.Neutral;
            var grade = Add<ColorAdjustments>();
            grade.postExposure.value = 0.15f;
            grade.contrast.value = 16f;
            grade.saturation.value = 6f;
            var volume = new GameObject("Look").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = profile;

            UnityEngine.Camera camera = UnityEngine.Camera.main;
            camera.clearFlags = CameraClearFlags.Skybox;
            camera.farClipPlane = 140f;
            var data = camera.GetUniversalAdditionalCameraData();
            data.renderPostProcessing = true;
            data.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
        }

        private static Mesh Save(Mesh mesh, string name)
        {
            string path = Mats + name + ".asset";
            AssetDatabase.DeleteAsset(path);
            AssetDatabase.CreateAsset(mesh, path);
            return mesh;
        }

        private static void Ground()
        {
            // Flat where the player walks, rolling into low hills outside the fence.
            const int cells = 60;
            const float size = 150f;
            var vertices = new List<Vector3>();
            var uvs = new List<Vector2>();
            var triangles = new List<int>();
            for (int z = 0; z <= cells; z++)
                for (int x = 0; x <= cells; x++)
                {
                    float px = (x / (float)cells - 0.5f) * size, pz = (z / (float)cells - 0.5f) * size + 5f;
                    float outside = Mathf.Max(Mathf.Abs(px) - 12f, Mathf.Max(-26f - pz, pz - 42f));
                    float height = Mathf.Clamp01(outside / 22f) * (1.5f + 5f * Mathf.PerlinNoise(px * 0.05f + 9f, pz * 0.05f + 3f));
                    vertices.Add(new Vector3(px, height, pz));
                    uvs.Add(new Vector2(px, pz) / 11f);
                    if (x == cells || z == cells)
                        continue;
                    int i = z * (cells + 1) + x;
                    triangles.AddRange(new[] { i, i + cells + 1, i + 1, i + 1, i + cells + 1, i + cells + 2 });
                }
            var mesh = new Mesh { name = "Ground" };
            mesh.SetVertices(vertices);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateNormals();
            Save(mesh, "GroundMesh");
            var ground = new GameObject("Ground", typeof(MeshCollider));
            ground.transform.SetParent(_scenery);
            ground.GetComponent<MeshCollider>().sharedMesh = mesh;

            // Drawn in tiles, because the browser renderer lights each object with four lamps at most.
            Material material = Lit("Ground", Tex("Original/ground.png"), new Color(0.72f, 0.76f, 0.70f));
            Vector3[] normals = mesh.normals;
            const int tile = 6;
            for (int tz = 0; tz < cells; tz += tile)
                for (int tx = 0; tx < cells; tx += tile)
                {
                    var index = new List<int>();
                    for (int z = tz; z <= tz + tile; z++)
                        for (int x = tx; x <= tx + tile; x++)
                            index.Add(z * (cells + 1) + x);
                    var part = new Mesh { name = $"Ground {tx / tile},{tz / tile}" };
                    part.SetVertices(index.Select(i => vertices[i]).ToList());
                    part.SetUVs(0, index.Select(i => uvs[i]).ToList());
                    part.SetNormals(index.Select(i => normals[i]).ToList());
                    var quads = new List<int>();
                    for (int z = 0; z < tile; z++)
                        for (int x = 0; x < tile; x++)
                        {
                            int i = z * (tile + 1) + x;
                            quads.AddRange(new[] { i, i + tile + 1, i + 1, i + 1, i + tile + 1, i + tile + 2 });
                        }
                    part.SetTriangles(quads, 0);
                    AssetDatabase.AddObjectToAsset(part, mesh);
                    Draw(part.name, part, material, ground.transform);
                }
        }

        private static void Draw(string name, Mesh mesh, Material material, Transform parent)
        {
            var piece = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
            piece.transform.SetParent(parent);
            piece.GetComponent<MeshFilter>().sharedMesh = mesh;
            piece.GetComponent<MeshRenderer>().sharedMaterial = material;
            piece.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
        }

        private static void Path()
        {
            string[] slabs = { "path_A", "path_B", "path_C", "path_D" };
            for (float z = -23f; z < 30f; z += 1.55f)
                Place("Graveyard/" + slabs[_random.Next(4)], OnPath(z, Range(-0.35f, 0.35f)) + Vector3.down * 0.05f,
                    _random.Next(4) * 90f + Range(-14f, 14f), Range(1.05f, 1.3f), solid: false);
            Lamp(OnPath(-18f, -2.6f), 90f);
            Lamp(OnPath(-9.5f, 2.9f), -90f);
            Lamp(OnPath(-0.5f, -3.0f), 90f);
            Lamp(OnPath(8f, 3.0f), -90f);
            Lamp(OnPath(16.5f, -3.2f), 90f);
        }

        private static void Graves()
        {
            string[] stones = { "grave_A", "grave_B", "gravestone", "gravemarker_A", "gravemarker_B", "grave_A_destroyed", "plaque" };
            for (float z = -21f; z <= 20f; z += 3.4f)
                foreach (int side in new[] { -1, 1 })
                    for (int row = 0; row < 2; row++)
                    {
                        float x = side * (4.6f + row * 3.1f) + Range(-0.6f, 0.6f);
                        if (Mathf.Abs(x - PathX(z)) < 3.4f || _random.NextDouble() < 0.18)
                            continue;
                        GameObject stone = Place("Graveyard/" + stones[_random.Next(stones.Length)],
                            new Vector3(x, -0.05f, z + Range(-0.8f, 0.8f)), 180f + Range(-22f, 22f), Range(0.95f, 1.3f));
                        stone.transform.Rotate(Range(-7f, 7f), 0f, Range(-7f, 7f), Space.Self);
                    }
            // One tall landmark, as in the reference picture.
            Place("Graveyard/pillar", new Vector3(7.2f, 0f, 4f), 20f, 1.25f);
            Place("Graveyard/shrine_candles", OnPath(-15.5f, -3.9f), 70f, 1.1f);
            Place("Graveyard/coffin", new Vector3(-6.6f, 0f, 11.5f), 35f, 0.95f, _stone);
            Place("Graveyard/skull_candle", new Vector3(-4.7f, 0f, 10f), 140f, 0.7f, _bone);
            PointLight(new Vector3(-4.7f, 1.2f, 10f), Lantern, 3f, 4.5f);
            foreach (string bone in new[] { "skull", "ribcage", "bone_A", "bone_B", "bone_C" })
                for (int i = 0; i < 2; i++)
                    Place("Graveyard/" + bone, OnPath(Range(0f, 1f) < 0.5f ? Range(-20f, -9f) : Range(9f, 13f), (_random.Next(2) * 2 - 1) * Range(2.3f, 3.4f)) + Vector3.up * 0.12f,
                        Range(0f, 360f), 0.6f, _bone, solid: false);
        }

        private static void Edges()
        {
            foreach (int side in new[] { -1, 1 })
            {
                for (float z = -24f; z < 26f; z += 4f)
                    Place(_random.NextDouble() < 0.25 ? "Graveyard/fence_broken" : "Graveyard/fence", new Vector3(side * 11.5f, 0f, z), 90f);
                Block(new Vector3(side * 11.5f, 2f, 0f), new Vector3(0.6f, 5f, 60f));
            }
            for (float x = -10f; x < 12f; x += 4f)
            {
                Place("Graveyard/fence", new Vector3(x, 0f, -26f), 0f);
                if (Mathf.Abs(x) > 3f)
                    Place("Graveyard/fence", new Vector3(x + Mathf.Sign(x) * 0.4f, 0f, 24f), 0f);
            }
            Block(new Vector3(0f, 2f, -26f), new Vector3(24f, 5f, 0.6f));
            Block(new Vector3(-7.2f, 2f, 24f), new Vector3(9f, 5f, 0.6f));
            Block(new Vector3(7.2f, 2f, 24f), new Vector3(9f, 5f, 0.6f));

            string[] trees = { "tree_dead_large", "tree_dead_medium", "tree_dead_small" };
            void Tree(float x, float z, float scale) =>
                Place("Graveyard/" + trees[_random.Next(3)], new Vector3(x, -0.2f, z), Range(0f, 360f), scale, _darkWood, solid: false);
            for (int i = 0; i < 46; i++)
            {
                float angle = i / 46f * Mathf.PI * 2f;
                float radius = Range(0f, 14f);
                Tree(Mathf.Cos(angle) * (15f + radius), Mathf.Sin(angle) * (31f + radius) + 4f, Range(1.9f, 3.6f));
            }
            Tree(-7.6f, -13f, 2.7f);
            Tree(8.4f, -4f, 2.3f);
            Tree(-8.6f, 5f, 2.6f);
            Tree(8.2f, 15f, 2.5f);

            // Beyond the gate: the crypt the next level lies under.
            Place("Graveyard/crypt", new Vector3(0f, 0f, 37f), 180f, 1.35f);
            PointLight(new Vector3(0f, 2.4f, 31f), Lantern, 16f, 13f);
        }

        private static void Block(Vector3 centre, Vector3 size)
        {
            var wall = new GameObject("Boundary").AddComponent<BoxCollider>();
            wall.transform.SetParent(_scenery);
            wall.transform.position = centre;
            wall.size = size;
        }

        private static void Grass()
        {
            Material Blades(string name, Color tint)
            {
                Material m = Lit(name, Tex("Original/grass.png"), tint, 0f);
                m.SetFloat("_AlphaClip", 1f);
                m.SetFloat("_Cutoff", 0.4f);
                m.EnableKeyword("_ALPHATEST_ON");
                m.SetFloat("_Cull", (float)CullMode.Off);
                m.renderQueue = (int)RenderQueue.AlphaTest;
                return m;
            }
            Material gold = Blades("GrassGold", new Color(0.80f, 0.52f, 0.20f));
            Material moss = Blades("GrassMoss", new Color(0.24f, 0.36f, 0.28f));
            for (int band = 0; band < 6; band++)
            {
                Clumps($"GrassGold{band}", gold, 87, -25f + band * 9f);
                Clumps($"GrassMoss{band}", moss, 104, -25f + band * 9f);
            }
        }

        /// <summary>Scatters crossed cards as one mesh, so each colour is one draw call per nine metres.</summary>
        private static void Clumps(string name, Material material, int count, float from)
        {
            var vertices = new List<Vector3>();
            var normals = new List<Vector3>();
            var uvs = new List<Vector2>();
            var triangles = new List<int>();
            for (int n = 0; n < count; n++)
            {
                float z = Range(from, from + 9f);
                float x = Range(-11f, 11f);
                if (Mathf.Abs(x - PathX(z)) < 1.7f)
                    continue;
                float height = Range(0.35f, 0.95f), width = height * Range(0.9f, 1.4f), turn = Range(0f, 180f);
                for (int card = 0; card < 2; card++)
                {
                    Vector3 across = Quaternion.Euler(0f, turn + card * 90f, 0f) * Vector3.right * width * 0.5f;
                    var foot = new Vector3(x, -0.03f, z);
                    int i = vertices.Count;
                    vertices.AddRange(new[] { foot - across, foot + across, foot - across + Vector3.up * height, foot + across + Vector3.up * height });
                    uvs.AddRange(new[] { Vector2.zero, Vector2.right, Vector2.up, Vector2.one });
                    normals.AddRange(Enumerable.Repeat(Vector3.up, 4));
                    triangles.AddRange(new[] { i, i + 2, i + 1, i + 1, i + 2, i + 3 });
                }
            }
            var mesh = new Mesh { name = name };
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);
            Save(mesh, name + "Mesh");
            Draw(name, mesh, material, _scenery);
        }

        private static ParticleSystem Emitter(string name, Vector3 at, Vector3 box, Material material, float rate, float life,
            float minSize, float maxSize, Color colour)
        {
            var system = new GameObject(name).AddComponent<ParticleSystem>();
            system.transform.SetParent(_scenery);
            system.transform.position = at;
            ParticleSystem.MainModule main = system.main;
            main.loop = true;
            main.prewarm = true;
            main.startLifetime = life;
            main.startSpeed = 0f;
            main.startSize = new ParticleSystem.MinMaxCurve(minSize, maxSize);
            main.startRotation = new ParticleSystem.MinMaxCurve(0f, Mathf.PI * 2f);
            main.startColor = colour;
            main.maxParticles = 300;
            ParticleSystem.EmissionModule emission = system.emission;
            emission.rateOverTime = rate;
            ParticleSystem.ShapeModule shape = system.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = box;
            ParticleSystem.ColorOverLifetimeModule fade = system.colorOverLifetime;
            fade.enabled = true;
            var gradient = new Gradient();
            gradient.SetKeys(new[] { new GradientColorKey(Color.white, 0f) },
                new[] { new GradientAlphaKey(0f, 0f), new GradientAlphaKey(1f, 0.3f), new GradientAlphaKey(1f, 0.7f), new GradientAlphaKey(0f, 1f) });
            fade.color = gradient;
            var renderer = system.GetComponent<ParticleSystemRenderer>();
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            return system;
        }

        private static void Drift(ParticleSystem system, Vector3 min, Vector3 max)
        {
            ParticleSystem.VelocityOverLifetimeModule velocity = system.velocityOverLifetime;
            velocity.enabled = true;
            velocity.x = new ParticleSystem.MinMaxCurve(min.x, max.x);
            velocity.y = new ParticleSystem.MinMaxCurve(min.y, max.y);
            velocity.z = new ParticleSystem.MinMaxCurve(min.z, max.z);
        }

        private static void Particles()
        {
            Material mist = Clear("Mist", Tex("Original/mist.png"), Color.white, false);
            ParticleSystem low = Emitter("GroundMist", new Vector3(0f, 0.5f, 4f), new Vector3(26f, 0.4f, 58f), mist, 5f, 16f, 6f, 11f,
                new Color(0.50f, 0.68f, 0.63f, 0.13f));
            Drift(low, new Vector3(0.12f, 0f, -0.05f), new Vector3(0.4f, 0.02f, 0.05f));
            Material spark = Clear("Ember", Tex("Original/glow.png"), new Color(1.6f, 0.8f, 0.3f), true);
            ParticleSystem embers = Emitter("Embers", new Vector3(0f, 1.6f, 2f), new Vector3(16f, 3f, 50f), spark, 11f, 7f, 0.04f, 0.10f,
                new Color(1f, 0.7f, 0.35f, 1f));
            Drift(embers, new Vector3(-0.2f, 0.05f, -0.2f), new Vector3(0.35f, 0.35f, 0.2f));
        }
    }
}

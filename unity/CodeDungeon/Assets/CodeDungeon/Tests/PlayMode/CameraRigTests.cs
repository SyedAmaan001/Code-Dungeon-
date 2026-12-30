using System.Collections;
using System.Linq;
using CodeDungeon.Camera;
using CodeDungeon.Player;
using NUnit.Framework;
using Unity.Cinemachine;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>
    /// Plays the real OvergrownGate scene and checks its camera rig. Game time advances by a fixed
    /// step per frame, so results don't depend on how fast the machine runs.
    /// </summary>
    public class CameraRigTests : InputTestFixture
    {
        private const string SceneName = "OvergrownGate";

        private Keyboard _keyboard;
        private Mouse _mouse;
        private Gamepad _gamepad;
        private ThirdPersonMotor _motor;
        private PlayerInputReader _reader;
        private CinemachineBrain _brain;
        private CinemachineOrbitalFollow _orbit;
        private GateRevealCamera _reveal;
        private Transform _pivot;

        // Filled in by CheckCamera, straight after Cinemachine moves the camera each frame.
        private int _frames, _clippedFrames, _pulledInFrames;
        private string _firstClip;

        public override void Setup()
        {
            base.Setup();
            _keyboard = InputSystem.AddDevice<Keyboard>();
            _mouse = InputSystem.AddDevice<Mouse>();
            _gamepad = InputSystem.AddDevice<Gamepad>();
            Time.captureDeltaTime = 1f / 60f;
            _frames = _clippedFrames = _pulledInFrames = 0;
            _firstClip = null;
        }

        public override void TearDown()
        {
            CinemachineCore.CameraUpdatedEvent.RemoveListener(CheckCamera);
            Time.captureDeltaTime = 0f;
            base.TearDown();
        }

        [UnityTearDown]
        public IEnumerator UnloadScene()
        {
            Scene loaded = SceneManager.GetSceneByName(SceneName);
            if (!loaded.isLoaded)
                yield break;
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterCameraRig" + Time.frameCount));
            yield return SceneManager.UnloadSceneAsync(loaded);
        }

        private IEnumerator LoadScene()
        {
            yield return SceneManager.LoadSceneAsync(SceneName, LoadSceneMode.Single);
            _reader = Object.FindFirstObjectByType<PlayerInputReader>();
            _motor = Object.FindFirstObjectByType<ThirdPersonMotor>();
            _brain = Object.FindFirstObjectByType<CinemachineBrain>();
            _orbit = Object.FindFirstObjectByType<CinemachineOrbitalFollow>();
            _reveal = Object.FindFirstObjectByType<GateRevealCamera>();
            Assert.That(_brain, Is.Not.Null, "Main Camera needs a CinemachineBrain");
            Assert.That(_orbit, Is.Not.Null, "the scene needs a follow camera");
            Assert.That(_reveal, Is.Not.Null, "the scene needs a gate reveal");
            _pivot = _orbit.GetComponent<CinemachineCamera>().Follow;
            yield return new WaitForSeconds(0.5f);
        }

        private Vector3 CameraPosition => _brain.transform.position;

        // ---- following and looking -------------------------------------------------------------

        [UnityTest]
        public IEnumerator Follow_KeepsPlayerCentredWhileMoving()
        {
            yield return LoadScene();
            Vector3 start = CameraPosition;
            Press(_keyboard.wKey);
            yield return new WaitForSeconds(1f);
            Assert.That(CameraPosition.z - start.z, Is.GreaterThan(3f), "camera should travel with the player");

            Release(_keyboard.wKey);
            yield return new WaitForSeconds(0.2f);
            Assert.That(Vector3.Distance(CameraPosition, _pivot.position), Is.EqualTo(_orbit.Radius).Within(0.05f));
            Assert.That(Vector3.Angle(_brain.transform.forward, _pivot.position - CameraPosition), Is.LessThan(0.5f));
        }

        [UnityTest]
        public IEnumerator Mouse_TurnsBySameAmountAtAnyFrameRate()
        {
            yield return LoadScene();
            foreach (int fps in new[] { 30, 120 })
            {
                Time.captureDeltaTime = 1f / fps;
                yield return null;
                float before = _orbit.HorizontalAxis.Value;
                for (int i = 0; i < 10; i++)
                {
                    Set(_mouse.delta, new Vector2(20f, 0f), queueEventOnly: true);
                    yield return null;
                }
                yield return null;
                Assert.That(_orbit.HorizontalAxis.Value - before, Is.EqualTo(24f).Within(0.1f), $"200 units at {fps} fps");
            }
        }

        [UnityTest]
        public IEnumerator Mouse_TurnsNothingUntilTheGameHasCapturedIt()
        {
            yield return LoadScene();
            Cursor.lockState = CursorLockMode.None;
            foreach (bool needsCapture in new[] { true, false })
            {
                _reader.MouseLookNeedsCapture = needsCapture;
                float before = _orbit.HorizontalAxis.Value;
                Set(_mouse.delta, new Vector2(50f, 0f), queueEventOnly: true);
                yield return null;
                yield return null;
                Assert.That(Mathf.Abs(_orbit.HorizontalAxis.Value - before) > 1f, Is.EqualTo(!needsCapture), $"needs capture: {needsCapture}");
            }
        }

        [UnityTest]
        public IEnumerator Stick_TurnsAtSameSpeedAtAnyFrameRate()
        {
            yield return LoadScene();
            foreach (int fps in new[] { 30, 120 })
            {
                Time.captureDeltaTime = 1f / fps;
                yield return null;
                float before = _orbit.HorizontalAxis.Value;
                Set(_gamepad.rightStick, Vector2.right);
                for (int i = 0; i < fps / 2; i++)
                    yield return null;
                Set(_gamepad.rightStick, Vector2.zero);
                yield return null;
                float turned = Mathf.DeltaAngle(before, _orbit.HorizontalAxis.Value);
                Assert.That(turned, Is.EqualTo(80f).Within(6f), $"half a second at full stick, {fps} fps");
            }
        }

        [UnityTest]
        public IEnumerator Look_UpAndDownStopsAtTheLimits()
        {
            yield return LoadScene();
            Set(_gamepad.rightStick, Vector2.up);
            yield return new WaitForSeconds(2f);
            Assert.That(_orbit.VerticalAxis.Value, Is.EqualTo(_orbit.VerticalAxis.Range.x).Within(0.01f), "looking up");
            Set(_gamepad.rightStick, Vector2.down);
            yield return new WaitForSeconds(2f);
            Assert.That(_orbit.VerticalAxis.Value, Is.EqualTo(_orbit.VerticalAxis.Range.y).Within(0.01f), "looking down");
        }

        [UnityTest]
        public IEnumerator Movement_FollowsWhereTheCameraLooks()
        {
            yield return LoadScene();
            _orbit.HorizontalAxis.Value = 90f;
            yield return new WaitForSeconds(0.1f);
            Vector3 start = _motor.transform.position;
            Press(_keyboard.wKey);
            yield return new WaitForSeconds(0.5f);
            Vector3 moved = _motor.transform.position - start;
            Assert.That(moved.x, Is.GreaterThan(1f), "W should walk where the camera looks (+X)");
            Assert.That(Mathf.Abs(moved.z), Is.LessThan(0.1f), "W should not drift sideways");
        }

        // ---- walls -----------------------------------------------------------------------------

        private void CheckCamera(CinemachineBrain brain)
        {
            if (brain != _brain)
                return;
            _frames++;
            if (Vector3.Distance(CameraPosition, _pivot.position) < _orbit.Radius - 0.5f)
                _pulledInFrames++;

            // The picture shows through a wall when the camera, or any corner of its near plane, is
            // inside the wall or behind it as seen from the player.
            var view = brain.GetComponent<UnityEngine.Camera>();
            Collider hit = Blocker(CameraPosition);
            for (int corner = 0; corner < 4 && hit == null; corner++)
                hit = Blocker(view.ViewportToWorldPoint(new Vector3(corner % 2, corner / 2, view.nearClipPlane)));
            if (hit == null)
                return;
            _clippedFrames++;
            _firstClip ??= $"{hit.name}: camera {CameraPosition}, player {_motor.transform.position}, " +
                           $"yaw {_orbit.HorizontalAxis.Value:F0}, pitch {_orbit.VerticalAxis.Value:F0}";
        }

        private Collider Blocker(Vector3 point)
        {
            Collider inside = Physics.OverlapSphere(point, 0.01f).FirstOrDefault(c => !c.CompareTag("Player"));
            if (inside != null)
                return inside;
            Vector3 toPoint = point - _pivot.position;
            return Physics.RaycastAll(_pivot.position, toPoint, toPoint.magnitude)
                .Select(h => h.collider).FirstOrDefault(c => !c.CompareTag("Player"));
        }

        /// <summary>Sprints around the walls, corners, gate, ramp and step while the camera spins through its range.</summary>
        private IEnumerator WalkTheWalls()
        {
            _reader.enabled = false;
            _motor.SetCamera(null); // world axes, so the route ignores the spinning camera
            _motor.SetSprint(true);
            _brain.GetComponent<UnityEngine.Camera>().aspect = 21f / 9f; // widest near plane we expect
            CinemachineCore.CameraUpdatedEvent.AddListener(CheckCamera);

            var route = new[]
            {
                new Vector2(0f, 14f), new Vector2(14f, 14f), new Vector2(14f, -14f), new Vector2(-14f, -14f),
                new Vector2(-14f, 14f), new Vector2(-8f, 5f), new Vector2(8f, 0f), new Vector2(8f, 9f), new Vector2(0f, 14f)
            };
            float spun = 0f;
            foreach (Vector2 target in route)
            {
                // Leaves each leg by time, not arrival: the walls stop the player short of the target.
                Vector3 from = _motor.transform.position;
                float seconds = Vector2.Distance(new Vector2(from.x, from.z), target) / 7f + 0.7f;
                for (float t = 0f; t < seconds; t += Time.deltaTime)
                {
                    Vector3 at = _motor.transform.position;
                    _motor.SetMoveInput(target - new Vector2(at.x, at.z));
                    spun += 200f * Time.deltaTime;
                    _orbit.HorizontalAxis.Value = _orbit.HorizontalAxis.ClampValue(Mathf.Repeat(spun, 360f) - 180f);
                    Vector2 range = _orbit.VerticalAxis.Range;
                    _orbit.VerticalAxis.Value = Mathf.Lerp(range.x, range.y, Mathf.PingPong(spun / 290f, 1f));
                    yield return null;
                }
            }
            CinemachineCore.CameraUpdatedEvent.RemoveListener(CheckCamera);
        }

        [UnityTest]
        public IEnumerator Walls_CameraNeverEntersOrLooksThroughOne([Values(20, 60, 240)] int fps)
        {
            yield return LoadScene();
            Time.captureDeltaTime = 1f / fps;
            yield return WalkTheWalls();
            Assert.That(_pulledInFrames, Is.GreaterThan(_frames / 10), "the route should make walls push the camera in");
            Assert.That(_clippedFrames, Is.Zero, $"{_clippedFrames} of {_frames} frames clipped, first at {_firstClip}");
        }

        /// <summary>Proves the check above can fail: without the deoccluder the same route must clip.</summary>
        [UnityTest]
        public IEnumerator Walls_SameRouteClipsWithoutDeoccluder()
        {
            yield return LoadScene();
            _orbit.GetComponent<CinemachineDeoccluder>().enabled = false;
            yield return WalkTheWalls();
            Assert.That(_clippedFrames, Is.GreaterThan(_frames / 10));
        }

        // ---- gate reveal -----------------------------------------------------------------------

        private bool SeesGate()
        {
            Vector3 view = _brain.GetComponent<UnityEngine.Camera>()
                .WorldToViewportPoint(GameObject.Find("Gate").transform.position + Vector3.up * 2f);
            return view.z > 0f && view.x is > 0.25f and < 0.75f && view.y is > 0.25f and < 0.75f;
        }

        [UnityTest]
        public IEnumerator Reveal_BlendsToGateAndBackWithInputHeld()
        {
            yield return LoadScene();
            Vector3 followPosition = CameraPosition;
            CinemachineCore.CameraUpdatedEvent.AddListener(CheckCamera);
            Assert.That(_reveal.Play(), Is.True);
            Assert.That(_reveal.Play(), Is.False, "a second reveal must not start during the first");
            Press(_keyboard.wKey);
            Vector3 player = _motor.transform.position;

            Vector3 last = CameraPosition;
            float biggestStep = 0f, furthest = 0f;
            bool sawGate = false;
            for (float t = 0f; _reveal.IsPlaying && t < 15f; t += Time.deltaTime)
            {
                yield return null;
                biggestStep = Mathf.Max(biggestStep, Vector3.Distance(last, CameraPosition));
                furthest = Mathf.Max(furthest, Vector3.Distance(followPosition, CameraPosition));
                last = CameraPosition;
                sawGate |= !_brain.IsBlending && furthest > 1f && SeesGate();
                if (_reveal.IsPlaying)
                    Assert.That(Vector3.Distance(player, _motor.transform.position), Is.LessThan(0.05f), "player must stay put");
            }

            Assert.That(_reveal.IsPlaying, Is.False, "the reveal should end by itself");
            Assert.That(sawGate, Is.True, "the held shot should frame the gate");
            Assert.That(biggestStep, Is.LessThan(0.6f), "the camera should blend, not cut");
            Assert.That(_clippedFrames, Is.Zero, $"blend clipped at {_firstClip}");
            Assert.That(Vector3.Distance(followPosition, CameraPosition), Is.LessThan(0.3f), "back on the follow camera");

            yield return new WaitForSeconds(0.5f);
            Assert.That(Vector3.Distance(player, _motor.transform.position), Is.GreaterThan(1f), "input should work again");
        }

        [UnityTest]
        public IEnumerator Reveal_WithReducedMotionMovesNothing()
        {
            yield return LoadScene();
            _reveal.ReducedMotion = true;
            Vector3 before = CameraPosition;
            Assert.That(_reveal.Play(), Is.False);
            yield return new WaitForSeconds(1f);
            Assert.That(Vector3.Distance(before, CameraPosition), Is.LessThan(0.01f));
            Assert.That(_reader.enabled, Is.True, "input should stay on");
        }

        [UnityTest]
        public IEnumerator Reveal_DisabledHalfwayGivesInputBack()
        {
            yield return LoadScene();
            _reveal.Play();
            yield return new WaitForSeconds(0.5f);
            Assert.That(_reader.enabled, Is.False, "input should be off during the reveal");
            _reveal.enabled = false;
            Assert.That(_reader.enabled, Is.True);
            yield return new WaitForSeconds(3f);
            Assert.That(Vector3.Distance(CameraPosition, _pivot.position), Is.EqualTo(_orbit.Radius).Within(0.05f));
        }
    }
}

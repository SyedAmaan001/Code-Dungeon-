using System.Collections;
using CodeDungeon.Player;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>
    /// Loads the real OvergrownGate scene and plays it through simulated devices, so these tests
    /// cover the scene wiring, the PlayerControls bindings and <see cref="PlayerInputReader"/>.
    /// </summary>
    public class OvergrownGateInputTests : InputTestFixture
    {
        private const string SceneName = "OvergrownGate";

        private Keyboard _keyboard;
        private Gamepad _gamepad;
        private ThirdPersonMotor _motor;
        private PlayerInputReader _reader;

        public override void Setup()
        {
            base.Setup();
            _keyboard = InputSystem.AddDevice<Keyboard>();
            InputSystem.AddDevice<Mouse>();
            _gamepad = InputSystem.AddDevice<Gamepad>();
        }

        [UnityTearDown]
        public IEnumerator UnloadScene()
        {
            // Leave an empty scene behind so the rigs built by other fixtures are not affected.
            Scene loaded = SceneManager.GetSceneByName(SceneName);
            if (!loaded.isLoaded)
                yield break;
            SceneManager.SetActiveScene(SceneManager.CreateScene("AfterOvergrownGate" + Time.frameCount));
            yield return SceneManager.UnloadSceneAsync(loaded);
        }

        private IEnumerator LoadScene()
        {
            yield return SceneManager.LoadSceneAsync(SceneName, LoadSceneMode.Single);
            _reader = Object.FindFirstObjectByType<PlayerInputReader>();
            Assert.That(_reader, Is.Not.Null, "the scene needs a player with a PlayerInputReader");
            _motor = _reader.GetComponent<ThirdPersonMotor>();
            yield return new WaitForSeconds(0.5f); // settle on the ground
        }

        private Vector3 Position => _motor.transform.position;

        [UnityTest]
        public IEnumerator Player_SpawnsGroundedAndIdle()
        {
            yield return LoadScene();
            Vector3 start = Position;
            yield return new WaitForSeconds(0.3f);
            Assert.That(_motor.IsGrounded, Is.True, "player should stand on the grey-box ground");
            Assert.That(Vector3.Distance(start, Position), Is.LessThan(0.03f), "player should not drift without input");
        }

        [UnityTest]
        public IEnumerator Keyboard_WMovesForwardAndReleaseStops()
        {
            yield return LoadScene();
            float startZ = Position.z;
            Press(_keyboard.wKey);
            yield return new WaitForSeconds(0.5f);
            Assert.That(Position.z - startZ, Is.GreaterThan(1f), "W should move the player along +Z");

            Release(_keyboard.wKey);
            yield return new WaitForSeconds(0.1f);
            Assert.That(_motor.HorizontalSpeed, Is.LessThan(0.05f), "releasing W should stop the player");
        }

        [UnityTest]
        public IEnumerator Keyboard_ShiftSprints()
        {
            yield return LoadScene();
            Press(_keyboard.wKey);
            yield return new WaitForSeconds(0.3f);
            float walk = _motor.HorizontalSpeed;
            Press(_keyboard.leftShiftKey);
            yield return new WaitForSeconds(0.3f);
            Assert.That(_motor.HorizontalSpeed, Is.GreaterThan(walk * 1.3f), "Shift should sprint");
        }

        [UnityTest]
        public IEnumerator Gamepad_LeftStickMoves()
        {
            yield return LoadScene();
            float startX = Position.x;
            Set(_gamepad.leftStick, Vector2.right);
            yield return new WaitForSeconds(0.5f);
            Assert.That(Position.x - startX, Is.GreaterThan(1f), "left stick should move the player along +X");
        }

        [UnityTest]
        public IEnumerator Interact_RaisesOncePerPress()
        {
            yield return LoadScene();
            int count = 0;
            _reader.Interacted += () => count++;
            Press(_keyboard.eKey);
            yield return null;
            Release(_keyboard.eKey);
            yield return null;
            Assert.That(count, Is.EqualTo(1));
        }

        [UnityTest]
        public IEnumerator DisablingReader_StopsPlayerWhileKeyIsHeld()
        {
            yield return LoadScene();
            Press(_keyboard.wKey);
            yield return new WaitForSeconds(0.3f);
            Assert.That(_motor.HorizontalSpeed, Is.GreaterThan(1f), "player should be moving first");

            _reader.enabled = false;
            yield return new WaitForSeconds(0.1f);
            Assert.That(_motor.HorizontalSpeed, Is.LessThan(0.05f), "disabling input should stop the player");
        }

        [UnityTest]
        public IEnumerator Bounds_PlayerCannotLeaveGroundOnAnySide()
        {
            yield return LoadScene();
            Bounds ground = GameObject.Find("Ground").GetComponent<Collider>().bounds;
            _reader.enabled = false; // drive the motor directly
            var controller = _motor.GetComponent<CharacterController>();

            foreach (Vector2 side in new[] { Vector2.up, Vector2.down, Vector2.left, Vector2.right })
            {
                // Start 3 m inside the edge, then sprint at it for longer than it takes to cross.
                controller.enabled = false;
                _motor.transform.position = new Vector3(
                    ground.center.x + side.x * (ground.extents.x - 3f),
                    ground.max.y + 0.1f,
                    ground.center.z + side.y * (ground.extents.z - 3f));
                controller.enabled = true;

                Vector3 start = Position;
                _motor.SetMoveInput(side);
                _motor.SetSprint(true);
                yield return new WaitForSeconds(1f);

                Assert.That(Vector3.Distance(start, Position), Is.GreaterThan(1f), $"player should reach the {side} edge");
                Assert.That(Position.x, Is.InRange(ground.min.x, ground.max.x), $"left the ground on side {side}");
                Assert.That(Position.z, Is.InRange(ground.min.z, ground.max.z), $"left the ground on side {side}");
                Assert.That(Position.y, Is.GreaterThan(ground.max.y - 0.1f), $"fell off side {side}");
            }
        }
    }
}

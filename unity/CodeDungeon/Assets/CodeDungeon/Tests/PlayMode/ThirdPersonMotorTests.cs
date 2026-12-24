using System.Collections;
using System.Collections.Generic;
using CodeDungeon.Player;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace CodeDungeon.Tests.PlayMode
{
    /// <summary>
    /// PlayMode tests for <see cref="ThirdPersonMotor"/>. Each test builds a small grey-box rig in
    /// code and drives the motor through its public API (no real keyboard), letting the motor's own
    /// <c>Update</c> run across real frames so the <see cref="CharacterController"/> grounds, steps
    /// and collides exactly as it does in the game. Geometry heights are probed with raycasts so the
    /// asserts don't depend on exact transform maths.
    /// </summary>
    public class ThirdPersonMotorTests
    {
        private const float WalkSpeed = 4f; // must match ThirdPersonMotor's serialized default
        private readonly List<GameObject> _spawned = new();

        [TearDown]
        public void TearDown()
        {
            foreach (var go in _spawned)
                if (go != null)
                    Object.DestroyImmediate(go);
            _spawned.Clear();
        }

        // ---- rig helpers -------------------------------------------------------------------

        private GameObject Box(string name, Vector3 center, Vector3 size, Vector3 euler = default)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            go.transform.position = center;
            go.transform.eulerAngles = euler;
            go.transform.localScale = size;
            _spawned.Add(go);
            return go;
        }

        private GameObject FlatGround(float half = 60f)
            => Box("Ground", new Vector3(0f, -0.5f, 0f), new Vector3(half * 2f, 1f, half * 2f));

        private ThirdPersonMotor NewPlayer(Vector3 pos)
        {
            var go = new GameObject("Player");
            _spawned.Add(go);
            var cc = go.AddComponent<CharacterController>();
            cc.radius = 0.3f;
            cc.height = 1.8f;
            cc.center = new Vector3(0f, 0.9f, 0f);
            go.transform.position = pos;
            return go.AddComponent<ThirdPersonMotor>(); // enabled: its Update drives locomotion
        }

        private static float SurfaceY(float x, float z)
            => Physics.Raycast(new Vector3(x, 60f, z), Vector3.down, out var hit, 200f) ? hit.point.y : float.NaN;

        private static IEnumerator Drive(ThirdPersonMotor motor, Vector2 move, bool sprint, float seconds)
        {
            motor.SetSprint(sprint);
            for (float t = 0f; t < seconds; t += Time.deltaTime)
            {
                motor.SetMoveInput(move);
                yield return null;
            }
        }

        private static IEnumerator Settle(ThirdPersonMotor motor, float seconds = 0.5f)
        {
            motor.SetSprint(false);
            for (float t = 0f; t < seconds; t += Time.deltaTime)
            {
                motor.SetMoveInput(Vector2.zero);
                yield return null;
            }
        }

        private static float PlanarDistance(Vector3 a, Vector3 b)
            => Vector2.Distance(new Vector2(a.x, a.z), new Vector2(b.x, b.z));

        // ---- tests -------------------------------------------------------------------------

        [UnityTest]
        public IEnumerator Walk_MovesForwardRoughlyExpectedDistance()
        {
            FlatGround();
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);

            Vector3 start = motor.transform.position;
            float t0 = Time.time;
            yield return Drive(motor, Vector2.up, sprint: false, 1f);
            float elapsed = Time.time - t0;

            float travelled = PlanarDistance(start, motor.transform.position);
            float expected = WalkSpeed * elapsed;
            Assert.That(travelled, Is.EqualTo(expected).Within(0.2f * expected),
                $"walked {travelled:F2} m in {elapsed:F2} s, expected ~{expected:F2} m");
            Assert.That(motor.transform.position.z, Is.GreaterThan(start.z + 1f), "should move along +Z");
            Assert.That(Mathf.Abs(motor.transform.position.y - start.y), Is.LessThan(0.2f),
                "should stay on the ground, not fall");
        }

        [UnityTest]
        public IEnumerator Sprint_IsFasterThanWalk()
        {
            FlatGround();
            var walker = NewPlayer(new Vector3(-5f, 0.3f, 0f));
            var sprinter = NewPlayer(new Vector3(5f, 0.3f, 0f));
            yield return Settle(walker);

            Vector3 wStart = walker.transform.position, sStart = sprinter.transform.position;
            // Drive both for the same wall-clock span.
            walker.SetSprint(false); sprinter.SetSprint(true);
            for (float t = 0f; t < 1f; t += Time.deltaTime)
            {
                walker.SetMoveInput(Vector2.up); sprinter.SetMoveInput(Vector2.up); sprinter.SetSprint(true);
                yield return null;
            }

            float walked = PlanarDistance(wStart, walker.transform.position);
            float sprinted = PlanarDistance(sStart, sprinter.transform.position);
            Assert.That(sprinted, Is.GreaterThan(walked * 1.3f),
                $"sprint {sprinted:F2} m should clearly exceed walk {walked:F2} m");
        }

        [UnityTest]
        public IEnumerator Stop_ComesToRestWhenInputReleased()
        {
            FlatGround();
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);

            yield return Drive(motor, Vector2.up, sprint: false, 0.6f);
            yield return Settle(motor, 0.2f);
            Vector3 afterRelease = motor.transform.position;
            yield return Settle(motor, 0.4f);

            float drift = PlanarDistance(afterRelease, motor.transform.position);
            Assert.That(drift, Is.LessThan(0.03f), $"should be at rest; drifted {drift:F3} m");
        }

        /// <summary>
        /// Builds a ramp (size 10 x 0.5 x 10) whose lower top edge sits exactly at (x, y=0, z=2) and
        /// rises toward +Z at <paramref name="angleDeg"/>, its bulk buried under the flat ground so
        /// the player walks off the flat onto the slope. Centre is derived from the rotation so the
        /// base is pinned regardless of ramp length.
        /// </summary>
        private void RampRisingNorth(string name, float angleDeg)
        {
            const float sz = 10f, halfThick = 0.25f, baseZ = 2f;
            var rot = Quaternion.Euler(-angleDeg, 0f, 0f);
            // Lower top edge is local (0, halfThick, -sz/2); solve centre so it lands at (0,0,baseZ).
            Vector3 edgeOffset = rot * new Vector3(0f, halfThick, -sz / 2f);
            Vector3 center = new Vector3(0f, -edgeOffset.y, baseZ - edgeOffset.z);
            Box(name, center, new Vector3(10f, 0.5f, sz), new Vector3(-angleDeg, 0f, 0f));
        }

        [UnityTest]
        public IEnumerator Slope_ClimbsRampWithinLimit()
        {
            FlatGround();
            RampRisingNorth("Ramp40", 40f); // < 45 default slope limit
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);
            float startY = motor.transform.position.y;

            yield return Drive(motor, Vector2.up, sprint: false, 1.8f); // walk off the flat and up the ramp
            float climbed = motor.transform.position.y - startY;
            Assert.That(motor.transform.position.z, Is.GreaterThan(2.5f), "should reach the ramp");
            Assert.That(climbed, Is.GreaterThan(0.5f), $"should climb the 40 deg ramp; gained {climbed:F2} m");
        }

        [UnityTest]
        public IEnumerator Slope_BlockedOnRampSteeperThanLimit()
        {
            FlatGround();
            RampRisingNorth("Ramp60", 60f); // > 45 default slope limit
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);
            float startY = motor.transform.position.y;

            yield return Drive(motor, Vector2.up, sprint: false, 1.8f); // push into the steep face
            float climbed = motor.transform.position.y - startY;
            Assert.That(climbed, Is.LessThan(0.3f), $"must not climb the 60 deg ramp; gained {climbed:F2} m");
        }

        [UnityTest]
        public IEnumerator Step_ClimbsLowStep()
        {
            FlatGround();
            // A 0.2 m ledge (< 0.3 step offset) starting at z = 2.
            Box("Step", new Vector3(0f, 0.1f, 7f), new Vector3(10f, 0.2f, 10f));
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);

            yield return Drive(motor, Vector2.up, sprint: false, 2f);
            Assert.That(motor.transform.position.y, Is.GreaterThan(0.15f),
                $"should stand on the 0.2 m ledge; y = {motor.transform.position.y:F2}");
            Assert.That(motor.transform.position.z, Is.GreaterThan(2.5f), "should have climbed onto the ledge");
        }

        [UnityTest]
        public IEnumerator Bounds_CannotLeavePlayArea()
        {
            FlatGround();
            Box("Wall", new Vector3(0f, 2f, 3f), new Vector3(20f, 4f, 0.5f)); // wall across +Z at z = 3
            var motor = NewPlayer(new Vector3(0f, 0.3f, 0f));
            yield return Settle(motor);

            yield return Drive(motor, Vector2.up, sprint: false, 2.5f); // push hard into the wall

            Assert.That(motor.transform.position.z, Is.LessThan(2.9f),
                $"wall must block the player; z = {motor.transform.position.z:F2}");
            Assert.That(motor.transform.position.z, Is.GreaterThan(1f), "player should have reached the wall");
            Assert.That(motor.transform.position.y, Is.GreaterThan(-0.5f), "player should stay grounded, not fall");
        }
    }
}

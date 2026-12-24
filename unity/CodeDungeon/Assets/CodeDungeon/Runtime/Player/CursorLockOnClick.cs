using UnityEngine;
using UnityEngine.InputSystem;

namespace CodeDungeon.Player
{
    /// <summary>
    /// Captures the mouse when the player clicks the game, so looking around doesn't stop at the
    /// screen edge. Browsers only allow capture after a click, and Esc releases it.
    /// </summary>
    public class CursorLockOnClick : MonoBehaviour
    {
        private void Update()
        {
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame)
                Cursor.lockState = CursorLockMode.Locked;
        }

        private void OnDisable() => Cursor.lockState = CursorLockMode.None;
    }
}

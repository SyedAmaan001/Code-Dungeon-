using UnityEngine;
using UnityEngine.InputSystem;

namespace CodeDungeon.Player
{
    /// <summary>
    /// Captures the mouse when the player clicks the game, so looking around doesn't stop at the
    /// screen edge. Browsers only allow capture after a click or key, and Esc releases it. Switching
    /// this off (a panel is open) frees the mouse; switching it on again takes it back.
    /// </summary>
    public class CursorLockOnClick : MonoBehaviour
    {
        private bool _hadMouse;

        private void OnEnable()
        {
            if (_hadMouse)
                Cursor.lockState = CursorLockMode.Locked; // in a browser this waits for the next key or click
        }

        private void Update()
        {
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame)
                Cursor.lockState = CursorLockMode.Locked;
        }

        private void OnDisable()
        {
            _hadMouse = Cursor.lockState == CursorLockMode.Locked;
            Cursor.lockState = CursorLockMode.None;
        }
    }
}

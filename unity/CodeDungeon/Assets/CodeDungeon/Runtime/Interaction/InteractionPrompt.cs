using CodeDungeon.Player;
using UnityEngine;
using UnityEngine.UI;

namespace CodeDungeon.Interaction
{
    /// <summary>Shows "E: Examine" for the object in range, and its message while open.</summary>
    public class InteractionPrompt : MonoBehaviour
    {
        [SerializeField] private PlayerInteractor interactor;
        [SerializeField] private PlayerInputReader input;
        [SerializeField] private GameObject promptPanel;
        [SerializeField] private Text promptText;
        [SerializeField] private GameObject messagePanel;
        [SerializeField] private Text messageText;

        // After PlayerInteractor's Update, so the prompt is never a frame behind.
        private void LateUpdate()
        {
            Interactable current = interactor.Current;
            bool messageOpen = current != null && interactor.MessageOpen;
            promptPanel.SetActive(current != null);
            messagePanel.SetActive(messageOpen);
            if (current != null)
                promptText.text = $"{input.InteractLabel}: {(messageOpen ? "Close" : current.Prompt)}";
            if (messageOpen)
                messageText.text = current.Message;
        }
    }
}

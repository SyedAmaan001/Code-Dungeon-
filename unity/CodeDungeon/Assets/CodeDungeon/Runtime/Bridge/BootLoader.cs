using UnityEngine;
using UnityEngine.SceneManagement;

namespace CodeDungeon.Bridge
{
    /// <summary>Loads the world from the Boot scene, which is the first scene in a build.</summary>
    public class BootLoader : MonoBehaviour
    {
        [SerializeField] private string firstScene = "OvergrownGate";

        private void Start() => SceneManager.LoadSceneAsync(firstScene, LoadSceneMode.Single);
    }
}

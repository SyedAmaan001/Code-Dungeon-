using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>Keeps a flat glow turned towards the camera.</summary>
    public class FaceCamera : MonoBehaviour
    {
        private void LateUpdate()
        {
            UnityEngine.Camera view = UnityEngine.Camera.main;
            if (view != null)
                transform.rotation = view.transform.rotation;
        }
    }
}

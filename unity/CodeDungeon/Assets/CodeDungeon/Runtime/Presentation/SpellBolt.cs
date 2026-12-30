using System.Collections;
using UnityEngine;

namespace CodeDungeon.Presentation
{
    /// <summary>The glowing bolt a right answer sends, and the burst where it lands.</summary>
    public class SpellBolt : MonoBehaviour
    {
        [SerializeField] private GameObject bolt;
        [SerializeField] private ParticleSystem burst;
        [SerializeField, Min(0.05f)] private float seconds = 0.35f;

        private void Awake() => bolt.SetActive(false);

        public IEnumerator Fly(Vector3 from, Vector3 to)
        {
            bolt.SetActive(true);
            for (float t = 0f; t < seconds; t += Time.deltaTime)
            {
                float way = t / seconds;
                bolt.transform.position = Vector3.Lerp(from, to, way) + Vector3.up * Mathf.Sin(way * Mathf.PI) * 0.35f;
                yield return null;
            }
            bolt.SetActive(false);
            burst.transform.position = to;
            burst.Play();
        }

        private void OnDisable() => bolt.SetActive(false);
    }
}

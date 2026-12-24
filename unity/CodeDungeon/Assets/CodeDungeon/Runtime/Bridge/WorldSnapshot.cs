using System;

namespace CodeDungeon.Bridge
{
    /// <summary>
    /// What the page tells the world about the player's progress. Field names match the JSON the
    /// shell sends (src/world/snapshot.ts). A missing level or checkpoint arrives as "".
    /// </summary>
    [Serializable]
    public class WorldSnapshot
    {
        public int bridgeVersion = -1;
        public string resumeLevelId;
        public string lastCheckpoint;
        public LevelSnapshot[] levels;

        /// <summary>The level to play next, or the last level once everything is completed. Null when empty.</summary>
        public LevelSnapshot CurrentLevel()
        {
            LevelSnapshot resume = Find(resumeLevelId);
            return resume ?? (levels.Length > 0 ? levels[^1] : null);
        }

        public LevelSnapshot Find(string levelId) => Array.Find(levels, level => level.id == levelId);
    }

    [Serializable]
    public class LevelSnapshot
    {
        public string id;
        public int number;
        public string zoneKey;
        public string status;
        public bool mastered;
    }
}

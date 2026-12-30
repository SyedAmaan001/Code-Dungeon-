using System;

namespace CodeDungeon.Bridge
{
    /// <summary>
    /// The level to play: its monsters in order, and which are already beaten. Each stands for one
    /// question, known here only by its id. The question itself never leaves the page.
    /// </summary>
    [Serializable]
    public class LevelSetup
    {
        public string levelId;
        public MonsterSetup[] monsters;
    }

    [Serializable]
    public class MonsterSetup
    {
        public string challengeId;
        public bool beaten;
    }
}

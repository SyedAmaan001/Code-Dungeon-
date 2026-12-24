namespace CodeDungeon.Presentation
{
    /// <summary>How the gate looks. The server decides the level's status; this only mirrors it.</summary>
    public enum GateState
    {
        /// <summary>The level is locked. Shut, and using it only shows a message.</summary>
        Sealed,
        /// <summary>The level can be entered. Shut until the player uses it.</summary>
        Open,
        /// <summary>The level is completed, or the player has just opened the gate. Doors stand open.</summary>
        Opened
    }

    public static class GateStates
    {
        /// <summary>Maps a level status from the world snapshot. Anything unknown stays sealed.</summary>
        public static GateState FromLevelStatus(string status) => status switch
        {
            "available" or "in_progress" => GateState.Open,
            "completed" => GateState.Opened,
            _ => GateState.Sealed
        };
    }
}

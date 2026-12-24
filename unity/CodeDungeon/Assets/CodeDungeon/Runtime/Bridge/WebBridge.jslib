mergeInto(LibraryManager.library, {
  // The web page listens for this event (docs/UNITY_WORLD_ARCHITECTURE.md §4).
  CodeDungeonSendToShell: function (message) {
    window.dispatchEvent(new CustomEvent("codedungeon:world", { detail: UTF8ToString(message) }));
  },
});

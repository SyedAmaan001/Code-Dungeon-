# First playable room: design

- **Status:** approved by the owner on 27 December 2026.
- **Scope:** Level 1 of Python Fundamentals, played from sign-in to victory inside the 3D world.

## 1. Why

The owner's vision is a character who walks through a dungeon, meets monsters and beats them by solving questions. What exists is a set of lesson pages with questions beside them, plus an optional grey test room. The owner played it and rejected both the experience and the look.

This room has to prove the idea and set the visual standard. The other 24 levels are built only after the owner has played it and is happy with it.

**It has failed if** it still feels like a form with a 3D picture behind it, even if every test passes.

## 2. What the player does

1. **Arrive.** The home, sign-in and "Create your adventurer" screens show the graveyard at dusk behind a small framed panel. After sign-in the player is standing in the graveyard. There is no dashboard first.
2. **Walk.** The hero follows a lantern-lit path through mist. The camera follows behind. The screen shows only the hero's name, XP, the current goal and a menu button.
3. **Read rune stones.** Two glowing stones stand on the path. Touching one opens a short piece of the lesson over the scene. The first covers what a program is, `print()` and quotation marks. The second covers code versus output, line order and common mix-ups. A read stone stays lit.
4. **Meet a monster.** Near a grave the ground breaks and a skeleton climbs out. The camera swings to a side view, with the hero and monster on the left and the spell panel on the right.
5. **Fight.** The panel shows one question. The player answers and presses **Cast**.
   - **Right:** the hero casts, the bolt hits and the skeleton collapses into bones. The explanation and XP appear.
   - **Wrong:** the skeleton strikes, the hero staggers, and the panel shows the existing feedback for that mistake. The player tries again.
   - **Hint** and **Read the runes again** are always available. **Step back** leaves the fight; the monster waits.
6. **Win.** After the third monster, the gate at the end of the path opens. A victory screen shows the XP earned, "Where you will use this", and the way to Level 2.

```
+------------------------------------------------------------+
| Hero name   40 XP            Goal: open the gate     Menu   |
|                                                            |
|        mist, graves, lanterns       +--------------------+ |
|                                     | RISEN SKELETON     | |
|     HERO   ---- bolt --->  MONSTER  | What does this     | |
|                                     | program print?     | |
|                                     |  print("Torch lit")| |
|                                     |  [ your answer   ] | |
|                                     |  Hint       [Cast] | |
|                                     +--------------------+ |
+------------------------------------------------------------+
```

### Level 1 cast

| Order | Question | Monster |
|---|---|---|
| 1 | c1, predict the output | Skeleton Minion |
| 2 | c2, put the lines in order | Skeleton Rogue |
| 3 | c3, choose the right line | Skeleton Warrior, guarding the gate |

The hero is the **Mage** with the staff, because an answer is a spell. This is a builder's call; changing it is cheap. Choosing between heroes comes later.

## 3. Rules that do not change

- The server judges every answer and awards all XP. The 3D world only plays the result it is told.
- Level 1 is an ordinary level, so it can't be lost. The hero has no health bar here, because a bar that means nothing would be fake. The existing three lives appear only in major and boss fights.
- Monsters already beaten stay beaten after a refresh. The hero restarts by the next monster.
- A finished level can be replayed for practice under today's rules.
- Questions and lessons are ordinary web text over the 3D picture, so they stay sharp, readable and usable with a screen reader.
- The page version of every level stays for phones, screen readers and computers that can't run the world.

## 4. Look

- **Reference:** the graveyard at the top of the owner's five-scene strip. Teal-green mist, near-black trees and stones, orange light from lanterns and grass.
- **Turning the cartoon kit moody:** our own muted colours over the kit textures, dusk light, layered fog, warm lantern pools, drifting leaves and embers, glowing monster eyes, and light bloom and vignette.
- **Panels:** dark stone with a thin worn-gold edge, a decorative title face, plain readable text, and code in a clear fixed-width face. One frame style everywhere.
- **Backgrounds for the other screens** are rendered from our own 3D scene, so everything matches and no outside artwork is needed.
- **Reduced motion:** cuts replace camera swings; no shake.

### Art

| Pack (KayKit, by Kay Lousberg) | Used for | Licence | State |
|---|---|---|---|
| Adventurers 1.0 | Hero, staff | CC0, file read | Checked, commit `672074b` |
| Skeletons 1.0 | Three monsters, weapons | CC0, file read | Checked, commit `15b62b9` |
| Dungeon Remastered 1.0 | Gate walls, torches, rubble, later zones | CC0, file read | Checked, commit `b0ca9bd` |
| Halloween Bits 1.0 | Graves, crypt, fences, dead trees, lanterns, paths | CC0 per its README | **Not downloaded; needs the owner's yes** |

The first three packs contain no graves or trees, so the graveyard needs the fourth. The characters include the needed animations: walk, run, cast, get hit, climb from the ground, attack, collapse. Only the pieces used are added to the repository, and each is recorded in `docs/ASSETS.md`.

## 5. Approaches

**The look** (picked by the owner, 27 December 2026): free-roaming stylised 3D from free kits. The others were side-view 3D over painted scenes, which is closer to the references but has no roaming, and custom models, which are slower and may cost money.

**How a fight is shown** (builder's call):

| Way | Trade-off |
|---|---|
| **Web panel over the live 3D scene (chosen)** | Reuses the tested answer forms and stays accessible. Needs a richer link between the page and Unity |
| Panel drawn inside Unity | Feels seamless, but rebuilds every answer form, blurs code text and loses screen readers |
| Leave the world for a question page | Already built, and exactly what the owner rejected |

## 6. How it fits together

- **`/play` opens the world** when the device can run it. Otherwise it opens the page version.
- **Unity** shows the scene, movement, cameras and fight animations.
- **The page** shows the panels, sends answers to the existing server actions, then tells Unity what to play.

The page and Unity exchange these messages (bridge version 1; unknown messages and fields are still refused):

| Direction | Message | Carries |
|---|---|---|
| Page to Unity | `StartLevel` | Level id; for each monster its challenge id and whether it is beaten |
| Page to Unity | `PlayOutcome` | Challenge id; `hit` or `miss` |
| Page to Unity | `PanelClosed` | Nothing; gives control back to the player |
| Unity to page | `RuneTouched` | Rune number |
| Unity to page | `MonsterEngaged` | Challenge id |
| Unity to page | `GateReached` | Level id |

Unity never receives questions, answers, hints, explanations, XP or identity.

- **Order of a cast:** the page sends the answer, waits for the server, then sends `PlayOutcome`. If the connection fails, nothing is animated and **Retry** appears.
- **Level layout** (which rune shows which lesson part, which monster stands for which question) is presentation data, separate from the lesson files. A test fails if any lesson part or question is left out.

## 7. Limits

- Download of 30 MB or less, compressed. It is 14.5 MB today without art.
- At least 60 frames a second at 1280 × 720 on this laptop's built-in graphics.
- $0. No new paid service.
- Desktop browser with keyboard and mouse. Phones get the page version.

## 8. Not in this room

- Levels 2 to 25, the other four areas, and boss fights. Level 2 opens in the page version for now.
- Full redesign of the map, quests, collection, leaderboard and profile pages. They get the new frame and background only.
- Sound and music. Worth adding straight after the owner approves the feel; it needs its own free sound pack.
- Choosing or dressing a hero, loot in the world, multiplayer.

## 9. Done when

- The owner plays Level 1 from sign-in to victory on the staging site and says it matches the vision.
- Automated tests cover both sides of the new messages, a wrong and a right answer, a refresh halfway through, and a dropped connection.
- The page version of Level 1 still passes its tests.
- Download size and frame rate are measured and written down.

## 10. Open points for the plan

- **Publishing the 3D build.** It isn't kept in git, so Vercel doesn't receive it today. The plan must pick a free way to upload it and prove it with the current build first.
- **Playing on this laptop.** It has no PostgreSQL, so a signed-in local test needs another route. Until then the full game is checked on staging, and the 3D part on its own test page.
- **Model format.** The kit's FBX characters are about 20 MB each; the GLB versions are 3.5 to 4.7 MB. GLB is preferred if Unity's importer handles the animations.
- **Decision record.** On approval, add a DEC entry that makes the 3D world the main way to play. DEC-023 has it as an option beside the 2D map.

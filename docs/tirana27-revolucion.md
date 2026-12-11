# Tirana 27 · Revolucion

Open **Games → Tirana 27 → Play Revolucion**, or navigate to `/games/tiranastreets?mode=revolucion`. The five-mission campaign is local single-player and always stars Turi. It uses Tirana 27’s Turi model, selected outfit and idle, walk and run animations. The officers and patrol cars use the existing FNSH and patrol hatchback assets. The marchers, reporter, flags, street prints and sound are specific to Revolucion.

The mode loads the same city renderer, landmarks, roads and world data as Street Career. Each chapter starts at a different point on that map. The playable area follows a short section of the route, with transitions between locations. The city and character rigs stay loaded when you retry or change chapters. Traffic and Career missions stay inactive.

## Play

Move with the left stick, WASD or the arrow keys. Hold Sprint or Shift for a burst of speed. The compass points to the current objective. Hold the indicated action button, E or Space in the marked circle. Pause with the pause button, P or Escape. Leaving the tab pauses the mission.

### Street art

Tap a street art icon or press the corresponding number. Each effect is available from the first mission and can be used again once the animation finishes. The gold bar shows the remaining time. These effects play alongside movement and objectives without changing the mission score or dealing damage.

| Key | Animation |
| --- | --- |
| 1 | An egg leaves a white and gold splash. |
| 2 | A tomato leaves red pulp and seeds. |
| 3 | A cobblestone print unfolds into blue pavement art. |
| 4 | A Molotov print leaves a stylized orange flame emblem. |
| 5 | Five overhead firework bursts play in sequence as Turi and the crowd cheer. |

### Missions

| Place | Objective |
| --- | --- |
| Sheshi Skënderbej | Rally three groups of marchers. |
| Bulevardi Dëshmorët e Kombit | Stay with Era while she records testimony. A blue marker indicates that she needs to regroup. |
| Ura e Lanës | Reunite two missing marchers with volunteers. |
| Piramida e Tiranës | Keep the live broadcast running as the signal fades during interruptions. |
| Kryeministria | Deliver the petition, then alternate holding and releasing Chant to complete the crowd’s reply. |

Red zones precede arcade hazards. Running out of time or resolve ends the attempt. The six street prints are collectibles that grant time, resolve or a sprint boost. Each successful mission banks collected prints and unlocks the next chapter. Replaying an earlier chapter preserves the furthest unlock. The save lives in `tirana27.revolucion.v1`, separate from Career and Battle Royale. Browsers that block local storage retain progress until the mode is closed.

## Historical inspiration

The campaign is fiction set in 2027. Its election count, reporter, characters and resignation ending are invented. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL.

- [Euronews and AP, 10 June 2019](https://www.euronews.com/2019/06/10/albanian-elections-canceled-in-midst-of-anti-government-protests) reported crowds in Tirana demanding the prime minister’s resignation.
- [DW, 9 July 2019](https://www.dw.com/en/protesters-in-albania-again-demand-prime-minister-rama-quit/a-49518402) described the chants and calls for fresh elections that inspired the signs and the closing call and response.
- [51N4E’s Skanderbeg Square project](https://www.51n4e.com/projects/skanderbeg-square) describes the public plaza where the march begins.

## Checks

From the repository root, run `node --test test/tirana27-revolucion*.test.mjs` for campaign rules, animation timing, landmark placement and walkability on the shared map and `npm run test:navigation --prefix webapp -- TiranaStreetsLobbyNovember retiredGames` for lobby and catalog navigation.

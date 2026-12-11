# Tirana 27 · Revolucion

Open **Games → Tirana 27 → Play Revolucion**, or navigate to `/games/tiranastreets?mode=revolucion`. The five-mission campaign is local single-player and always stars Turi. It runs in its own lazy-loaded Three.js scene with original low-poly characters, city sets and synthesized sound.

## Play

Move with the left stick, WASD or the arrow keys. Hold Sprint or Shift for a burst of speed. The compass points to the current objective. Hold the indicated action button, E or Space in the marked circle. Pause with the pause button, P or Escape. Leaving the tab pauses the mission.

| Place | Objective |
| --- | --- |
| Sheshi Skënderbej | Rally three groups of marchers. |
| Bulevardi Dëshmorët e Kombit | Stay with Era while she records testimony. A blue marker indicates that she needs to regroup. |
| Ura e Lanës | Reunite two missing marchers with volunteers. |
| Piramida e Tiranës | Keep the live broadcast running as the signal fades during interruptions. |
| Kryeministria | Deliver the petition, then alternate holding and releasing Chant to complete the crowd’s reply. |

Red zones precede arcade hazards. Running out of time or resolve ends the attempt. The six street prints are collectibles that grant time, resolve or a sprint boost. Each successful mission banks collected prints and unlocks the next chapter. Replaying an earlier chapter preserves the furthest unlock. The save lives in `tirana27.revolucion.v1`, separate from Career and Battle Royale. Browsers that block local storage retain progress until the mode is closed.

## Historical inspiration

The campaign is fiction set in 2027. Its election count, reporter, characters and resignation ending are invented. The street sets compress distances and rearrange landmarks for play.

- [Euronews and AP, 10 June 2019](https://www.euronews.com/2019/06/10/albanian-elections-canceled-in-midst-of-anti-government-protests) reported crowds in Tirana demanding the prime minister’s resignation.
- [DW, 9 July 2019](https://www.dw.com/en/protesters-in-albania-again-demand-prime-minister-rama-quit/a-49518402) described the chants and calls for fresh elections that inspired the signs and the closing call and response.
- [51N4E’s Skanderbeg Square project](https://www.51n4e.com/projects/skanderbeg-square) informed the stone paving and open space of the first scene.

## Checks

From the repository root, run `node test/tirana27-revolucion.test.mjs` for the campaign simulation and `npm run test:navigation --prefix webapp -- TiranaStreetsLobbyNovember retiredGames` for lobby and catalog navigation.

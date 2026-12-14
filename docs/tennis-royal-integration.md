# Tennis Royal integration

Entry: `/games/tennisroyal/lobby`; playable route: `/games/tennisroyal`.

The Games catalog and shared lobby header use the included Tennis Royal thumbnail. The portrait lobby offers free AI exhibition, account-saved career, and online same-stake matchmaking. It reuses `RoomSelector` with TPG only and `runSimpleOnlineFlow`: register the TPC account, request a seat, confirm readiness, and navigate both clients from the authoritative `gameStart` payload. No separate website, iframe, anonymous cookie profile, or room-code API is required.

## Match contract

- Game type `tennisroyal`, exactly two TPC account seats, positive integer TPG stake.
- Match partitions: stake, court (`hard`, `clay`, `grass`) and length (`quick`, `set`, `full`).
- `tennisJoin` validates membership and assigns the camera seat. Reconnecting restores that original seat, and replaces the older socket.
- `tennisInput` accepts controls only. The shared tennis engine advances on the server; clients cannot submit scores, winners, or career upgrades to online matches.
- The game waits for both courts to load. A connection becomes stale at 12 seconds; after a 60-second grace, a sole connected player wins. Both absent players receive refunds. Explicit departure is retirement.
- `TennisMatch` reserves both stakes in one MongoDB transaction before game start. Settlement credits the two-player pot to the winner, or refunds each stake on cancellation. Terminal match status and unique transaction IDs prevent repeated payouts. MongoDB must support transactions, as required by the existing Chess stake flow.
- Pending settlements retry. Contracts expire after two hours; an expiry sweep refunds leftover contracts, including after a server restart. Match simulation follows the existing process-local Socket.IO architecture and is not durable across server restarts; deploy with the same single match-owner/sticky-session constraints as the other in-memory games.
- `TennisCareer` stores account-bound progression with revision checks and active-match result IDs. Career skill points are separate from wallet TPG and never produce wallet payouts. Solo wins remain casual client-reported results.

## Assets and source

The local player uses the authored Turi model from Tirana Streets with its original face, clothing and textures. Both online seats bind to that model. The other player uses an existing rigged **Quaternius Universal Base Characters** athlete from `webapp/public/assets/table-tennis/athlete-{male,female}.glb`. The CC0 license and provenance remain in that directory's `Quaternius-LICENSE.txt` and `CREDITS.md`. See [Quaternius](https://quaternius.com/packs/universalbasecharacters.html). The separately packaged lightweight preview uses two reduced opponent-style athletes.

The stadium includes instanced seating and spectators, concrete tiers and aisles, drainage, windscreens, courtside benches, an umpire chair and floodlights. The court retains regulation dimensions and uses deterministic surface-specific acrylic, clay and grass textures, a dark mesh net with centre strap, soft shadows and a seamed ball. The closest end stand and windscreen/fence are hidden for each camera seat to preserve visibility. Texture generation is cached per surface. Software rendering retains athlete/seat colors and omits spectators to reduce CPU work.

Kenney Impact Sounds remain embedded; their CC0 license is in `shared/tennis`. Crowd and fanfare are synthesized. Character binaries are loaded from the app's own assets. No runtime dependencies were added.

## Player camera and swipe controls

The low third-person camera sits behind the player at 3.9 m elevation, with 64° vertical field of view and smooth lateral/depth following. It keeps the player's body visible on 320–480 px phones and preserves screen axes for either online seat. The near fence is hidden so it cannot obstruct this closer camera.

Power comes from the last 120 ms of pointer movement, measured in court-screen widths per second. The direction estimate uses the final portion of the stroke to steady the release heading. CSS coordinates and timestamp interpolation make equivalent gestures consistent across phone widths, pixel ratios and sparse/coalesced events. A stationary tap/hold is 10% power; a fast flick reaches 100%. Holding does not charge power. The stroke badge separately selects drive, topspin, slice or lob.

The camera projection converts the finger's movement vector into a unit court direction. Starting or releasing on a different part of the screen does not change that direction. Diagonal and sideways gestures retain their angle; a backwards gesture is not forced toward the opponent. Swipe toward the opponent and angle left/right to steer. Tapping a spot inside the opponent’s singles court aims a soft shot at that spot. Taps outside the far court use the soft central return or diagonal serve. Assisted movement follows the interception point, so swiping no longer drags the player away from the ball. Manual movement remains available through the existing input contract.

The engine snapshots each queued shot's direction, power and spin, including serves, so subsequent input does not overwrite a released shot. Invalid/nonfinite directions are discarded and valid directions normalized on the server. Human placement has no random error. Power changes actual ball pace and depth; arcs retain net clearance for soft returns. Canceled/lost pointers, extra touches, pause and backgrounding do not release a shot.

## Court guidance and contact

- The pale blue ring marks the first bounce of an incoming shot. Its centre comes from the same gravity and ground-contact equation as the simulation. A net interception suppresses the ring. Once the ball bounces the ring disappears.
- A lime target shows a touch or queued placement. An orange target warns of a likely miss. The service origin is fixed. A moving return estimates contact from the player's current movement target, so the spot can shift as the player approaches. The target never corrects direction or awards a point. Turn off coaching in the pause menu to hide both markers.
- The speed reading is launch speed in km/h calculated from the outgoing velocity, including the vertical component. It clears at the first bounce or net contact.
- A queued return against a high lob used to expire while the ball was still above legal contact height. The simulation now waits until descent to racket height, capped at 1.8 seconds, before counting down the ordinary swing window. A playable volley keeps the original window. The existing reach, height, bounce and court-side checks still decide contact.
- A rejoined player numbers the first new swing beyond the server's last acknowledged swing. The input and match snapshot formats are unchanged.
- Tennis keeps its outdoor court and uses one shared TonPlayGram fan batch. Seat orientation follows the camera end. Spectators react to points and respect reduced motion. Battery saver hides the fan batch and disables shadows. The software renderer omits the audience. Structural geometry is grouped per material and stand so the near stand can still be hidden independently.
- The player holds the ball at the left hand before the toss. The animation joins the simulated path before contact. The racket follows the right hand, with separate high serve, forehand, backhand and spin-dependent follow-through. These poses use the existing arcade reach checks. The racket mesh is visual and the game does not run mesh collision.
- On a 390 × 844 CSS-pixel match viewport with zero safe insets, the active canvas now measures 620 px vertically. The former layout reserved 182 px above and 116 px below the court, leaving 546 px.

## Serve challenge

Start **Serve challenge** from the Tennis Royal career screen, a paused solo exhibition, or an exhibition result. Eight balls train body, wide, centre-line and short-angle placements, once from each side. The challenge uses the current court and its normal toss, gravity, net and rebound. Practice uses a separate ball in the same renderer. Closing the challenge returns to the previous screen with the exhibition still paused or finished. No account points, room inputs or career attempts are consumed.

Tap the far court or adjust the white crosshair on the service-box diagram. Hold the serve button and release as the marker crosses the green band. With keyboard focus on that button, use the arrow keys to adjust the crosshair and hold Space or Enter to serve. If a well-aimed serve misses the centre, feedback identifies a low or high release. The first sweep takes 1.46 seconds. Each new pair of targets shortens the sweep by 140 ms. The marker travels back and forth while held. A release in the middle delivers the intended depth, a low reading shortens the placement and a high reading lengthens it. The numbered results use the actual first bounce. A let repeats that target for free.

| First contact | Points |
| --- | ---: |
| Within 42 cm of target centre | 100 |
| Within the outer 1.05 m ring | 50 |
| Elsewhere in the correct service box | 10 |
| Fault | 0 |

The coloured strip records all eight attempts. Successive inner or outer hits build a streak. The summary plots bounces, shows serves in, target hits, best streak and the high score for this surface during the current mounted session. The high score resets on leaving the game. The exercise is available offline through exhibition and stays outside multiplayer matches.

Run `node test/tennisServeChallenge.test.mjs` to check service and flight parity, first-contact placement, surface and frame-rate consistency, let retries, interruption handling and target geometry reuse.

## Arcade career

Five stops each teach three skills. Land the ball in a target that moves after a hit, defend against feeds with in-bounds returns, then score points against Pro. The next drill unlocks when you reach its goal within the attempt limit. Unlocked drills stay available for practice, and each new clear awards skill points once. Existing accounts keep their stop, round and upgrades.

## Rally replay and shot comparison

After a completed point, select **Replay best point** in the solo pause menu or on the results screen. Online results offer the same control after the match ends. This is an optional local replay of the exchange with the most strokes witnessed during this session. A tie selects the most recent exchange. The court and player rigs are reused. Choose **Wide**, **Close** or **POV** and scrub the timeline at ¼×, ½× or 1×. The chart puts your baseline on the right and traces the ball up to the selected time. The line in 3D traces the current stroke only.

The recorder samples public motion at up to 24 Hz plus contact and phase transitions. It retains the final 12 seconds of the active point and one completed highlight, each capped at 336 samples. Online recording uses received snapshots and interpolates between them. A gap longer than 550 ms starts a fresh segment. A room joined at the results screen has no local rally to replay. The replay runs on a separate cursor with no engine advancement or input submission. It cannot update scores, trigger a second line review, award a drill again or settle stakes. Returning preserves the gameplay camera and hint setting. Leaving or rematching discards the recording.

The results compare both players’ serves, drives, topspin shots, slices and lobs. Each contact is counted once by event ID. First faults still count as serves. The bars share a scale based on the larger of the two shot totals. Online counts cover events received since joining.

## Exhibition opponents

Exhibition, career point challenges and the standalone preview start with the Pro opponent. Lobby links from older releases also start at Pro. Pause an exhibition and choose Club, Tour or Pro to change the existing reaction, speed and placement policy. This choice carries into rematches on the current page. The selector is unavailable in career and online matches. The deterministic opponent predicts reachable contact points through a surface-specific bounce, has level-specific reaction intervals and movement speeds, waits for a useful contact height, recovers according to court position, attacks open space and sometimes plays behind a recovering opponent. It selects a lob against a net player, a drop against a deep player, and safer strokes under pressure. After contact it recovers towards the midpoint of the two likely return lanes. A rested player can follow a short slice towards the net or drive a high ball flat. The opponent can leave a clearly wide or long ball. Marginal shots are still contested, and only the actual landing can produce an out call.

The opponent uses tuned game rules. A reproducible 30-seed benchmark uses an assisted reference player hitting right at 55% power every 1.25 seconds. With the current movement and shot selection, Club/Tour/Pro win 0/29/30 matches respectively. This is a regression/calibration fixture, not a claim about win rates against real players.

## Ball contact and point transitions

`physics.ts` advances the ball to the exact floor or net contact, applies the physical response, then lets the match engine adjudicate it. Legal landings, out balls, second bounces and double faults all rebound. A scoring decision no longer sets velocity to zero. A first service fault or let enters a 1.55-second `fault` phase so the rebound remains visible before the next serve. Swings during toss, faults, point breaks and reviews cannot queue a later shot. A serve that escapes the play area before landing counts as a fault instead of awarding an immediate point.

Hard, clay and grass use different rebound, sliding and rolling responses. Horizontal grip preserves the incoming heading; vertical restitution and bounded spin control the rebound. Repeated contacts lose energy and eventually settle into rolling friction. Exact ground intersections and processing the remaining step prevent fast balls tunnelling through the court or small bounces sinking below it. A net strike deflects the ball back and lets it fall and bounce; a legal net-cord serve repeats the same serve attempt.

Line reviews intentionally pause the saved live rebound while showing the recorded contact. After the review, ball motion resumes without awarding another point. Both online seats receive the same physical state. After a completed online match, the server continues the final ball motion behind the result panel; winner and settlement remain final.

## Television-style line review

`court.ts` owns painted line extents, circle/rectangle contact (including corners), exact ground-intersection time and the replay trajectory. Court dimensions use the outer paint edge, and line contact counts as inside, following Rules 1 and 12 of the [2026 ITF Rules of Tennis](https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf). The live ball is enlarged to 0.12 m radius for visibility, but calls and the magnified replay use a 0.0335 m contact radius. Contact with a line is IN; a footprint that misses it is OUT. This is the game's deterministic footprint model, not a claim of real camera tracking or deformable-ball measurement.

A first bounce within 0.18 m of the contact boundary records its actual impact velocity, position and rebound. Legal rallies continue; after the point, a 4.4-second review shows the final approach at quarter speed, then a top-down ball mark with IN/OUT and distance in millimetres. Near-line first faults are reviewed before the second serve. The review uses recorded physics, including surface restitution, and never re-awards a score.

Online snapshots carry the same review for both seats. The authoritative clock pauses live play, consumes stray swing IDs during the review and resumes automatically. Match-winning reviews finish before normal settlement; leaving during a final review preserves the already-decided winner and settles once. Disconnects retain the existing account/room rules.

`shared/tennis/{court,physics,ai,engine,career,swipe}.ts` are canonical. Run `node scripts/buildTennisEngine.mjs` after editing them and commit the generated JavaScript consumed by Node and Vite.

`node scripts/buildTennisPreview.mjs /workspace/tennis-bounce-fixed.html` builds a playable conversation fragment from the actual game, renderer and engine. It embeds the existing reduced Quaternius meshes and uses in-memory AI/career services. The full app retains its full meshes and account/online services.

## Validation

### Local rally replay

Run `node test/tennisRallyReplay.test.mjs` and `node_modules/.bin/tsc -p tsconfig.tennis.json`. The focused tests exercise complete seeded matches, sparse snapshot capture, point boundaries, time and frame limits, seek and playback controls, the single trajectory buffer, exhibition-only level changes and stroke-count deduplication.

In local Chromium at 390 × 844, a scripted test switched exhibition to Tour, stepped the shared match simulation to completion, replayed the final eight-shot point, scrubbed the timeline, changed the camera and playback speed, and verified that the winner, score and event counter were preserved. A rematch kept Tour and cleared the previous recording. This was a software WebGL check. A physical phone and live stake accounts were not used.

### Portrait play and feedback update

The match HUD labels sets/games/points, contains long player names, and offers a direct stroke selector with descriptions. Contextual cues distinguish serving, receiving, queued strokes and recovery. Match/break/set-point labels reuse `awardPoint` on a cloned score, including deuce and tie-breaks. A translucent guide highlights the opposite service box; disabling coaching hides the guide and cues. Shot direction and camera projection retain the existing shared-engine rules.

The pause panel exposes auto movement, coaching, sound and battery saver. Battery saver reduces pixel ratio and disables real-time shadows. Idle/paused rendering is limited to 30 fps; hidden pages stop drawing, cancel gestures and pause local matches. Online synchronization remains server-authoritative. Additional touches cancel the active stroke, and pause/background/context loss clear pointer state. Graphics context interruption pauses local play. Athletes finish loading before a match starts, and load errors are reported once.

Point audio uses the connected player's seat. Audio resumes during the input gesture before decoding samples, and mute fades the master gain to silence currently playing sounds. The result panel shows points won, shots hit and the best rally, deduplicating event IDs across repeated snapshots. Online shot/point counts are scoped to the current joined session. Leaving a running match requires an in-game confirmation; dialogs contain keyboard focus.

This update passed all 42 tennis tests (37 existing, five new in `test/tennisFeedback.test.mjs`), the strict tennis TypeScript check, conversation bundling, and Vite application compilation. The full `npm --prefix webapp run build` pipeline could not complete because the disk-constrained sparse checkout omits unrelated Tirana assets required by its prebuild step. Direct Vite compilation is not a complete asset package and was not deployed.

Browser visual QA was blocked by the cloud browser's URL security policy and local server isolation. No browser, physical-phone touch, GPU-performance, or device-audio pass is claimed for this update. `scripts/checkTennisBrowser.mjs` was updated for the direct stroke menu but remains to be run in a browser-enabled environment. Before merging, check 320/390/480 px portrait layouts, serving, every stroke, interrupted two-finger gestures, pause toggles, rematch and both online seats. The existing staging checks below still apply.

Run the new cases with `node --test test/tennisFeedback.test.mjs` alongside the existing suite below.

### Earlier bounce update validation

- `npx tsc -p tsconfig.tennis.json`
- `node --test test/tennisRoyalIntegration.test.mjs test/tennisRoyalSocket.test.mjs test/tennisSwipe.test.mjs test/tennisLineReview.test.mjs test/tennisPlayerView.test.mjs test/tennisBounce.test.mjs`
- `node scripts/checkTennisBrowser.mjs` (install Chromium with Playwright first, or set `TENNIS_BROWSER_EXECUTABLE`; set `TENNIS_BROWSER_OUTPUT_DIR` to retain screenshots and contact traces)
- `npx jest test/onlineGamePolicy.test.js test/tpgGameContracts.test.js test/simpleOnlineFlow.test.js --runInBand`
- `npm --prefix webapp run build`

These cover the actual tennis service and Socket.IO transport, engine completion, stake accounting, replay protection, input/seat restrictions, reconnects, timeout refunds, cancellation during reservation, and career persistence. Stake unit tests use the repository's isolated memory user store; production MongoDB transactions need the staging check below.

All 37 tennis tests, the strict tennis TypeScript check and the full webapp Vite build passed. The regression loop includes 108 complete physical trajectories across three courts, four step sizes, three speeds and three spins, plus 180 seeded matches (90 AI calibration matches and 90 with varied stroke timing, type, power and aim). It checks contact energy loss, heading preservation, settling, score-once behavior, faults, lets, airborne point endings, review resumption and matching online rebounds through final settlement. Existing swipe, camera, account and replay checks remain in the suite.

The original browser loop bundles the React/Three game with a test-only state probe, serves its existing assets through Playwright request interception, and checks 24 visible landing cases across courts and seats. It also checks real pointer input at 320/390/480 px portrait widths, taps versus fast swipes, pause/resume, canceled gestures, stroke selection, line review and rematch. Chromium 149 with SwiftShader passed these checks. No game JavaScript errors occurred; screenshots used fallback fonts. The current HUD uses system fonts and makes no remote font request. The probe is not included in the production build. Physical touch feel, device audio and hardware performance still need a phone playtest.

The monolithic `allGamesOnlineMatchmaking` server test could not start in this workspace because the repository's native `canvas` module was unavailable; rebuilding it failed in node-gyp header extraction. No test bypass or production dependency change was added.

Before merging/deploying, use two staging TPC accounts with test balances: choose identical stake/court/length, verify simultaneous start and matching state, finish or retire one match, check one reservation per player and one winner payout, reconnect a phone, cancel an unstarted queue, and confirm career progress after reopening. Also verify 360px phone touch layout and physical-device audio/performance. Existing live stakes were not used during this work.

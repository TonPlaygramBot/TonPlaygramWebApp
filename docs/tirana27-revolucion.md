# Tirana 27 · Revolucion

Open **Games → Tirana 27 → Play Revolucion**, or navigate to `/games/tiranastreets?mode=revolucion`. Turi stars in five story chapters and one optional bonus mission. All six run locally in single-player mode. It uses Tirana 27’s Turi model, selected outfit and idle, walk and run animations. The officers and patrol cars use the existing FNSH and patrol hatchback assets. The marchers and reporter share a Quaternius character rig, with animated flags, placards and a press camera.

The mode loads the same city renderer, landmarks, roads and world data as Street Career. Each Story chapter follows a short section of the route. In Free Protest and Turi’s open Sandbox, walk between seven gatherings on the shared map. The city and character rigs stay loaded when you retry or change chapters. Traffic and Career missions stay inactive.

## Choosing a mode

Choose the mode below the Revolucion title. All three share the city, the character rigs and the same game loop. **Game modes** on the pause screen brings you back to the selector. Restarting a simulation resets its actors, camera, event stream, street objects and weather. Only Story writes campaign unlocks and collected prints to `tirana27.revolucion.v1`.

| Mode | What to do |
| --- | --- |
| Story | Play the five chapters and the optional street art challenge. Preview formations and vehicles in the two galleries, collect souvenirs and equipment, and lead the crowd to the final surrender. |
| Free Protest | Choose a starting district and join 30 autonomous characters in daylight as Turi. Hold Rally inside the ring. Each call moves the gathering. Explore the other districts at your own pace. |
| Riot Sandbox | Play as Turi with 30, 60 or 100 participants. Select, day, dusk or night, clear skies, fog or rain, starting tension and a seed. Choose a Kit exercise or Open square. Use Events to trigger gathering, marching, chanting, a surge, dispersal, arrivals, rain or a truce. Spectator lets you move the camera independently while the simulation continues. |

### Walking between gatherings

Start Free Protest or choose **Open square** in Riot Sandbox. Turi starts at Skënderbej unless you change the optional **Starting district**. The opening event sets the scene for a fictional gathering. The director then responds to the crowd.

| District | Landmark in the game | Opening event |
| --- | --- | --- |
| Skënderbej | Sheshi Skënderbej | Gathering |
| Piramida | Piramida dhe Kullat Binjake | Moving march |
| Dajti | Hotel Dajti dhe Parku Rinia | Chant |
| Teatri | Selia e PS dhe Teatri i Kukullave | New arrivals |
| Toptani | Rruga George W. Bush, Toptani dhe Parlamenti | Crowd surge |
| Bashkia | Bashkia dhe rruga e Kalasë | Gathering |
| Durrësit | Rruga e Durrësit, Ministria e Arsimit | Moving march |

1. **Complete a district** by earning five Kit points, leading two calls, or combining one call with a successful rally ball pass or a scoring tag. A check appears beside each completed district. You can leave before finishing.
2. **Walk out** with the stick or WASD. Cross either end of the gathering or a side street connected to the pavement. Walk into another gathering to join it automatically. Turi carries his velocity, view direction, equipment, rally ball and selected Kit across the transition. A small gap between entry and exit prevents repeated switches at the edge.
3. **Districts** is optional. Choose a destination for a compass and gold arrows. A marked route lets you pass through intermediate gatherings without joining. Tap **Join** at the desired ring, or **Walk freely** to return to automatic entry. A pending arrest temporarily prevents district changes.

Between gatherings you can move, sprint, change camera and pause. Street activities, crowd encounters, Spectator and Sandbox events resume at a gathering. The walking routes use authored paths across the map, including the Lana crossing. Buildings and interiors outside those paths are scenery. Only the active gathering simulates a crowd.

During one run, each district remembers completed calls, passes, tag score, cleared stars and claimed Cheer and Neon bonuses. Joining creates a fresh local crowd. Turi keeps his gear, remaining Kit stock, health, armor, stamina, resolve and unspent sprint bonus. **Restart simulation** returns to the chosen starting district and clears the tour. Story progress stays in its own save.

### Encounters on foot

A passing Lancia starts a three-colour challenge. Follow the arrow and turn the camera toward the car. Tap **Ngjyros** or press **F** once for each colour while the prompt is available. Each stamp adds a layer of paint. Finish all three on one pass to earn four seconds of free sprint. The challenge tally lasts for the tour. It is independent of the rally ball, district score and Story save.

A civilian patrol can arrive between gatherings. The car brakes with visible lights, the doors open and members of Shqiponjat and Operacionalja leave the front seats. One character at a time can start the existing warning and arrest sequence. Hold or repeatedly tap **Rezisto** or **H**. After a release or the end of the pursuit the crew returns and the car leaves. The simulation clock controls the vehicle, door movement, crew and contact. Pause freezes them together.

The van and saloon are original models inspired by a grey Volkswagen Transporter and Lancia Thema with dark glass. The passing saloon has cosmetic body trim and festival paint. The patrol also reuses the Career Fiat Punto GT by Karol Miklas and Audi A8 by everhard from the [vehicle collection](../webapp/public/assets/tirana-streets/vehicle-collection/ATTRIBUTION.md), both under CC BY 4.0. They use the shared Career material and wheel helpers. These two GLBs have no independent door hinges, so animated door panels are layered over their bodywork. The street layer uses the existing walking corridors and a single moving vehicle at a time.

The roster shows **Protestues** and **Policë** separately. The total excludes Turi and is capped at 100. Previous officer settings open with Turi. The spectator camera remains available.

The fictional square and plaza scenarios have larger FNSH groups with support officers. Skënderbej, Toptani and Bashkia each add two parked reserves to the two active water trucks. Only the active pair has tank gauges and refill cycles. Street scenarios feature more Shqiponjat and Operacionalja characters. During a surge, individuals can respond to nearby contacts before regrouping.

### Controls in Free Protest and Riot Sandbox

Move with the left stick, WASD or arrows. Hold Shift to sprint, E or Space to lead a call and R to guard. A fresh tap on Push when Turi is in contact gives both characters a brief physical reaction. It costs stamina. Tap Dodge or Q for a quick sidestep, or move and dodge together to choose a direction. Use Pause or Escape to freeze the simulation.

The camera button or V cycles through Follow, first person, Orbit, overhead Map and Spectator. Drag to look around. Pinch or scroll to zoom. Keyboard controls are I J K L and + / −. The stick rotates with the camera. Only the camera moves in Spectator, and the player remains in the scene.

The **rally ball** starts beside the player. Use the context button or F to pick it up, equip it and pass it to the turquoise BASHKË circle. If the circle is too far away, follow the distance hint. The inflatable carries momentum and can bounce off the ground, vehicles or other characters. A successful pass restores up to 15 resolve, reduces tension and helps nearby participants recover. The ball returns after a score or miss. This interaction has its own object state. It does not spend campaign souvenirs.

In Free Protest and Turi’s open Sandbox, a **Push** that makes contact with an officer can start an arrest warning. The meter follows that officer through the reach and hold animation. If contact breaks, the meter clears. The district menu is unavailable during the encounter. A full meter ends the run with **Turi was arrested**. Kit practice is exempt.

**Rezisto** appears during Turi’s encounter in both live modes and Story. Tap several times or hold the button or **H** to fill the green bar. Success breaks contact and starts a 1.6-second reprieve. Release and press again for the next encounter. Pause, pointer cancellation and loss of focus clear held input.

### Simulation and rendering

- The game clock accumulates 60 Hz ticks with a nine-step catch-up limit. Pauses suspend the clock. An input edge is consumed only on the first eligible tick.
- Story keeps its formation and mission timings. Some people gather ahead, the closest pair accompanies Turi and the rest move independently. Nearby voices contribute to each push. Contact and fatigue can interrupt that contribution.
- In open sessions the director reads pressure, morale, tension and movement. The seed and the same sequence of inputs, including camera changes, reproduce a run. Arrivals draw people in from the existing roster to keep the selected population fixed.
- A street grid narrows the set of candidate contacts. Character bodies, shield clearances, vehicle bounds and the inflatable use lightweight collision checks. Falls blend skeletal poses and foot placement. The simulation uses no new physics dependency. It does not implement full rigid-body ragdolls or destruction of city geometry.
- Detailed actors reuse the GLB rigs. Distant actors use instanced samples of the same meshes and poses. Visibility, distance, frame times and camera height control animation work. Open sessions use the city's existing dynamic resolution policy. Reduced motion suppresses extra pose movement, camera flourishes and moving rain.
- The weather presets use the city’s lighting and precipitation system. The fleet keeps its refill cycle. Suspension, wheels, lights and wet reflections react to vehicle state. Window cracks and fire on the empty patrol cars are scripted effects. They do not model damage to individual vehicle parts.
- Free Protest and Riot Sandbox also show a parked FNSH Sprinter and an Operacionalja Mercedes-Benz S 65 with a blue beacon. Both use existing vehicle assets, loaded on demand. They are scenery outside the gathering area. The beacon stays still under reduced motion.
- Follow and Orbit adjust for the trucks. Building and prop occlusion, full mobile GPU profiling and per-device tuning remain open. The additions use the existing dependencies and asset collections.

### Turi’s equipment and street activities

In **Story**, **Free Protest** and **Riot Sandbox** as Turi, tap **Kit** to see the six action items and the original activities. Scroll to **Pickups** for current distances to the five wearables and the inflatable bat. Free Protest and Turi’s Sandbox also list a builder’s glove. Walk over the rings to collect them. The status changes to Equipped or Covered, and the vest shows the remaining armor. The three practice exercises support the same equipment. Turi’s street collection stays separate from the bonus mission.

The quick row equips Guri, Flaka and Fishekzjarrë with **3**, **4** and **5**. Use **Kit → Street activities** for the original sculpture, glass exhibit and festival show, or hold Shift while pressing those numbers. **1** and **2** still choose Egg and Tomato, **6** starts Laser, **7** selects Paintball and **8** chooses Flour. Street art puts away the current item. An action in progress must finish first. In live sessions **F** or the rally ball button switches back to ball handling.

After collecting the bat, tap **Cheer** or press **B**. In the untimed modes, a cheer grants four seconds of sprint per round. Story retains the four-second mission time bonus. Live activities and gear do not change Story saves or collectible prints.

### Builder’s glove and Star Mist

In Free Protest and Turi’s Sandbox, follow the **Glove** arrow to the gold work glove. It takes no wearable slot. Once collected, the arrow points to the nearest of three drifting stars in violet mist. Walk through them in any order. Each clears once and adds three seconds of free sprint. Nearby members of both groups briefly spread out, lose tension and recover morale and stamina. Their usual behavior then resumes. The practice partner keeps the exercise running.

The HUD shows **3/3 · Mist clear** when Turi collects the last star. Each district has its own stars. Turi carries the glove between gatherings. This optional activity has its own counter and leaves the Story print collection unchanged.

## Arcade contact

Open **Kit** in Story, Free Protest or Riot Sandbox. Use the left stick to move and drag **Vepro** to aim. You can also drag the view before a tap. Hold **Guard** to brace, use **Dodge** to step away and tap **Stow** to put the selected item away without starting another activity. **V** changes the camera. Head bob and camera shake are optional in Pause. Reduced motion takes priority.

| Kit | Key | Interaction |
| --- | --- | --- |
| Doreza | Z | Tap to move a luminous ring with the palm. Two blocked tags put that shield at rest for 2.2 seconds. Turi’s foam tags leave health and armor unchanged. |
| Guri | 3 / X | Toss a small stone-shaped chalk token. It can skip on pavement or glance off a solid prop. Only the first contact counts. |
| Llastiqe | 7 / C | Hold to charge the paint bubble on the glowing star. Release for one splash. Turi’s Paintball shortcut uses this same stock. |
| Kristali | G | A festival capsule bursts into confetti at first contact. Tagging a visible truck adds a point and up to three layers of colour. People and shields stop the capsule safely. |
| Flaka | 4 / N | A glowing glass vial breaks on contact. A pavement landing creates a 3.2-second magic ring. A direct tag scores and leaves health and armor unchanged. |
| Fishekzjarrë | 5 / Y | Tap once for six moving stars. Drag during the sequence to change direction. The six contacts share one charge and earn at most one point together. |
| Stow | T | Switch back to the rally ball or Story collection. |

**Enter** uses the selected item, **R** holds Guard and **Q** dodges. Ink also works with a held Enter key. A failed gesture, lost focus or pause cancels preparation and retains stock. A released object keeps its own clock and resumes after a pause. Restart creates a new inventory. The bonus art challenge, cheers and galleries keep their existing inputs.

### Winning with actions

In Free Protest or open Riot Sandbox, equipping an item shows progress toward five points. Completing a district this way replenishes a limited amount of stock once. Points remain in that district during the current tour. Each unblocked character tag extends a four-second chain. Every third consecutive point awards two seconds of sprint. The current chain ends on leaving and its record follows Turi until restart.

Turi and the crowd react to the same Flaka ring. Entering one costs at most seven stamina and slows movement briefly. Overlapping rings do not stack and a wall prevents the effect from reaching the other side. The field expires on the simulation clock. A shield or a vehicle produces an impact effect without a field.

A street bin can appear as an ambient event during an open gathering. It has a two-second warning followed by up to ten seconds as a solid obstruction with smoke and fire. The crowd detours, and characters and Kit actions collide with the bin. A conflicting objective clears it early. The event always leaves a route past it. It is independent of the player's items. Walking out clears all local effects. Practice, Story and the bonus have no bin events.

### Paintball and the Neon combo

Tap **Paintball** or press **7** as Turi to equip Ink. **Kit → Llastiqe** and **C** select the same item. Each run starts with 16 bubbles. Tap **Vepro** for a quick splash or hold it to charge, drag to aim and release. The centre ring shows charge and recovery. Selecting Ink costs nothing. Each release spends one bubble.

Paint appears where the bubble makes contact in the 3D scene. A splash on a moving character or raised shield follows it briefly. Pavement and practice panel marks stay in place as the camera turns. Marks fade after a few seconds. A scoring tag counts toward the district objective. A splash on the ground can earn a Neon bonus without adding a tag.

For a **Neon combo**, start the **Laser** light show with **6**. When **Tap Paintball** appears, select Paintball before the show ends. Use **Vepro** to make a splash. The linked splash adds five seconds of free sprint and restores up to ten resolve once per Story objective or live round. Stowing Ink before release cancels the link. The carved star souvenir remains a separate Story sprint collectible.

### Practice and scoring

In **Riot Sandbox**, try **Kit practice** as Turi. Moving partner, Raised shield and Glass panel use a participant from the current crowd. In the shield exercise the partner regains stamina between attempts. Practice suppresses automatic street hazards. Use Open square to return to the regular rules. The partner, glass and all temporary effects disappear on restart with Open square selected.

A tag or a live Push starts local exchanges. Participants can warn, approach, brace, retreat and assist a neighbour. Officers vary their poses between a palm press, gloved jab, feint and mist cue. A raised guard only intercepts contacts from the front. A blue outline shows the guard window for people without a panel. Blocking a pad, chalk or ink tag costs guard stamina. Chalk and ink tags use up armor before health. During recovery a short immunity window prevents repeated interruption. Depleted health ends Story and triggers recovery in Free Protest and Sandbox. Story arrests now show a warning, reach and hold by the same officer. Losing contact or an intervening obstruction breaks the attempt.

Inside an active Story push circle, a player tag or shield contact adds ground in proportion to the support of nearby marchers. Chant stops and the final response still require their original objectives. In open sessions, tags change tension and the session score. Only Story saves unlocks. The equipment is fictional and distinct from all collectible items.

### Simulation contract

- The existing 60 Hz simulation owns input edges, action IDs, contact, inventory and recovery. The first valid contact resolves each item or firework pulse once. Each pulse has a separate ID, while its parent charge tracks which actors have reacted. Interrupting a sequence stops any remaining beats and keeps already-released stars in flight. The rig, the objects in flight, the sounds and the effects read that state. Detaching a pointer after pause does not enqueue a new action.
- Arcade health, armor, stamina, balance and morale use 0–100. The adapter scales Story character stamina and morale from 0–1 on entry and back on exit. Session actors already use 0–100. Player resolve and session tension remain independent of health.
- Sweeps cover moving characters, raised guards, all visible trucks, the practice panel, active street bins, pavement and play area boundaries. The shared city's arbitrary meshes, multi-storey interiors and persistent destruction are outside this collision model. Light fields check height and intervening surfaces. Action poses, falls and recovery use the original rigs and procedural blending. The final look of the finger grips and foot placement still needs review on physical phones.
- Existing assets supply the characters and street. The game generates Kit meshes, shader effects and contact audio locally.

## Story

### FNSH and the street

Win each story chapter by pushing FNSH back until the officers surrender. The five chapters begin with 15, 16, 17, 18 and 20 FNSH officers respectively. The line gives ground as the crowd answers Turi’s chant. When the crowd wins a checkpoint, the officers retreat toward the next one. They begin in one line, form two rows at the second checkpoint and three at the last. When the crowd first answers Turi’s final chant, they return to one line.

Two **Shqiponjat** officers join after the first push. Two **Operacionalja** officers join after the second, making missed beats cost a little more ground. Both pairs can try to arrest Turi or a marcher. The dashboard shows which units have arrived and highlights the one involved in an encounter.

The three units use the existing character rigs with distinct headwear. FNSH has a dark helmet, face covering and clear visor. Shqiponjat wears red with a white motorcycle helmet and dark visor. Operacionalja wears a grey hood, knit mask, blue trousers and unit patches. These are fictional costumes. The helmets and hoods follow the head animation and also appear in the distant crowd models.

Select **FNSH** on the mission briefing to see that chapter’s group up close. Use the row buttons to preview each transition. Back or Escape returns to the briefing. The preview leaves the mission timer and saved progress untouched.

Officers carry curved transparent shields. As Turi, a companion or a marcher approaches, officers turn toward the nearest person and gradually raise their shields. Their hands follow the grips as they walk. They lower their shields again as the crowd moves away. This reaction has no effect on resolve.

### Arrest risk

The FNSH line holds its position at the current objective. In the five story chapters, getting too close to an officer brings up a warning and an arrest meter. Move away to clear the meter or use **Rezisto**. After 0.84 seconds of contact, Turi’s eyes sting, the screen edges turn orange and he briefly stumbles. The timer continues during first-person displays and pauses with the mission. At 2.8 seconds the meter fills and Turi is arrested. **Retry mission** starts a fresh attempt and keeps earlier chapter unlocks.

Watch for an orange ring around a marcher near the line. The ring turns red as their risk rises. Stepping back can bring Turi’s closest companions out of an encounter. Other groups may continue on their own. If a marcher stays too close for 2.35 seconds, they leave the march and the group loses six resolve. The result screen shows how many marchers were detained. Era and the people waiting for help remain available for their story objectives. The bonus murals and briefing previews have no arrest timers.

### Vehicles

Each story route has a white tanker and a black truck in opposite side lanes. Both are original designs with fictional plates and a blue water gauge above the cab. Turi, companions and followers share a walking boundary that moves with the vehicles. A truck away for refilling leaves its space open.

Select **UJË** in the briefing to see both trucks on wet asphalt with low mist. Choose **White** or **Black** for a closer view, or **Both** to see the pair again. The gallery shows a shortened refill cycle with percentages for each truck. Select **Leak** to watch both trucks drain or **Patrol** to see the FNSH and Operacionalja cars up close. The scenes repeat. Return with the back arrow or Escape. The gallery leaves mission time and saved progress unchanged.

### Water in story missions

The two gauges below the equipment icons show which trucks are ready. Each scheduled water event needs a truck in its bay with water remaining. The vehicles take turns. When both are away, the event is skipped. A three-second wave empties one gauge. The empty truck backs away for four seconds, spends nine seconds offscreen refilling and takes four seconds to return. Pause freezes this cycle. Restarting resets both gauges.

At each of the first two checkpoints, six marks beside the truck icon show the crowd’s progress. Winning the checkpoint takes one truck out of service for the rest of the attempt. Its spray stops and any remaining water drains into a shallow puddle over 5.4 seconds. The truck settles, its lights go out and its gauge reads **Offline**. A truck already away for refilling stays off the street. The puddles are cosmetic.

When Turi reaches the final circle, the two parked patrol cars appear with cracked windows, firelight and smoke in a one-time sequence. The cars are empty. The scene follows the story and has no effect on resolve. Reduced motion keeps the cracked glass and omits the flames and smoke.

White and cyan spray drifts forward along the edges of the boulevard. The nearby street animation uses the same clock and water supply. Its footprint is fixed by the chapter layout and never tracks people. Stepping in the outer ring or the receding water leaves visible droplets and a **Wet** badge without costing resolve, stamina or armor. Only the bright foamy inner ring can make Turi slip. Marchers caught inside it stumble apart and regroup.

When Turi slips on a moving water patch in a story mission, he pitches backward, lifts both feet and lands with bent knees before standing up. The camera briefly moves to the side. One splash sounds as the water rises around his feet and ripples spread from his original position. The 1.65-second animation adds no penalty or input delay. Reduced motion skips the camera move, pose and splash effects and keeps the truck spray and reflections still.

Reduced motion keeps the gallery still and replaces moving droplets with highlights on clothing. Mission gauges and collision boundaries still follow the simulation. The bonus mission has no water events or trucks.

## Play

Move with the left stick, WASD or the arrow keys. Hold Sprint or Shift for a burst of speed. The compass points to the current objective. Pause with the pause button, P or Escape. Leaving the tab pauses the mission.

### Crowd vs FNSH

Step into a story marker to bring up the two sides. Hold **Push**, E or Space to lead the chant. For a faster rally, release and tap again on **Tap now**. The gold zone under the meter shows the timing even with sound off. The red meter shows the crowd’s current share of the street. Reach the white line at 76% and finish the chant to win the checkpoint.

The gold **Push** meter tracks the whole mission. Each completed segment is safe. The current segment follows the weaker of the chant and the crowd’s share of the street, so FNSH can win back ground. The officers’ retreat follows that same progress.

Each timed tap cancels that beat’s FNSH push. Finish with two consecutive calls in sync to earn two seconds. Once you start, missed beats cost ground. If FNSH regains the whole street, the crowd briefly regroups and loses half its work at that marker. Walking out of the circle ends the combo. The final chant still alternates between holding and releasing, and the bonus mission keeps its mural controls.

After the final push the clock stops and arrest warnings and street events end. FNSH lowers its shields and all three units raise their hands. The three-second scene can be paused. Reduced motion uses a fixed view. The results screen follows the surrender, with the checkpoint count and any detentions.

### Bonus · Zëri i rrugës

Select **Bonus** next to mission 05 at any point. Turi has 85 seconds to make five pavement murals on a fictional festival avenue set on the shared boulevard map. The two gate sets represent Parliament and the prime minister’s office. Each has an animated motorcade in a separate lane. The gates, cars and anonymous deputies are fictional, and the event layout does not depict real journeys.

| Stop | What to do inside the marker |
| --- | --- |
| Kuvendi | Start the first mural with egg (1) or tomato (2). |
| Kafeneja | Hold **Listen** or **E** for the residents’ message about fair wages. Add egg. |
| Restoranti | Listen to the call for affordable meals. Add tomato. |
| Parku | Listen to the request to preserve the park. Add flour (8). |
| Kryeministria | Choose egg or tomato. Finish with the white flour stencil. |

The highlighted buttons show the next ingredient. A print counts when it touches its own panel. You can move while the animation finishes. Pause to see the five stops or return to **Story missions**. A bonus run has its own timer and does not change story unlocks or collected prints. Gear, crowd bonuses and arcade zones stay inactive during the bonus.

### Mission gear

Walk over a floating piece of gear to equip it. Each story chapter has five pickups. The red full-face motorbike helmet is near the start, across from the inflatable bat. Pause to check the active bonuses and remaining armor.

| Pickup | Bonus |
| --- | --- |
| Gas mask | Halves the resolve cost of mist and drone zones. |
| Ski goggles | Cut the duration of screen blur by 70%. |
| Builder’s helmet | Halves the time Turi staggers. |
| Bulletproof vest | Adds 30 armor points. Armor absorbs the remaining cost after the mask bonus, then any excess comes out of resolve. |
| Motorbike helmet | Gives Turi the gas mask, ski goggles and builder’s helmet bonuses together. The single full-face model covers all three. |

The HUD marks bonuses supplied by the motorbike helmet with shields. Individual headgear pickups never double those bonuses or replace the full-face appearance. The first pickup that reduces blur or stagger also shortens that effect if it is already in progress. The vest stays visible even when its armor is spent. Restarting or switching missions clears the gear and restores all five pickups. Saved street prints are separate.

### Crowd cheer

Pick up the red inflatable baseball bat marked **27** near the start of any story mission. Press **B** or tap **Cheer** to lead a four-beat chant. Turi and the marchers raise the props together. The fourth beat adds four seconds to the mission clock. Each objective gives you one cheer, and the button becomes available again when you advance. You can keep moving during the chant. Street art and the cheer take turns, and the bat has no combat action.

### Street art

Tap a street art icon or press the corresponding number for an immediate effect. Each effect is available from the first mission and can be used again once the animation finishes. The gold bar shows the remaining time. In story missions, these effects are cosmetic. In the bonus, the three ingredients fill the marked pavement panels.

Story opens **first person** automatically for street art by default. Hold the icon or its number key to preview, drag across the street or use **I J K L** to look up, left, down or right, then release to play. You can keep walking while holding a preview. The mission clock keeps running. The regular follow camera returns when the effect finishes. Tap the **1P / 3P** camera button or press **V** to change the viewing mode for this session. In Free Protest and Sandbox, choose the first-person camera before holding a street art button to preview it.

The white cross marks the centre of the first-person camera. Its dot is gold while you hold a preview and mint while the effect plays. The mark disappears when you leave first person or pause.

Turn through a full circle in first person to change where the next firework opens above the skyline. Earlier bursts stay in their original part of the sky. Street art stays on the nearby pavement once the print is released. In the bonus mission each mural has a fixed panel. Looking around leaves the panel and its scoring unchanged.

| Key | Animation |
| --- | --- |
| 1 | An egg leaves a white and gold splash. |
| 2 | A tomato leaves red pulp and seeds. |
| 3 | A print reveals a small scanned stone on a display base. The teal plastic base makes a short hollow tap and the brushed metal base rings. The two alternate with each reveal. |
| 4 | The Flaka print curls and lands on the pavement. A copper halo and two swirls of golden petals reveal the sealed green soda bottle sculpture. |
| 5 | Turi holds a long festival light low across his body with both hands. Nine bursts light the stars in sequence, with sparks and a red glow on the street. In third person the camera opens on his profile and pulls back to reveal the skyline. Reduced motion keeps the camera steady and fades the bursts in place. |
| 8 | A paper bag marked MIELL leaves a cloud of flour and a white T27 pavement stencil. |

The two sculptures also appear on low plinths as collectibles. Their positions and bonuses are unchanged. The camera briefly shows more detail when Turi stands still. Reduced motion turns off the automatic close-up. Only the paper travels through the air. The sculptures remain on the pavement.

The stone uses a Poly Haven scan. The sealed bottle has a reflective glass surface, a metallic crown and a Tirana 27 label. The egg and tomato use smoothed Kenney meshes, with detail from Poly Haven scans. Card prints use an ambientCG paper surface. Street sounds include recorded wet splashes and a different sample for each firework. Synthesized sounds cover missing audio. See [asset credits and licenses](../webapp/public/assets/tirana-streets/revolucion/CREDITS.md).

### Rebuilding the produce models

The game ships with a local `produce.glb`. To regenerate it, put [egg.glb](https://raw.githubusercontent.com/shorepine/kenney/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d/food/egg.glb) and [tomato.glb](https://raw.githubusercontent.com/shorepine/kenney/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d/food/tomato.glb) from Kenney’s Food Kit in a folder. With the webapp dependencies installed, run the following command from the repository root. It checks the source hashes before writing the file.

```sh
node webapp/scripts/build-revolucion-produce.mjs /path/to/food webapp/public/assets/tirana-streets/revolucion/produce.glb
```

### Missions

| Place | Objective |
| --- | --- |
| Sheshi Skënderbej | Lead three pushes with students, workers and families. |
| Bulevardi Dëshmorët e Kombit | Keep Era with you for each push. Return to the blue marker if she falls behind. |
| Ura e Lanës | Win four pushes to reach and reunite two missing marchers with volunteers. |
| Piramida e Tiranës | Push back the line on air. The signal fades during interruptions. |
| Kryeministria | Advance the petition with two pushes, then alternate holding and releasing Chant until the final surrender. |

Red zones precede arcade hazards. Running out of time or resolve ends the attempt. The six street prints are collectibles that grant time, resolve or a sprint boost. Each successful mission banks collected prints and unlocks the next chapter. Replaying an earlier chapter preserves the furthest unlock. The save lives in `tirana27.revolucion.v1`, separate from Career and Battle Royale. Browsers that block local storage retain progress until the mode is closed.

## Historical inspiration

The campaign is fiction set in 2027. Its election count, reporter, characters and resignation ending are invented. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL.

- [Euronews and AP, 10 June 2019](https://www.euronews.com/2019/06/10/albanian-elections-canceled-in-midst-of-anti-government-protests) reported crowds in Tirana demanding the prime minister’s resignation.
- [DW, 9 July 2019](https://www.dw.com/en/protesters-in-albania-again-demand-prime-minister-rama-quit/a-49518402) described the chants and calls for fresh elections that inspired the signs and the closing call and response.
- [51N4E’s Skanderbeg Square project](https://www.51n4e.com/projects/skanderbeg-square) describes the public plaza where the march begins.

## Checks

From the repository root, run `node --test test/tirana27-revolucion*.test.mjs` for campaign rules, animation timing, landmark placement and walkability on the shared map and `npm run test:navigation --prefix webapp -- TiranaStreetsLobbyNovember retiredGames` for lobby and catalog navigation.

Run `npm run test:navigation --prefix webapp -- Revolucion.navigation CityPanel SessionUI SessionLook ViewControls.navigation FrameBudget supportFleet streetVehicles` for mode selection, district travel and rejoining, save isolation, pause and restart, camera gestures, resolution scaling and parked vehicle cleanup. Run `npm run build --prefix webapp` for the full build. The first build downloads and verifies the game's shared assets.

For a local simulation benchmark run `RV_BENCH=1 node test/tirana27-revolucion-crowdSim.test.mjs`. It reports candidate pairs and tick timings after warmup. Frame rates require a separate WebGL test on the intended device. For visual checks try 360×800, 390×844 and 430×932. Try a pass, a surge and a camera change at each density, then restart and return to Story.

Run `npm run test:navigation --prefix webapp -- ArcadeBar` for touch ownership, pointer cancellation and stock feedback. Run `RV_BENCH=1 node test/tirana27-revolucion-arcade-loop.test.mjs` for the complete Sandbox simulation, including crowd exchanges and the four kit items. This uses the same 600 warm-up ticks and 2,400 timed ticks as the crowd benchmark. Neither benchmark renders frames.

# Rocket Rush

Choose **VS AI**, pick a circuit, open **Duels, city sprints & battle races** and select **Rocket Rush**. Turi starts sixth. Land at least three scoring hits and finish on the podium. The result screen lists hits, rear shots, turbo passes, blocks and perfect blocks. Race Again resets the counters and equipment on the same circuit.

## Controls

- Aim with the kart. Tap **FRONT** or press **E** to shoot straight ahead. Tap **BACK** or press **B** to shoot straight behind. Hold the rear camera or **V** to watch the lane behind you. Steering and firing directions stay relative to the kart.
- The two buttons light independently when a kart is predicted to cross that lane. Rockets fly straight. Both directions share a 3.2 second reload and one rocket in flight. Launches require the kart to be on its wheels. A tap during a tumble is discarded. The kart coasts through the roll and retains steering and braking. Held throttle resumes on landing without draining boost during the roll.
- Tap **SHIELD** or press **Q** to guard for 1.1 seconds. The shield recharges in 5.6 seconds. Intercept a rocket in the first 0.34 seconds for 0.75 seconds of turbo and a fresh reload. One activation grants at most one bonus.
- Watch the warning above the controls. An incoming rocket triggers a prompt to shield or dodge. Gas and steering stay independent of the action buttons. Pause clears pending taps and freezes the timers.

## Turbo pass

Hit a moving rival ahead with a forward rocket. Pass that same kart within 3.5 seconds and hold a lead of at least 1.5 metres for 0.2 seconds. Each confirmed pass gives 0.85 seconds of turbo. A reset, a hit on the pursuing driver, or moving out of range cancels the opportunity. Crossing the lap line keeps it active.

## Simulation

All six racers use the same equipment. Moving karts and rockets are checked over the same physics step. The first intercepted kart absorbs the shot. Shields and temporary hit immunity prevent scoring. Contact direction drives the impact, the driver's brace and the recovery of the suspension. Reduced motion limits the reaction.

The five rivals retain their circuit driving styles when Turi moves to the last slot. Watch each rival's amber bumper light during preparation. The lit end indicates the firing direction. If you move clear or block, the driver checks again. Picking a new target restarts preparation.

This local exhibition leaves the career, circuit records, multiplayer rules and TPG balances unchanged. The dedicated tests live beside the game in `rocketRush*.test.mjs`, `RocketContact.navigation.test.ts`, `RendererActionModes.navigation.test.ts`, `KartControls.navigation.test.jsx` and `BaseKartRoyale.launch.navigation.test.jsx`.

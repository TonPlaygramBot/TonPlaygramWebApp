# Rocket Rush

Choose **VS AI**, pick a circuit, open **Duels, city sprints & battle races** and select **Rocket Rush**. Start from sixth place and finish in the top three with at least three scoring hits. The result screen counts shots, scoring hits, blocks and perfect blocks. Race Again resets equipment and counters on the same circuit.

## Controls

- Steer the kart to aim. Tap **Shoot** or press **E** to fire straight ahead. The launcher reloads after 3.2 seconds. It waits for the previous rocket to leave play and for the kart to be on the ground.
- Tap **Shield** or press **Q** to guard for 1.1 seconds. The shield recharges in 5.6 seconds. Intercept a rocket in the first 0.34 seconds for 0.75 seconds of turbo and a fresh reload. One activation grants at most one bonus.
- Watch the warning above the two controls. An incoming rocket triggers a prompt to shield or dodge. Gas and steering stay independent of the action buttons. Pause clears pending taps and freezes the timers.

## Simulation

The local grid uses the selected track's driving model. All six racers have the same equipment. AI drivers estimate lane crossings and react to approaching projectiles with different timing. A moving kart and a rocket are checked over the same physics step. The first intercepted kart absorbs the shot. Shields and temporary hit immunity prevent scoring. The contact point drives the impact or deflection effect. Reduced motion limits the driver's reaction.

This exhibition leaves the career, circuit records, multiplayer rules and TPG balances unchanged. The dedicated tests live beside the game in `rocketRush.test.mjs`, `RocketContact.navigation.test.ts`, `RendererActionModes.navigation.test.ts` and `BaseKartRoyale.launch.navigation.test.jsx`.

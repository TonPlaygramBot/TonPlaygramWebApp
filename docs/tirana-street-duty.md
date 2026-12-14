# Street Career · Officers in the city

Open `/games/tiranastreets?mode=ai&activity=street-career`. Visit a roundabout and watch an incoming queue, the brief change of signal and the quieter interval as cars pass. Follow a pair of walking officers through their turnaround. The local scene uses the November Street Career simulation and its existing MakeHuman uniforms.

## Behaviour

- The original 32 walking officers keep their IDs and mapped pavement routes. They accelerate from rest, pass nearby pedestrians, wait for vehicles crossing their path, pause to look around at either end and reverse after a persistent blockage. The movement controller still resolves building collisions. Parked vehicles participate in the local navigation tests.
- A patrol can notice a fallen civilian on a reachable part of the pavement. One officer checks in at close range, then bends to help. After four uninterrupted simulation seconds the civilian's existing recovery deadline moves to at most one second away. The usual civilian update remains responsible for standing up. Leaving the scene, losing visual contact or another city action interrupts care. Pausing does not consume the timer. There is no cash or mission reward.
- Officers on posts acknowledge nearby passersby with head and torso movement while retaining their authored positions. The road controller follows the incoming flow on the active axis. Both palms rise while approaches wait, one arm guides vehicles, and the controller relaxes when the queue clears. Signal durations and the traffic controller's rules for cars stay unchanged.
- Local observations use the existing people and vehicle grids. Route pauses, interruption clocks and patient claims are temporary, keyed by actor identity. A separate `lookYaw` is an angle in radians relative to the body. The arm, leg, torso and head corrections blend over the original idle and walk clips. They are restored before the next mixer update. The same render budget applies. The patrol uniform also folds the sixteen outer reflective strip vertices against the vest at load time. The boot orientation stays planted during the assistance pose.

## Verification

```sh
node --test test/tiranaStreetDuty.test.mjs test/tiranaForceUniforms.test.mjs
npm run test:navigation --prefix webapp -- forceDuty --maxWorkers=1 --minWorkers=1
```

The simulation tests include a live Career smoke check, controlled street fixtures and 30/60 Hz comparisons. The pose tests read the original uniform GLBs with the texture references omitted in Node, preserving the bones, skin, inverse binds and animation clips. No additional model downloads or new assets are needed.

# Tirana 27 Street Career • City courier

Open `/games/tiranastreets?mode=ai&activity=street-career`. In free roam open **MENU → Jobs & Progress → City courier**. Choose **Nearby** for a Local or Priority job, or **City circuits** for a round trip. Follow the map, leave the vehicle and face the marked stop. Use the context action to collect the orders.

## Nearby jobs

For Local and Priority, the next two stops advance automatically after each handoff. Reopen the journal after pickup to change their order or restore navigation after a manual waypoint.

The nearest of 27 walkable stops is the pickup. Offers rotate with completed or cancelled routes. The quote is fixed when accepted. Local rewards careful handling and Priority puts more of the bonus on time. The timer starts at collection. New losses in player or occupied car health lower parcel condition once per impact. Both deliveries always earn the base fee, even late. Completing both intact and on time builds a streak. Each consecutive success adds $6 to the next perfect route up to $30. Rank increases after two and six completed routes and raises future base fees. Cancelling after pickup ends the streak.

The existing `tirana-streets:street-career:v1` profile stores optional dispatch progress. Resume keeps the route, order, elapsed play time and parcel condition. Pause and story jobs suspend the courier clock. Rewards use local game cash only. Story Preview and Battle Royale do not create courier jobs. The Lana market activity is unchanged.

## Planning a delivery

New Local offers compare both delivery orders on the walking network. Priority offers compare them on the driving network with one-way streets. The shorter order determines the initial distance, fee and deadline. Allow 35 seconds for handling plus one second per 5 walking metres or 9 driving metres. Active jobs saved before the change keep their original fee and deadline.

Select **Walk** or **Drive** to preview both legs. From Skënderbej, visiting Qendër before Parku Rinia takes 397 m on foot and 636 m by car. Choosing Parku Rinia first after collection saves 77 m when driving. Switching transport or swapping the stops leaves the contract terms unchanged.

The HUD shows the amount still available and estimates travel time for all remaining stops using the current transport. The estimate excludes time spent parking and handing over parcels. It disappears while off route or without valid guidance. At the stop, slow down, exit and turn towards the marker to hand over the parcel.

## Arriving at a stop

A package pin appears within 26 m of the active stop. On foot, follow the turn and distance prompts. A green tick means the context action is ready. An orange warning means the handoff is blocked or on a different floor.

When a vehicle covers the exact stop, the pin can move to a clear spot on its edge. The player must still be within 4 m of the original stop, on the same level and facing the handoff. The game checks the interaction again before accepting the parcel. The map, quoted route and payout stay unchanged.

After both deliveries, **Next job** opens the Jobs & Progress menu. The nine-second result shows the amount added to the wallet. The last receipt lists the actual delivery order, time, parcel condition and earned or missed bonuses. It stays in the journal until the next acceptance or session reload. The existing career save retains earnings, rank and streak.

## City circuits

Choose a circuit and compare **Shortest trip** with **Express first** before accepting. The first minimizes the whole trip. The second visits the express address first and minimizes the rest. The map, order, exact distances and estimated times show the tradeoff. Both plans use the same contract price and deadlines. The gold dot marks the express address. The timed part starts on pickup. Bring the signed receipts back to the depot to get paid.

| Circuit | Start and return | Shortest trip | Orders | Express address | Express deadline | Full trip target |
| --- | --- | --- | --- | --- | --- | --- |
| Boulevard | Skënderbej | 1,250 m on foot | 3 | Piramida | 2m 30s | 5m 41s |
| Pazari i Ri | Pazari i Ri | 4,937 m by road | 4 | Lana Lindore | 3m 56s | 11m 14s |
| Across Tirana | Blloku | 6,230 m by road | 5 | Zogu I | 4m 16s | 14m 06s |
| Njësia 2 | Todi Shkurti | 4,114 m by road | 3 | Fatos Xhani | 3m 52s | 9m 19s |
| Don Bosko | Agon Caffe | 6,161 m by road | 4 | Asim Vokshi | 2m 53s | 13m 42s |
| Komuna | Komuna e Parisit | 5,040 m by road | 4 | Kristo Luarasi | 3m 26s | 11m 27s |

In Njësia 2 the shorter route visits Petro Nini Luarasi and Ali Demi before Fatos Xhani. Going to Fatos Xhani first adds 23 m but moves the expected express arrival from 5m 35s to 3m 16s. These are game handoffs near mapped shops. The planner uses the contract travel rates and includes time for each prior handoff. It flags a risky express arrival or return. Real driving time varies with traffic, speed and stops.

You can change transport at any time. After collection, reopen **Jobs & Progress** and tap **Go next** to prioritize an unsigned address. The distance beside it compares the rest of the trip from your last handoff, including the return. The planner finds the shortest order for the remaining stops on the original walking or driving network. Changing stops keeps the price, deadlines and signatures. The map and HUD track your new destination.

At the stop, hand over a parcel on foot. The 3D package stack shows the remaining load. Once the last parcel is signed, the collection desk switches to a receipt counter. A late return still pays the base fee. Finish with undamaged goods, get the express signature before its deadline and return before the full trip target to earn gold. Two goals earn silver. All other completed rounds earn bronze.

Open **Next job** to review the order, signature times and bonus breakdown. Career saves each circuit’s best time, best medal and finish count alongside the existing streak and local street cash. A partially completed round resumes with its chosen order, signatures, parcel condition and elapsed play time. As with Nearby, pausing or playing a story mission freezes the clock.

## Verification

- After changing stops or road data, run `node webapp/scripts/compile-tirana-courier-routes.mjs` from the repository root. Add `--check` to compare all 1,404 directed trips with the bundled distances without writing. The game reads the tables directly when showing offers. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
- Run `node webapp/scripts/compile-career-circuit-maps.mjs` after regenerating distances or changing circuits. Pass `--check` for a read-only comparison of all twelve route previews against the city graph. The previews contain bundled street outlines, route lines and markers. They make no map tile requests.
- `node --test test/tiranaCareerCircuits.test.mjs test/tiranaDistrictDispatch.test.mjs test/tiranaCourierArrival.test.mjs` checks the city routes, curb handoff, blocked approaches, interaction gates, order, payout, saves and pause.
- `npm run test:navigation --prefix webapp -- DispatchBoard DispatchMarker` exercises offers, tracking, order changes, cancellation, receipts, HUD states and marker cleanup.

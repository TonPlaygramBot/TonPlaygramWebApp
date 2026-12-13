# Tirana 27 Street Career • City courier

Open `/games/tiranastreets?mode=ai&activity=street-career`. In free roam open **MENU → Jobs & Progress → City courier**. Choose Local or Priority. Follow the map, leave the vehicle and face the marked stop. Use the context action to collect both orders. The next two stops advance automatically after each handoff. Reopen the journal after pickup to change their order or restore navigation after a manual waypoint.

The nearest of 13 walkable stops is the pickup. Offers rotate with completed or cancelled routes. The quote is fixed when accepted. Local rewards careful handling and Priority puts more of the bonus on time. The timer starts at collection. New losses in player or occupied car health lower parcel condition once per impact. Both deliveries always earn the base fee, even late. Completing both intact and on time builds a streak. Each consecutive success adds $6 to the next perfect route up to $30. Rank increases after two and six completed routes and raises future base fees. Cancelling after pickup ends the streak.

The existing `tirana-streets:street-career:v1` profile stores optional dispatch progress. Resume keeps the route, order, elapsed play time and parcel condition. Pause and story jobs suspend the courier clock. Rewards use local game cash only. Story Preview and Battle Royale do not create courier jobs. The Lana market activity is unchanged.

## Planning a delivery

New Local offers compare both delivery orders on the walking network. Priority offers compare them on the driving network with one-way streets. The shorter order determines the initial distance, fee and deadline. Allow 35 seconds for handling plus one second per 5 walking metres or 9 driving metres. Active jobs saved before the change keep their original fee and deadline.

Select **Walk** or **Drive** to preview both legs. From Skënderbej, visiting Qendër before Parku Rinia takes 397 m on foot and 636 m by car. Choosing Parku Rinia first after collection saves 77 m when driving. Switching transport or swapping the stops leaves the contract terms unchanged.

The HUD shows the amount still available and estimates travel time for all remaining stops using the current transport. The estimate excludes time spent parking and handing over parcels. It disappears while off route or without valid guidance. At the stop, slow down, exit and turn towards the marker to hand over the parcel.

## Arriving at a stop

A package pin appears within 26 m of the active stop. On foot, follow the turn and distance prompts. A green tick means the context action is ready. An orange warning means the handoff is blocked or on a different floor.

When a vehicle covers the exact stop, the pin can move to a clear spot on its edge. The player must still be within 4 m of the original stop, on the same level and facing the handoff. The game checks the interaction again before accepting the parcel. The map, quoted route and payout stay unchanged.

After both deliveries, **Next job** opens the Jobs & Progress menu. The nine-second result shows the amount added to the wallet. The last receipt lists the actual delivery order, time, parcel condition and earned or missed bonuses. It stays in the journal until the next acceptance or session reload. The existing career save retains earnings, rank and streak.

## Verification

- After changing stops or road data, run `node webapp/scripts/compile-tirana-courier-routes.mjs` from the repository root. Add `--check` to compare all 312 directed trips with the bundled distances without writing. The game reads the tables directly when showing offers. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
- `node --test test/tiranaDistrictDispatch.test.mjs test/tiranaCourierArrival.test.mjs` checks the city routes, curb handoff, blocked approaches, interaction gates, order, payout, saves and pause.
- `npm run test:navigation --prefix webapp -- DispatchBoard DispatchMarker` exercises offers, tracking, order changes, cancellation, receipts, HUD states and marker cleanup.

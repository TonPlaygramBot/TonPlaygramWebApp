# Tirana 27 Street Career • City courier

Open `/games/tiranastreets?mode=ai&activity=street-career`. In free roam open **MENU → Jobs & Progress → City courier**. Choose Local or Priority. Follow the map, leave the vehicle and face the marked stop. Use the context action to collect both orders. The next two stops advance automatically after each handoff. Reopen the journal after pickup to change their order or restore navigation after a manual waypoint.

The nearest of 13 walkable stops is the pickup. Offers rotate with completed or cancelled routes. The quote is fixed when accepted. Local rewards careful handling and Priority puts more of the bonus on time. The timer starts at collection. New losses in player or occupied car health lower parcel condition once per impact. Both deliveries always earn the base fee, even late. Completing both intact and on time builds a streak. Each consecutive success adds $6 to the next perfect route up to $30. Rank increases after two and six completed routes and raises future base fees. Cancelling after pickup ends the streak.

The existing `tirana-streets:street-career:v1` profile stores optional dispatch progress. Resume keeps the route, order, elapsed play time and parcel condition. Pause and story jobs suspend the courier clock. Rewards use local game cash only. Story Preview and Battle Royale do not create courier jobs. The Lana market activity is unchanged.

## Planning a delivery

New Local offers compare both delivery orders on the walking network. Priority offers compare them on the driving network with one-way streets. The shorter order determines the initial distance, fee and deadline. Allow 35 seconds for handling plus one second per 5 walking metres or 9 driving metres. Active jobs saved before the change keep their original fee and deadline.

Select **Walk** or **Drive** to preview both legs. From Skënderbej, visiting Qendër before Parku Rinia takes 397 m on foot and 636 m by car. Choosing Parku Rinia first after collection saves 77 m when driving. Switching transport or swapping the stops leaves the contract terms unchanged.

The HUD shows the amount still available and estimates travel time for all remaining stops using the current transport. The estimate excludes time spent parking and handing over parcels. It disappears while off route or without valid guidance. At the stop, slow down, exit and turn towards the marker to hand over the parcel.

## Verification

- After changing stops or road data, run `node webapp/scripts/compile-tirana-courier-routes.mjs` from the repository root. Add `--check` to compare all 312 directed trips with the bundled distances without writing. The game reads the tables directly when showing offers. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
- `node --test test/tiranaDistrictDispatch.test.mjs` checks reachable stops on the city walking graph, interaction gates, route order, payout, saves, pause and isolation.
- `npm run test:navigation --prefix webapp -- DispatchBoard` exercises the React offer, tracking, route change, cancellation and HUD states.

# Tirana 27 Street Career • City courier

Open `/games/tiranastreets?mode=ai&activity=street-career`. In free roam open **MENU → Jobs & Progress → City courier**. Choose Local or Priority. Follow the map, leave the vehicle and face the marked stop. Use the context action to collect both orders. The next two stops advance automatically after each handoff. Reopen the journal after pickup to change their order or restore navigation after a manual waypoint.

The nearest of 13 walkable stops is the pickup. Offers rotate with completed or cancelled routes. The quote is fixed when accepted. Local rewards careful handling and Priority puts more of the bonus on time. The timer starts at collection. New losses in player or occupied car health lower parcel condition once per impact. Both deliveries always earn the base fee, even late. Completing both intact and on time builds a streak. Each consecutive success adds $6 to the next perfect route up to $30. Rank increases after two and six completed routes and raises future base fees. Cancelling after pickup ends the streak.

The existing `tirana-streets:street-career:v1` profile stores optional dispatch progress. Resume keeps the route, order, elapsed play time and parcel condition. Pause and story jobs suspend the courier clock. Rewards use local game cash only. Story Preview and Battle Royale do not create courier jobs. The Lana market activity is unchanged.

## Verification

- `node --test test/tiranaDistrictDispatch.test.mjs` checks reachable stops on the city walking graph, interaction gates, route order, payout, saves, pause and isolation.
- `npm run test:navigation --prefix webapp -- DispatchBoard` exercises the React offer, tracking, route change, cancellation and HUD states.

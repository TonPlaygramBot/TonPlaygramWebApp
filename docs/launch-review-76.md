# Launch review · 14 December 2026

This review uses local test users and the development tree. It does not
certify a store release, a live token sale or real-money transactions.

## What was exercised

- All 15 game cards were rendered and checked against the router and local
  artwork. Shooting Range remains available in Games. Its rewards card and
  return links no longer send players to Earn.
- [Other games](game-lobby-launch-checks.md) covers 13 lobbies, two portrait
  widths, invite handling and local multiplayer starts. A successful start
  does not establish that a full paid match settles correctly.
- [Career](tirana-living-city-and-weapon-store.md) uses the current wallet.
  The test server and MongoDB recorded one receipt for eight simultaneous
  submissions of one order. The separate browser fixture used a simulated
  balance and canceled checkout on four screen sizes.
- Racing uses Turi and the selected outfit. Grip tests cover both steering
  directions. The mobile layout was exercised with touch emulation. The
  arcade item consumes one press, respects the shield, reduces condition
  and plays a recoverable roll on an unprotected hit. Reduced motion
  suppresses the roll. The presentation uses the race clock.
- Both games share the [bank services](tirana-bank-services.md),
  [eastern districts](tirana-east-district-review.md),
  [Bar West](tirana-bar-west.md) and [Rogner and civic frontage](tirana-rogner-civic-review.md)
  work. Unverified footprints, dates and sightlines remain documented in
  the source notes. Matching street endpoints do not establish facade accuracy.

## Repeat the focused checks

Run from the repository root after installing the project dependencies.
MongoDB-backed tests require a local MongoDB binary or the standard
mongodb-memory-server download. Set MONGOMS_SYSTEM_BINARY to use a local copy.

```sh
node --test --test-isolation=none bot/tests/careerStore.test.js
node --test --test-isolation=none test/tirana{StoreBalanceApi,NovemberArsenalWallet,StoryReturnPreview,CareerStorage,CareerPack}.test.mjs test/racing{Items,KartDynamics,RoadFeel,SteeringControl,RampContact,RacecraftTactics,ManualDrive,TouchControls,LocalBattleRivals}.test.mjs
cd webapp
node_modules/.bin/vitest run src/games/tiranastreets-november/{weaponStoreApi.test.ts,street-career/StreetArsenal.navigation.test.tsx} --maxWorkers=1 --minWorkers=1
npm run test:navigation -- launchChecklist.navigation rangeChallenge.navigation retiredGames TiranaStreetsLobbyNovember ReleaseReadiness KartControls.navigation DrivingPresentation.navigation RaceVisualMotion.navigation BankServices BoulevardFronts barWest EastStreetReview StudentResidences --minWorkers=1 --maxWorkers=1
node_modules/.bin/tsc -p tsconfig.street-career.json
node_modules/.bin/tsc -p tsconfig.kart.json
node_modules/.bin/tsc -p tsconfig.neighbourhood.json
```

## Release checks still outstanding

1. Review the TPG prices for refills, test Telegram and Google in staging,
   exercise account changes, interrupted delivery, mobile storage and the
   receipt image path with native libraries installed.
2. Run the full web build and public-asset packaging on a runner with
   sufficient disk. The local production compilation used the Vite API
   with writes disabled. No payout, public deployment or live wallet
   purchase was made.
3. Follow the [Android release guide](../webapp/android/RELEASE.md) to verify
   the hosted manifest, signed APK, install and update. Test game sessions,
   frame time, network loss and lifecycle transitions on physical phones.
4. Keep the [presale](tpg-presale-readiness.md) informational until a reviewed
   offering and verified contract details are available.

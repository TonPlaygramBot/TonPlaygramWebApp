# TonPlayGram launch checks

## Where to look

| Page | Expected behaviour |
| --- | --- |
| Home | Check the game favourites, presale information, welcome campaign and wallet links. The saved GRAM address and live TON Connect session have distinct labels. |
| /presale | Public status, five grouped checks and official channels. Unavailable or unfamiliar responses keep purchases disabled. |
| /airdrop | Opens /earn#airdrop. Only a valid server response for a signed account can display a claim. |
| /wallet?mode=send | The form shows the debit and net payment before confirmation. A dropped response never triggers an automatic second transfer. |
| /wallet?mode=receive | Opens the account number and QR code for receiving in-app TPG. |
| /#app-download | Use Games in the bottom bar and follow the download link back to Home. Browser storage and the optional signed Android download are distinct. A native installation never advertises its own APK. |

Telegram Home launches accept the navigation values account, earn, airdrop,
presale and download. The server verifies the identity used for a claim.
A start parameter cannot approve a payment, select a wallet or grant rewards.

## Repeatable local checks

Install the existing root, bot and webapp dependencies with Node 22 or 24.
The server tests use a disposable MongoDB instance on loopback, signed test
identities and stubbed delivery. An existing compatible mongod can be selected
with MONGOMS_SYSTEM_BINARY. Keep secrets out of test sessions.

```sh
npm run test:launch
npm test -- --runInBand --runTestsByPath test/apiBuildEnvironment.test.js test/apiGoogleHeaderFallback.test.js test/telegramAccountIsolation.test.js
npm run build --prefix webapp
npm run test:launch:browser -- webapp/dist /tmp/tpg-mobile-check
```

The browser script uses Playwright Chromium. Set CHROMIUM_PATH for a system
Chromium binary. It intercepts service calls, blocks external traffic, simulates
the open campaign with a dummy signed-in profile and uses three portrait layouts.
All dates and account balances in these screenshots are fixtures. Screens with
the test- prefix demonstrate a simulated claim and wallet. No transfer is sent.
The script does not exercise live authentication, updates, native hardware,
game media delivery or production settlement.

The presale checks appear in a separate list below the status card. The
browser run waits for all five pending reviews and uses the visible Back to
Home link. Wallet cards extend into the page gutters by design. Check their
edges and controls against the viewport, including the narrow 360 px layout.

## Decisions before distribution

1. [Review presale evidence](tpg-presale-readiness.md). Seven document IDs must
   be reconciled. The evidence tool cannot activate sales.
2. [Review the campaign rules](tpg-welcome-airdrop.md) including total exposure
   and controls for multiple accounts. Deploy the API before the UI. Confirm
   public status, verify the correct account, repeat the same claim and compare
   the receipt with the ledger using staging accounts only.
3. [Verify the Android launcher](../webapp/android/RELEASE.md). Compare the
   public media manifest and validate the signed artifact. Only advertise an
   approved HTTPS artifact with its exact SHA-256. Keep debug packages separate.
4. Test sign-in, return from Telegram, account change, the Back button, lost
   connection, browser storage and a game with streamed media on a real device.
   Verify the [store scope](mobile-store-release-scope.md) before distribution.

# Game gifts

## Sending from a match

Open the gift menu. Pick a token, then tap a seat showing **Send · [price] TPG**. The seat button confirms the spend. A computer seat shows **Cheer · Free** and plays a local reaction. No account, collectible, reward or balance entry is created for a computer. Use **Account ID** for someone outside the table. Entering an ID takes an extra step.

When the server confirms delivery, the token travels to the recipient's avatar. The curve follows a moving avatar. A short receipt replaces the motion if the avatar is off screen or reduced motion is enabled. If another account takes that seat while the payment is pending, the menu keeps the original recipient's receipt. Changing the search clears the selection.

The game has priority in the menu. All 86 catalog IDs have game titles and artwork across 16 families. Search also matches the original name on the receipt. Prices, original receipt icons and the optional original 3D viewer remain tied to the existing catalog.

In your collection or the shop, open a gift and choose **Game 3D** to inspect its game piece. Drag to rotate, pinch to zoom or tap **Reset view**. **Original** still shows the original collectible. The menu starts with the icon so opening it does not start a 3D renderer. If WebGL is unavailable, the artwork stays available.

## Game artwork

The picker, delivery animation and collection crop square previews from the same artwork. Each game loads one local WebP strip of five or six transparent 192 px frames. These are offline renders of the project's own Three.js models. The order of the IDs in `GAME_SETS` determines the frame, independently of the price sort. A device without WebGL can still display the render. A failed image request falls back to the local SVG.

Regenerate the strips after changing geometry, color or ID order. With Playwright Chromium and the root and webapp dependencies installed, run `node webapp/scripts/render-game-gifts.mjs` from the repository root. Set `CHROMIUM_PATH` to use a local Chromium executable. Add one family name, for example `cards`, to regenerate just that strip. Commit the updated files in `webapp/public/assets/gifts/game/` alongside the code. Production builds do not run the generator.

Use **Try tool** to test a design inside the picker before sending. This trial never charges the account or changes the equipped tool.

## Using a gift

From the match gift menu, tap **My tools**, then tap an owned design to equip it or **Remove** to turn it off. Equipping is free. Copies of the same design share one row, with the equipped copy preferred. The account collection still lists each copy separately and lets you select one with **Equip for games**. One tool is active per account on this device, including in future matches.

- **Touch ring** marks contact points.
- **Drag trail** traces recent pointer movement during a swipe.
- **Hold timer** measures how long a control stays pressed.

The game route checks that the selected inventory ID still belongs to the active account. The tool listens passively and ignores form fields and dialogs. There are no changes to aiming, odds, damage, scoring, inputs or physics. Leaving the game releases the overlay. Removing a tool keeps its token.

## Converting to TPG

Choose **Convert gift** and check the recorded purchase price, the fee and the amount to receive. Confirming consumes the selected inventory entry. A 200 TPG gift credits 180 TPG. The fee is 10% rounded per gift. A batch has the same value as redeeming each item separately. Device-only souvenirs remain separate. The conversion affects the in-app inventory and TPG ledger. It does not perform an on-chain transfer or burn.

## Operations

- The existing signed Telegram or Google identity must own the sender account. Peer delivery also needs a registered recipient. The server resolves prices from the catalog. Redemption uses the stored price.
- A purchase UUID identifies the sender's request. A lost response must be reconciled against balance and history before creating another purchase. The web client disables automatic retries on charges and burns.
- Peer delivery, transfers and optional external minting require transaction-capable MongoDB (replica set or sharded cluster). Default self-purchases and redemptions also work on a standalone server.
- When NFT_API_BASE_URL is configured, the provider must support the supplied idempotency key to deduplicate requests across retries. Its side effects are external to the MongoDB transaction. Reconcile a provider-side success with an unconfirmed database write before retrying.
- The default token reference is a local identifier. Only the original receipt and price are used for existing inventory. Prior transactions are unchanged.

## Checks

Run from the repository root with MongoDB binaries available for the isolated test fixtures.

```sh
node --experimental-test-module-mocks --test bot/tests/accountGifts.test.js bot/tests/accountIdentitySecurity.test.js
node --test test/giftCatalog.node.mjs test/giftArtworkAssets.node.mjs test/gameGiftThumbnails.node.mjs test/dominoRoyalLifecycle.node.mjs test/snakeGiftAudio.node.mjs test/chessGiftAudio.node.mjs
npm run test:navigation --prefix webapp -- QuickGifts GiftFlight GameSculpture GiftIcon.navigation Nfts.navigation WalletBalance gameTextChat --maxWorkers=1
```

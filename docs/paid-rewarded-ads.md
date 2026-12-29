# TonPlayGram sponsored ads: staged Monetag adapter (disabled by default)

Publisher signup subsequently completed on December 29, 2026. TonPlaygramBot is registered as Mini App 3645972, main zone 12595706. Its dashboard explicitly issued https://libtl.com/sdk.js and the Rewarded Interstitial main zone is also the format's sub-zone, per the official Macro Reference. This is a staged integration, not provider moderation or live earnings. No SDK load or grant is enabled until all gates pass. It cannot load an ad, reserve an attempt or award TPG until explicitly configured and reviewed. No account creation, provider contract acceptance, advertising spend, wallet setup, production balance adjustment, on-chain reward, or withdrawal is performed by this change.

## Why this provider

The existing Earn daily video modal credits after a client timer. The legacy AdsGram recipient is disabled and must not be reused. AdsGram has rewarded videos and a callback documented with the Telegram user identifier, but the reviewed documentation does not establish a unique paid-view receipt for each claim. Monetag's [rewarded interstitial](https://docs.monetag.com/docs/ad-integration/rewarded-interstitial/) and [server postbacks](https://docs.monetag.com/docs/postbacks/) provide a per-show opaque identifier, payment classification and estimated price. This format does not guarantee video-only inventory. Confirm eligible creative types, project eligibility, privacy/age requirements and the use of internal TPG as a rewarded benefit with the publisher before using a production zone.

## Activation prerequisites

1. Verify or create the publisher account following owner authorization. Use a dedicated Rewarded Interstitial zone (not popup or automatically displayed interstitial). Obtain the real main zone ID, rewarded sub-zone ID and SDK tag. The exact URL was issued by the publisher dashboard; the npm package host is not substituted. Review the external live script policy exception for this single URL and the SDK's data access before activation. Never paste an unreviewed script URL into config.
2. Confirm the whole Mini App is approved. Request appropriate ad categories, including excluding sensitive age-restricted categories as necessary. Review applicable privacy, age assurance, consent, crypto/gaming rules; the staged self-declaration/consent UI does not establish legal eligibility. Review the updated privacy notice and account terms. Use genuine optional ads; no incentives for clicks, fake views, automated traffic or forced ads.
3. Use a strong random URL-safe secret (at least 43 characters), held only by the server and provider's private postback configuration. No real secrets in code, client, screenshots or documentation. Review edge and application log redaction before activating a query-secret postback. Configure:

    TPG_PAID_ADS_ENABLED=false
    TPG_PAID_ADS_POLICY_APPROVED=false
    TPG_PAID_ADS_LEDGER_VERIFIED=false
    TPG_PAID_ADS_SDK_REVIEWED=false
    TPG_PAID_ADS_SETTLE_PENDING=false
    TPG_PAID_ADS_REWARD=<approved internal TPG per impression, 1–50>
    MONETAG_REWARDED_ZONE_ID=12595706
    MONETAG_REWARDED_SUBZONE_ID=12595706
    MONETAG_REWARDED_SDK_URL=https://libtl.com/sdk.js
    MONETAG_REWARDED_POSTBACK_SECRET=<private random secret>
    TPG_PAID_ADS_REPORT_SECRET=<different private random secret>

Set payment/withdrawal information only in the publisher account; do not use historical unverified payment recipients. No wallet address is needed by the SDK or reward route.

The provider callback URL template, with a real postback secret only in the private dashboard:

    https://tonplaygram-bot.onrender.com/api/ads/paid/postback?secret=<PRIVATE_SECRET>&ymid={ymid}&zone_id={zone_id}&sub_zone_id={sub_zone_id}&event_type={event_type}&reward_event_type={reward_event_type}&telegram_id={telegram_id}&request_var={request_var}&estimated_price={estimated_price}

Use the dashboard test/isolated staging configuration first. Check the placement, secret, impression-only logic and retries with synthetic data; never generate paid traffic from automated test views.

4. Only after the provider and checks pass, verify legacy mining claim and all concurrent ledger mutation paths against the paid-ad atomic update, including a claim at the same time as a credit. Mining expiry now uses a session guard and does not reset pending task/ad credits; Claim transfers the freshly read pending amount with an atomic compare-and-update, and ordinary Earn additions use atomic increments. Confirm the real Mongo tests pass and audit all remaining balance writers and authorized wallet entry points before marking TPG_PAID_ADS_LEDGER_VERIFIED=true. Then set the enable, SDK review and policy flags to true in a separately approved release. Do not claim a full video completed: Monetag's authenticated valued impression is emitted when a creative starts rendering, even though the SDK promise can resolve later. Rewarded Interstitial may contain non-video creative. Confirm that the application content, including its action games, and the actual TPG reward model are accepted by Monetag's moderation process; a created zone is not approval. Both absent/false and invalid configuration are fail-closed. The existing daily video endpoint rejects unverified claims while paid mode is on. For routine shutdown, explicitly set TPG_PAID_ADS_SETTLE_PENDING=true and TPG_PAID_ADS_ENABLED=false to honor outstanding verified receipts without issuing new tickets; keep the approved zone and secret until the 48-hour claim window ends. Set both start/settlement flags to false for a fraud emergency. The old daily fallback is retained while paid mode is closed; the separate hourly quest and spin mechanics are unchanged and are not counted as paid ads.

## Automatic flow

- Signed Telegram credentials identify an existing non-banned account; body IDs and client timers cannot award TPG. Users explicitly opt in and confirm eligibility before any provider SDK load.
- Reserve one of three attempts per UTC day. The server creates a unique 128-bit show ID, retains the approved reward and binds it to the zone, sub-zone and owner. Retried requests reuse the same receipt. Failed/unpaid attempts can consume a daily slot; the UI tells users this.
- The browser displays one ad on a voluntary button press using the show ID. It neither pays nor requests payment when its timer/promise resolves.
- The provider's secret-bearing server callback must match the approved zone, format, placement and receipt. Only a positive, paid impression can credit, even if the browser closes. A single atomic Mongo update records the idempotent receipt and increments existing minedTPC. The ad receipt itself records pending earnings; no pending wallet history entry is created because the legacy balance resolver sums transaction amounts regardless of status. Claim moves pending TPG into spendable balance and appends the delivered aggregate transaction atomically. No automatic cash or crypto withdrawal.
- Provider clicks, empty feed, invalid/unpaid events, duplicate receipts, mismatched account claims and closed configuration never credit. A missing provider event remains pending until the receipt expires (48 hours); retries cannot cause more than one reward. Recent receipts are retained up to 45 days (cleanup on next attempt). Use the internal reward ledger as the receipt source, not estimated revenue as settled money.

## Automatic reporting

A private GET /api/ads/paid/report?day=YYYY-MM-DD endpoint accepts an independent Bearer report secret. It returns aggregate credited, pending, rejected, total TPG and estimated USD for that UTC day. No user identifiers, secrets, or individual transactions returned. Compare estimates to the provider balance; estimates are not paid revenue. Schedule daily reporting after production account and actual provider receipts exist. Do not auto-withdraw from the publisher wallet.

## Test

Run node --test bot/tests/paidRewardedAds.test.js using a disposable MongoDB instance and signed synthetic Telegram sessions. The test covers invalid configuration, missing signed identity, consent, original account binding, concurrent attempt cap, callback mismatch, non-paid impression, replay/concurrency, private report, concurrent claim/credit, duplicate expiry and closure. The separate miningPendingLedger.mock.test.js exercises the Mongoose model and deliberately injected race using simulated persistence; it is not a replacement for real Mongo validation. It must pass without touching the production DB before deployment. Test true Telegram Android/S25 and iOS WebView after provider approval of an isolated test zone; do not confuse synthetic tests with monetized views, a payout, live approval or app-store compliance.


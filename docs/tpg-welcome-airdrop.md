# TPG welcome airdrop

The campaign ships **closed**. It credits the existing in-app TPG balance. It never requests a deposit, a wallet signature, a presale purchase or an on-chain transfer.

## Proposed rules for approval

- A verified Telegram or Google account created during the campaign can claim **5,000 TPG** once. The server uses its own account creation time. The start is inclusive and the end is exclusive.
- The account can claim **one additional 5,000 TPG** after a different eligible friend joins via its invite and claims their own signup reward. Both must sign up and claim during the window. Sending a link alone earns nothing. One account can earn at most 10,000 TPG in this campaign.
- A friend must use the invite before claiming signup. The first accepted referrer is retained. The inviter must already exist when the friend joins. A banned account cannot claim or qualify an inviter.
- An earlier referral record alone cannot qualify an inviter. If the joining account already has a legacy referral credit and no verified campaign invite, the server declines a duplicate signup credit.
- During the open window, the existing Telegram referral API records eligible joins without automatically paying either wallet. Its mining-rate bonus remains separate. Outside the window, the existing 5,000 TPG referral scheme still applies to non-campaign joins. The API always requires the joining Telegram user's signed credentials.
- Campaign receipts persist per account even after closure and wallet history cleanup. Reopening or moving the dates does not create a new round.

These are proposed eligibility rules. Review the dates, liability across all eligible accounts, fraud controls and support process before enabling. The per-account ceiling does not impose a global budget or prevent someone from registering multiple distinct accounts.

## Server setup

Leave the following settings absent or disabled until approval. Configure the bot and API together. No client environment setting opens the campaign.

| Setting | Required behavior |
| --- | --- |
| `TPG_WELCOME_AIRDROP_ENABLED` | Only the exact value `true` enables the window. |
| `TPG_WELCOME_AIRDROP_START_AT` | Inclusive UTC instant in `YYYY-MM-DDTHH:mm:ssZ` or `YYYY-MM-DDTHH:mm:ss.sssZ` form. |
| `TPG_WELCOME_AIRDROP_END_AT` | Exclusive UTC instant in the same format, later than the start. |

Missing, reversed or invalid dates keep claims closed. Set a future start and keep the same values on all instances. Use the existing Telegram bot token, Google sign-in audiences and persistent MongoDB connection. Confirm the bot accepts public `/start` links and the client uses its correct public username. Check MongoDB indexes for `welcomeInviterId` (sparse), `welcomeInviteCode` (unique sparse) and `transactions.transactionId` (unique sparse). Do not use administrative grants for this flow.

## API and retries

- `GET /api/airdrop/welcome` returns public dates, amounts and status (`closed`, `scheduled`, `open`, `ended`). Anonymous reads have no account or invite code. Signed reads also report each reward as `locked`, `ready`, `claimed` or `ineligible`.
- Send `X-Telegram-Init-Data` or `X-Google-Id-Token` for signed reads and claims. Pass the selected `X-Tpc-Account-Id` for consistency. That header cannot authorize a request. Invalid credentials fail instead of silently switching accounts.
- `POST /api/airdrop/welcome/claim` accepts only `{"accountId":"<selected account>","reward":"signup"}` or the same body with `"referral"`. A successful response includes the refreshed status, `balanceTPG` and `alreadyClaimed`.
- After signup, eligible inviters receive a private opaque `referralCode` for `https://t.me/<bot>?start=<code>`. It works through Telegram's bot start and the signed `POST /api/referral/claim` flow. It expires when the window closes. Never substitute a Google subject, Telegram ID or wallet address into a campaign link.
- MongoDB updates the receipt timestamp, unique ledger entry and balance together on the owning account. If a connection drops, reload status and retry the same reward. A successful replay returns `alreadyClaimed: true` and does not credit again. A busy wallet or unavailable database can return HTTP 503. Never compensate an uncertain request with a manual payment.

## Release checks

Run `node --test bot/tests/welcomeAirdrop.test.js` with the bot dependencies installed and a compatible local MongoDB test binary. This suite uses an isolated database, signed test Telegram sessions, a simulated Google verifier and mocked Telegram notifications. It does not validate real provider credentials or production configuration.

Before activation, use a staging database and test identities. Confirm anonymous status, pre-window rejection, an eligible signup, a Telegram invite from both account types, the second user's signup, the inviter's single bonus, retries and closure. Confirm the balance and exactly one `welcome-signup` and one `welcome-referral` ledger entry for the qualifying inviter.

To pause claims, disable `TPG_WELCOME_AIRDROP_ENABLED` across all instances and verify `closed` on the public endpoint. Retain claim timestamps and ledger entries during rollback. This setting controls the welcome campaign only. Review legacy referrals and unrelated admin grants separately.

# Welcome Bonus existing-user operator preflight

Use only against a staging database or approved replica with a dedicated Mongo user having read permissions only. The command runs a snapshot and outputs aggregate counts only. It is not called on boot or by a public endpoint, cannot credit balances, and does not mark the campaign live.

Set `WELCOME_PREFLIGHT_READONLY_MONGO_URI` and `WELCOME_PREFLIGHT_DB` through the private operator environment; do not paste the URI into chat or a command argument. Supply the reviewed UTC `WELCOME_BONUS_STARTS_AT` and full integer `WELCOME_PREFLIGHT_CAP_TPG`; the optional `WELCOME_PREFLIGHT_MAX_ROWS` defaults to 2,000 and stops at 10,000. Run `npm --prefix bot run welcome:preview-existing`. One snapshot is required; each database command gets at most five seconds of server execution and no more than the remaining 25-second scan budget. Incomplete pages are discarded. Network or driver delays can still cause the command to return later.

- `scanned`: pre-start rows inspected in the snapshot; `excluded` includes incomplete, banned/system and signup-proof rows.
- `eligible`: complete, previously unpaid pre-start accounts with a valid balance. `alreadyCredited` recognizes campaign receipts and older exact ledger entries; `balanceReview` covers balances that must not be credited as-is.
- `existingBaseTPG` covers only those rows at 5,000 TPG each. It does not reserve funds or account for new signups and referral rewards. `remainingTPG` is calculated against the existing campaign ledger and the proposed cap. The command never creates a missing ledger.
- Exit 0 means the scanned existing cohort is complete, has no balance-review rows and fits the supplied cap. It does not mean the campaign is ready. Exit 2 means a partial scan or an unresolved budget/balance issue. Exit 1 means the read, account access or configuration did not work. Partial counts cannot be used as payout totals. On large cohorts, get a reviewed, offline aggregate snapshot method instead of raising the endpoint limit.

Never approve rewards based only on this report. Verify signed onboarding/Telegram invite in staging, determine the policy for real legacy/precreated accounts, complete Google onboarding, verify concurrent wallet writers and cap both signup and referral liabilities separately. No production-account test is implied.

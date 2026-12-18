# TPG presale readiness

The presale is closed. The Home status card at `/#tpg-presale` and the shared
`/presale` page explain the current status. Home and Tokenomics link to the
page. It includes the existing official channels, the roadmap and TPG utility
information. In-app rewards do not reserve a presale allocation.

This is an informational feature. There is no purchase form, trading contract,
payment address, sale countdown, wallet signature request or presale flag.
A link, query parameter, stored preference or wallet connection cannot enable
a sale. The Android launcher and store approval processes are independent of
the token launch.

## Outstanding work before any change in status

- Obtain documented legal, security and economic review for the proposed
  network, entity, territories, age and eligibility rules and consumer terms.
- Confirm and independently review contract code, supply controls, network,
  deployment identity and the verified public address. Reconcile the terms
  with the roadmap, FAQ, support and official announcements.
- Disclose any price, allocation, limits, timing, delivery, vesting, refund
  conditions and risks before asking anyone to participate.
- Review authenticated eligibility, double-credit protection, settlement,
  reconciliation and emergency suspension with test infrastructure before
  introducing any real-value flow. Keep the [mobile store restrictions](mobile-store-release-scope.md)
  in effect wherever applicable.

Run `npm --prefix webapp run test:navigation -- ReleaseReadiness` to check
the closed state, untrusted query parameters and channel links.

## Public status

`GET /api/presale/status` returns version 1, `status: "closed"`,
`purchasesEnabled: false` and five pending checks. It needs no wallet or
database connection. The server uses `Cache-Control: no-store`. Only GET and
HEAD are supported. Clients must keep purchases disabled if the response is
missing, invalid or unfamiliar. No evidence file, address or personal data is
part of the response. The offline checks below cannot change this endpoint.

## Offline evidence check

Run from the repository root with Node 22 or 24. Without a manifest, the
command lists all missing items and exits with code 1. It never contacts a
payment provider, blockchain or database.

```sh
node bot/scripts/presalePreflight.js
node --test bot/tests/presale.test.js
```

Collect reviewed documents outside the repository and web root in a private
directory. Keep the manifest under independent review alongside the decisions
it references. Never put signing material, personal records or credentials in
this directory. Use the following IDs when assembling the packet.

| Status check | Document IDs | Review evidence to collect |
| --- | --- | --- |
| reviews | legal, security, economics, platform | Dated decisions covering sale scope, security findings, token economics and permitted payment channels |
| eligibility | eligibility | Approved territories, age rules, restrictions and results of testing eligibility enforcement |
| contract | contract | Independently verified network, deployment identity, code hash, supply and admin controls |
| terms | terms, customerRights | Approved disclosures plus an explicit assessment of immediate WebApp credit and any rights to a later on-chain distribution |
| settlement | settlement | Test results for reconciliation, duplicate credits, interruption and emergency suspension |

The `platform` record must identify each proposed entry point (ordinary web,
Telegram Mini App and native mobile where applicable), payment rail and
affected territory. Document decisions for each channel; do not infer permission
to cross-link or redirect from another surface. [Telegram's rules for digital
goods and services](https://core.telegram.org/bots/payments-stars) require
Stars for those sales inside Telegram. A connected GRAM wallet, a WebApp
credit or an external website does not establish Telegram approval.

The `customerRights` record needs a dated review of the actual Home, FAQ,
roadmap, announcements, offer and refund wording. State what a proposed GRAM
payment would credit immediately to the authenticated WebApp account, and
separately whether and on what terms a buyer would obtain any entitlement to
a future on-chain distribution. Keep Stars, WebApp reward points, and any
later blockchain tokens distinct; do not present a future distribution as an
existing right or guarantee unless the applicable terms and formal reviews
support it. Keep customer-facing status closed while any decision is pending.

Version-1 packets do not need a format migration. Rerun `--template` to see
the current IDs; a packet without either new record reports them as missing.
Do not write a blank approval record to make a preflight pass.

The [offline TON contract notes](../tools/ton/README.md) record an uncapped
minter and mutable admin permissions. Local contract tests alone cannot
establish the deployed identity or confirm approval of these controls.

Create a fresh template once. For example, in a private directory under your
home folder on Linux, the following commands avoid replacing an existing
manifest and show how to calculate the digest of a reviewed file.

```sh
packet="$HOME/private-presale"
mkdir -p -m 700 "$packet"
(set -C && node bot/scripts/presalePreflight.js --template > "$packet/manifest.json")
sha256sum "$packet/legal.pdf"
```

Replace each `null` with an object containing `file` and `sha256`. For example,
replace the placeholder below with the 64 hexadecimal characters for the
approved copy. Use ordinary nonempty files directly beside the manifest.

```json
{ "file": "legal.pdf", "sha256": "<digest of the reviewed file>" }
```

```sh
node bot/scripts/presalePreflight.js "$packet/manifest.json"
```

Exit code 0 on verification means every listed file matches its recorded
digest. Code 1 means at least one item is absent, invalid, unreadable or has
changed. Code 2 means the command or manifest is invalid. The report omits
paths and contents. A matching digest checks file integrity only. Reviewers
must still verify who authorized each decision, its scope and whether it
remains applicable. The presale stays closed even when all digests match.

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

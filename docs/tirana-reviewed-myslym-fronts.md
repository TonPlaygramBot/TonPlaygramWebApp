# Reviewed corner of Rruga Myslym Shyri

The shared full street-life layer now supplies two shallow 3D façades on
opposite sides of the street near the Çam market junction. These are
individual exterior interpretations, not imagery wrapped onto buildings or
businesses taken from the aggregate arterial candidate ledger.

| Front | Source and observed design | Existing mapped wall |
| --- | --- | --- |
| Burger Heaven | [Merchant's Myslym Shyri branch and exterior](https://burgerheaven.al/sq/myslym-shyri/), site publishes November 2026 prices; actual photo capture date unspecified. Near-black fascia, warm gold letters, dark metal window frames, warm glazing. No logo copied. | [OSM way 405505337](https://www.openstreetmap.org/way/405505337), long south-facing wall |
| Beautyline | [Merchant's current storefront list](https://beautyline.al/), branch opposite the Çam entrance, and its linked [shop listing and exterior](https://maps.app.goo.gl/gGZUb6F1CxLbXZTr9). [Street View public contributor frame](https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDz6r7RrwE) shows red fascia and full-height glazing (December 2023 capture; June 2024 posting label). | [OSM way 405309570](https://www.openstreetmap.org/way/405309570), north-facing street wall; retains the existing Syri Kalter model on the cross-facing side |

Host outlines and roads are reused unchanged (© OpenStreetMap contributors,
ODbL 1.0). Width, entrance details and wall position are approximate,
not surveyed or an assertion that the 2023 storefront is unchanged.
The existing path, drivable lanes and race ribbon outrank both models.
Current runtime doesn't use third-party pictures, fonts, logos, or new
texture requests for these façades. Each uses existing instanced geometry
and sign atlas, 11/12 parts and one label per storefront. Authored and
mapped storefronts win on any newly occupied same wall; synthetic generic
signs don't duplicate these two hosts.

Verification: seven focused geometry, source-owner and clearance assertions
against the exact shared central OSM world and pinned registry rows; both
positions also matched a local expanded-world fixture. Modified TS passed
esbuild transform. Full Node test command on the draft checkout:
`node --test test/tiranaReviewedMyslymFronts.test.mjs`. This is not a
full production-like WebGL render or mobile test.

Not included: Lej & Laj's active branch is supported by public listing and
the AAPSK context, but the current entrance and terrace are not established.
Margott Garden already has a separate existing furniture layer in this
corridor. No guessed western or eastern frontage extension.

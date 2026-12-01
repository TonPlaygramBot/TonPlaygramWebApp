# Tirana: citywide named storefronts
The pipeline covers the **playable geographic extent**, not every current
business in metropolitan Tirana. The input is the pinned ODbL OpenStreetMap
archive in `assets-source/tirana-urban`; reproduce via
`node webapp/scripts/build-tirana-commercial-frontages.mjs assets-source/tirana-urban`.
The script validates the full archive SHA-256 before use. Derivative data
and per-category coverage live beside `StreetLifeLayer`. Original fascia
typography and visual archetypes are **not** photographed actual façades, live
occupancy, advertising contracts or reproductions of current promotions.
Retain the game's OpenStreetMap attribution.

The importer audits 6,306 categorized source POIs, of which 4,883 are named.
Of those named records, 2,226 already have identities in existing registries,
730 can be awarded new façade slots, and 1,927 are not added: no defensible
host, no road-facing/clear frontage, or probable duplication. There are
1,423 unnamed source records, which cannot provide a business name.
The new sites span 66 different 500 m cells. These are registry/placement
counts, not numbers of actually open stores or screenshots.

The shared Streets/Racing layer draws only nearby models. Existing editorial
signs, businesses, civic façades and historic billboards retain ownership.
The import reserves existing façade positions, rejects ambiguous host building
matches and underground/unconfirmed upper-floor entrances, checks accessible
street approaches and road clearance, and assigns non-overlapping wall slots
to separate stores in the same building. It adds no collision, physics,
progression, economy or multiplayer changes. The racing renderer applies
its existing track exclusion. Cafés and other new types use shallow façade
geometry, never new awnings near traffic or invented business logos.

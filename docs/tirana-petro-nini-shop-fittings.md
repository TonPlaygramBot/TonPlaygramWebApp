# Shop entrances on Rruga Petro Nini Luarasi

The shared street and racing layer keeps the existing Big Market facade at
(912.29, 203.77) west of the entrance to Njësia Administrative Nr. 2 at
(957.85, 187.93). These are coordinates in the local game map.

## Evidence and scope

- [Big London branch](https://bigmarket.al/markets/20) and [Century 21 West office](https://www.century21albania.com/en/office/century%2021%20west.html) are address references from the [22 September 2026 project review](tirana-tabakeve-quarter.md). This pass reused that research.
- The existing [Big London reference](https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj9oG-UA&heading=10&pitch=8) guided the earlier model. Its capture date is unconfirmed. The retained layout includes white display surrounds, silver frames, red and blue bands and the two separate signs. The glazing, trim, thresholds and colours in this update are original game art. No photograph or external texture was imported.
- Map geometry comes from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. See [market node 11386381423](https://www.openstreetmap.org/node/11386381423), [host way 443994901](https://www.openstreetmap.org/way/443994901), [municipal node 10950616148](https://www.openstreetmap.org/node/10950616148), [opposite way 651919189](https://www.openstreetmap.org/way/651919189) and [Vjosa node 12412793811](https://www.openstreetmap.org/node/12412793811).
- The [archived Petro Nini review](tirana-petro-nini-business-review.md) records July 2026 Street View panorama `uKcsbWqavYxNprwlY2SG9Q` for the opposite side. The bakery sign was unreadable in that view. Its generic label follows the local reference.
- All seven existing bays on the opposite side retain their authored positions, labels and staircase profiles. The lower labels for Byrektore and Swiss Eco Cleaning now clear the railings of Century 21 West and Western Union above them. The door pulls follow the offset flights at Celular.al, Century 21 West, Western Union, Swiss Eco Cleaning and Akuarel. Vjosa keeps its paired entrance. Exact suite assignments, stairs, hardware and openings remain estimates. Current tenancy was not independently checked.

## Runtime and checks

The two market labels and twelve panes share one 1024 × 128 canvas texture.
The market uses two meshes, down from three, and 1,672 triangles, up from
1,396. These counts exclude the host wall and street. The opposite shops
keep their existing shared sign atlas and two meshes per bay. The existing
quarter renderer handles visibility, exclusion from the racing track and
disposal. Footprints, levels, collisions and navigation stay unchanged.

Run `npm run test:navigation --prefix webapp -- PetroShopFittings EastBalconies`.
The fittings tests sample surfaces in the 3D model, check sign support and
clearance, and ensure the racing exclusion skips the market.

## Earlier changes reflected in the tests

[PR 26532](https://github.com/TonPlaygramBot/TonPlaygramWebApp/commit/09f65b17c6cde55809bb963ab490c5d7bdea1a93)
concealed the bakery's exterior steps on 6 December 2026. That change retained
the recessed threshold. The stair suite now checks the absence of that
flight, three rising flights and two descending flights in the six-shop row.
It also compares Celular.al's descent with Vjosa's and checks that Swiss
and Western Union's flights stay clear of each other.

The reviewed shop row on way 651919189 moved the bakery to z = 223.87.
A former test placed a 9 m race ribbon at z = 237, missing the shop by
13.13 m centre to centre. The crossing test now checks the street coordinate
and runs the ribbon through that location. The clear-track case and racing
exclusion logic remain unchanged.

## Two-storey shop clearance

The full city view exposed a second window grid, an AC unit and a balcony
crossing the market. The old ground-floor exclusion used only the 5 m shop
pin. The dedicated kit occupies 11.6 m on the same wall and also models its
upper glazing. When the kit is visible, both detail layers now use its
mounted position, width, wall orientation and host ID. They keep the other
bays on that wall, other faces, roofline and adjoining addresses. The
ordinary reservation is returned unchanged for a race that excludes the kit.
The shop test checks this case and verifies the two procedural detail layers
independently on host 443994901.

## Unit 2 correction from four owner-supplied photographs

The street view, two views down into the opening and the closed shutter
supersede the previous bakery and office treatment above. Dates and surveyed
dimensions are unavailable. From the pavement, Century 21 West is reached up
the right side. The bakery descends on the left behind the near edge like
Celular.al. The drop is compressed to fit the existing pavement, with six
short hidden treads. The two stairs are visual geometry only. No collision,
terrain, access or shop locations changed.

The blue-white outline, amber grid, closed-side shutter ribs, terracotta
landing, red tile, condenser, office privacy film and lettering on the
risers are original artwork derived from those views. The open view informs
the interior. The two bays share one local 512-square sheet. No photographs
are included in the game.

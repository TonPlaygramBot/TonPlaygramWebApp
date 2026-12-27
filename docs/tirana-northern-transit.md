# Northern corridors and city transit

Tirana 27 and Racing share the same additional 367 bus stops and 131 bicycle parking sites. They supplement the existing central 44 stops, the Kavaja rack layer and the dedicated 9-Katëshi bicycle display. The street fixtures are shared scenery. Tirana 27 also uses the bus markers to check for stops on the existing road graph.

| Featured location | Source node | Game X, Z | Added detail |
| --- | --- | --- | --- |
| Stacioni i Trenit | [5304542704](https://www.openstreetmap.org/node/5304542704) | −147.521, −943.448 | Glazed shelter, slatted seat and five line references |
| Materniteti on Bulevardi Zogu i Parë | [5297403660](https://www.openstreetmap.org/node/5297403660) | −170.727, −815.753 | Shelter and eight mapped lines |
| Medreseja on Rruga e Dibrës | [5295467532](https://www.openstreetmap.org/node/5295467532) | 607.238, −1191.685 | L15A, L15B and Q |
| Selvija | [5295465144](https://www.openstreetmap.org/node/5295465144) | 356.827, −661.697 | Road-facing marker |
| Bulevardi Zogu i Parë | [11129846684](https://www.openstreetmap.org/node/11129846684) | −96.511, −409.947 | Bicycle stands |

Rruga e Dibrës also has a distinct shop treatment. The existing 50 arterial bays and three eligible commercial frontage records use warm metal dividers and recessed teal trim. It preserves the recorded tenant names, orientation, glazing order and doorways. These are original finishes, with no claim that a particular branch has this hardware.

## Evidence and placement

Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) had replication timestamp 2026-12-12 21:21:21 UTC and SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Each generated row retains its node ID and original point. Line references and available colours come from Tirana Bus route relations and the four local Transporti Publik Urban relations audited below. Each sign requires the actual platform ID. The table includes relation IDs. As of this extract 354 additional boards have line references. Other boards show a pictogram and the stop name. The signs make no claims about current schedules.

The offline planner checks road, cycle and footpath widths, buildings, water, walls, existing signs, trees, street fixtures and neighbouring placements. Of 367 bus points, 256 keep their original position and 111 move outward on the same side of the street by at most 3.3 m. Only 58 stops have both a shelter tag and room for a full canopy. The others receive a marker. A bench tag enables seating at 52 of the shelters. Exact stand points require a mapped capacity and type. Geometry represents up to three stands and one nearby decorative bicycle per site. Their arrangement, occupancy, surface level and the shelter designs are estimates. No additional cycling lanes were inferred from a road name.

All 58 shelters have a stone plinth within the existing roof envelope. This supports seats on the narrow verges between mapped pavements, including Karl Topia. The plinth follows the local pavement level and shares the existing instanced frames.

Bus and bicycle furniture uses up to five instanced draws and one 704 × 2048 label atlas, created only on the first stop view. The [taxi layer](tirana-taxi-ranks.md) has its own budget. Normal quality selects 16 stops within 185 m and eight stand sites within 95 m. Battery selects eight stops within 95 m and four stands within 53 m. Detailed bicycles appear within 62 m or 34 m respectively. Race ribbons can exclude further sites.

## West and central route signs

Both games keep the original stop points, footprints and shelter eligibility. The 58 full shelters have glazed weather screens, braced frames, ribbed metal roofs and a slatted bench where mapped. Only the 52 shelters tagged `lit=yes` have ceiling light housings. The 19 tagged `bin=yes` have a slotted receptacle inside the reserved footprint. Fixtures, finishes and sign typography are original artwork. The projecting nameplate is visible from the street. Slim stops without a canopy have signs facing both ways.

The same atlas holds 327 printed direction cards, 55 in shelters and 272 on posts. The line badges use the tagged route colours if present. A direction pairs the route reference with its `to` tag only where this exact boarding node appears in the relation and a later bus platform is mapped. An ambiguous direction or a terminal keeps its line badge. Single-line cards can show up to three later named platforms in relation order, illustrated on 184 cards. These are mapped stops along the line. Unnamed positions are skipped. The cards give no arrival times or live service information.

| Example | Mapped evidence | In-game result |
| --- | --- | --- |
| Poliklinika 9 near 21 Dhjetori | [5295449527](https://www.openstreetmap.org/node/5295449527) and [5295845235](https://www.openstreetmap.org/node/5295845235) | L12A has opposite directions toward Uzina Dinamo and Karburanti (Vaqarr) |
| Ura Teknologjike | [5295814286](https://www.openstreetmap.org/node/5295814286) | Six lines, illuminated canopy and bench without a bin |
| Mine Peza | [10906083591](https://www.openstreetmap.org/node/10906083591) | A narrow post with L3B, L4, L5B and L6 |
| Karl Topia | [4483045893](https://www.openstreetmap.org/node/4483045893) | L16A with Inxhinieria, Sabaudin Gabrani and Vasil Shanto along the line |
| Shallvaret and Libri Universitar | [581363288](https://www.openstreetmap.org/node/581363288) and [581363300](https://www.openstreetmap.org/node/581363300) | Original central fixtures with line plates for L16B and for L13A and L2 respectively |

The 44 central stops remain owned by Street Life. Direct relation membership supplies printed line plates for 40 of them. Four keep the existing name and bus symbol alone. In the expanded layer, smaller braces, roof seams, arm rests and bin trim appear within 62 m or 34 m on battery. The same batches serve both levels of detail. Battery mode disables cast shadows for the frames.

## Pazari i Ri, Hoxha Tahsim and Kombinat

Four local bus relations have the alternate network tag `Transporti Publik Urban`. They share the operator `Shoqata Kombëtare e Transportit Qytetës`. The importer checks each ID and line reference. The two [L11](https://www.openstreetmap.org/relation/7516807) [directions](https://www.openstreetmap.org/relation/7517386) include different boarding nodes on both sides of Pazari i Ri and Hoxha Tahsim. The [L15A](https://www.openstreetmap.org/relation/7826235) and [L15B](https://www.openstreetmap.org/relation/14759853) relations supply return services toward Kombinat. This adds line references on 36 extension signs and seven central signs. No platform or stand moves. Recompiling the checks also refreshes pavement height metadata for Ura Shkozë, Mark Bajraktari and Godina 26.

These four relations list some members out of travel order. Their destination cards use the source `to` tag. Their diagrams show individual mapped boarding points without connecting segments, and the cards omit any next-stop sequence. Hoxha Tahsim [5291441149](https://www.openstreetmap.org/node/5291441149) shows Porcelan and [5291859728](https://www.openstreetmap.org/node/5291859728) shows Qendër. For a single direction without an onward list the destination fills the card.

A wheelchair pictogram appears only on the five extension platforms with an explicit `wheelchair=yes` tag. It describes the surveyed stop. No claim is made about individual buses or stops with limited or unspecified access.

Crossing between platforms changes their distance order. Keeping existing atlas rows by platform ID avoids redrawing the charts or uploading a 704 × 2048 texture for this change. The nearest-stop limits and draw order remain the same.

## Regeneration

With Node 24, Python 3, the osmium package and a local Albania PBF, run from the repository root after rebuilding street signage.

```sh
python3 webapp/scripts/tirana/extract_transit.py /path/to/albania.osm.pbf > /tmp/tirana-transit.jsonl
node webapp/scripts/tirana/compileTransit.mjs /tmp/tirana-transit.jsonl
node webapp/scripts/tirana/compileTransitBoards.mjs /tmp/tirana-transit.jsonl
node --test test/tiranaStreetLife.test.mjs
npm run test:navigation --prefix webapp -- NorthernTransitLayer --maxWorkers=1 --minWorkers=1
```

## Boarding maps and legibility

All 58 shelters in the extension now carry a double-sided local network diagram on the existing back wall. A red **Këtu** marker uses the original boarding node, before the small pavement offset. Coloured links indicate relations containing that exact node at 50 shelters. Eight more show individual platform markers for their own routes without joining out-of-order points. Of the 58, 55 also show the existing direction list alongside the diagram. The outer print clears the back mullion and the glazing. The maps show straight links between consecutive retained boarding nodes. They represent neither scheduled service nor the roads followed by a bus.

The archived extract above supplies 465 distinct boarding points across 49 route relations with at least two mapped stops. Points are rounded to the nearest game metre. North is up and each diagram pixel represents 20 m horizontally and vertically before perspective projection. Links longer than the half-width of the diagram (1,920 m) are omitted to limit spurious joins at the edge of coverage. At [Ekonomiku](https://www.openstreetmap.org/node/3883760502), L9A's adjacent mapped platforms are about 1,378 and 1,630 m away, so the boarding diagram retains both links.

The 309 slim posts have capped two-way sign frames, with coloured collars on the 296 carrying line references. The 44 central fixtures retain their own supports and locations. The 29 central shelters receive roof seams and glass clamps, and all 40 central plates with known service display individual chips. A neutral accent is used for references without a mapped colour. Frames, finishes, diagram styling and lighting are original estimates.

The 704 × 2048 atlas uses a 320-pixel fascia and two adjoining 192-pixel card sections for shelters. Posts keep the wider 512-pixel fascia. Geometry and printed text remain within the existing five instanced draws and the separate central Street Life budget. The print also supplies night illumination, using the same texture and no additional point lights. The existing road, bike-lane, race, dwell and boarding logic is unchanged.

Generate the source JSONL as above. The extraction checksum is verified before writing the diagram.

```sh
node webapp/scripts/tirana/compileTransitDiagram.mjs /tmp/tirana-transit.jsonl
node webapp/scripts/tirana/compileTransitDiagram.mjs /tmp/tirana-transit.jsonl --check
npm run test:navigation --prefix webapp -- NorthernTransitLayer --maxWorkers=1 --minWorkers=1
node --test --test-isolation=none test/tiranaStreetLife.test.mjs test/tiranaMappedBusDwell.test.mjs test/tiranaCentralShopping.test.mjs
```

## Bus stops on the Tirana 27 and Racing maps

Open the large map, choose **Places** and tap **Buses**. Use the line
selector or search for a name or destination. The main search also
understands `stacion`, `autobus` and line references. Try `Piramida`
on L2. One side serves Barrikadat, the other serves TEG. Selecting a
stop shows its own directions. Expand a direction to pick a later
mapped stop. A saved stop retains its platform ID and custom name.
Career can route to the selected point on foot or by road.

The directory covers the existing 44 central and 367 additional stops.
It indexes their in-game positions, including the reviewed offsets. It
uses the same OpenStreetMap snapshot and source IDs documented above.
Racing can still omit scenery near the race ribbon. Some stops are
too close together for separate icons at a given zoom. Both remain in
the search results.

| Coverage | Count |
| --- | ---: |
| Distinct bus platforms | 411 |
| Line references | 28 |
| Platforms with one or more line badges | 394 |
| Platforms with a direction | 365 |
| Platforms with a later selectable stop | 338 |
| Shelters | 87 |

The directory drops unmapped intermediate stops from the interactive
list. For that reason the list says “Later stops on this map”. Each link
requires an ordered relation and the exact boarding node. The four
unordered relations retain their previously verified labels. They
provide no onward links. The interface offers map destinations only.
Bus boarding, timetables and live arrival predictions remain outside
the simulation.

The 29 central shelters now have a seamed support slab within the
canopy footprint, at the nominal height of the raised pavement plus
9 mm. This cosmetic floor uses the current draw batch. The 40 central
line boards now use paired atlas rows. At 23 stops there is room to
print a direction alongside the badges. Larger interchanges keep the
complete line list and provide details on the map. Plate dimensions,
stone finish and lettering are original game artwork.


## Shelter diagrams and the articulated fleet

The 29 central shelters share a pair of prints in their existing atlas
allocation. The left print places the current stop on a north-up diagram
of mapped stops. The right print keeps the local line information.
The diagram and plate are game artwork. Photographs of these particular
shelters have not been used to infer sign layouts.

The traffic simulation queries the 44 central and 367 additional platforms
through a 40 m grid search. A vehicle still needs a compatible road segment,
marker orientation, sufficient approach distance and a matching curb.
The original two central approaches remain. Up to four buses from the
same 24-vehicle fleet can start on eligible approaches in the wider city.
Roads narrower than the original 6.5 m cutoff require a mapped primary,
secondary or tertiary through road of at least 6.2 m, outside tunnels
and bridges. The new starts require 28 m of road and an eligible exit.
The game's routes are simulated. Many platforms lack a suitable approach.

When stopped, the bus keeps the station name through the five-second door
cycle. The driver glances at the doors and nearby seated passengers turn
individually. The rear rows belong to the articulated section. Meshes and
materials are shared across vehicles and the distant passenger rows are
hidden at 90 m, or 50 m in battery mode. The source and rebuild instructions
are in [the population credits](../webapp/public/assets/tirana-streets/population/ATTRIBUTION.md).

## Side views and pole hardware

The 29 central and 58 outer shelters share a two-sided bus pictogram on
the side panes. The safety dots use a 50 mm pitch on the side and rear
glass. A per-instance flag keeps the central shelter panes dark when
the shop windows in their shared draw light up. The pane artwork uses
the existing glass geometry and requires no texture or extra draw.

The 309 outer posts have metal end rails that wrap around the sign.
At close range, the route bands sit between two collars, below the
direction case even on busy routes. The 272 posts with direction cards
have a folded rain hood and fasteners clear of both printed faces.
All these finishes are game artwork. The stop coordinates, line evidence
and placement limits remain unchanged.

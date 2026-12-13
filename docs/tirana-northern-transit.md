# Northern corridors and city transit

Tirana 27 and Racing share the same additional 367 bus stops and 131 bicycle parking sites. They supplement the existing central 44 stops, the Kavaja rack layer and the dedicated 9-Katëshi bicycle display. These are scenery placements. Traffic, passenger boarding, routes, collision and the road network retain their existing behaviour.

| Featured location | Source node | Game X, Z | Added detail |
| --- | --- | --- | --- |
| Stacioni i Trenit | [5304542704](https://www.openstreetmap.org/node/5304542704) | −147.521, −943.448 | Glazed shelter, slatted seat and five line references |
| Materniteti on Bulevardi Zogu i Parë | [5297403660](https://www.openstreetmap.org/node/5297403660) | −170.727, −815.753 | Shelter and eight mapped lines |
| Medreseja on Rruga e Dibrës | [5295467532](https://www.openstreetmap.org/node/5295467532) | 607.238, −1191.685 | L15A, L15B and Q |
| Selvija | [5295465144](https://www.openstreetmap.org/node/5295465144) | 356.827, −661.697 | Road-facing marker |
| Bulevardi Zogu i Parë | [11129846684](https://www.openstreetmap.org/node/11129846684) | −96.511, −409.947 | Bicycle stands |

Rruga e Dibrës also has a distinct shop treatment. The existing 50 arterial bays and three eligible commercial frontage records use warm metal dividers and recessed teal trim. It preserves the recorded tenant names, orientation, glazing order and doorways. These are original finishes, with no claim that a particular branch has this hardware.

## Evidence and placement

Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) had replication timestamp 2026-12-12 21:21:21 UTC and SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Each generated row retains its node ID and original point. Line references and available colours come from Tirana Bus route relations containing the actual stop. The table includes relation IDs. As of this extract 329 additional boards have line references. Other boards show a pictogram and the stop name. The signs make no claims about current schedules.

The offline planner checks road, cycle and footpath widths, buildings, water, walls, existing signs, trees, street fixtures and neighbouring placements. Of 367 bus points, 256 keep their original position and 111 move outward on the same side of the street by at most 3.3 m. Only 58 stops have both a shelter tag and room for a full canopy. The others receive a marker. A bench tag enables seating at 52 of the shelters. Exact stand points require a mapped capacity and type. Geometry represents up to three stands and one nearby decorative bicycle per site. Their arrangement, occupancy, surface level and the shelter designs are estimates. No additional cycling lanes were inferred from a road name.

All 58 shelters have a stone plinth within the existing roof envelope. This supports seats on the narrow verges between mapped pavements, including Karl Topia. The plinth follows the local pavement level and shares the existing instanced frames.

Bus and bicycle furniture uses up to five instanced draws and one 704 × 2048 label atlas, created only on the first stop view. The [taxi layer](tirana-taxi-ranks.md) has its own budget. Normal quality selects 16 stops within 185 m and eight stand sites within 95 m. Battery selects eight stops within 95 m and four stands within 53 m. Detailed bicycles appear within 62 m or 34 m respectively. Race ribbons can exclude further sites.

## West and central route signs

Both games keep the original stop points, footprints and shelter eligibility. The 58 full shelters have glazed weather screens, braced frames, ribbed metal roofs and a slatted bench where mapped. Only the 52 shelters tagged `lit=yes` have ceiling light housings. The 19 tagged `bin=yes` have a slotted receptacle inside the reserved footprint. Fixtures, finishes and sign typography are original artwork. The projecting nameplate is visible from the street. Slim stops without a canopy have signs facing both ways.

The same atlas holds 304 printed direction cards, 47 in shelters and 257 on posts. The line badges use the tagged route colours if present. A direction pairs the route reference with its `to` tag only where this exact boarding node appears in the relation and a later bus platform is mapped. An ambiguous direction or a terminal keeps its line badge. Single-line cards can show up to three later named platforms in relation order, illustrated on 185 cards. These are mapped stops along the line. Unnamed positions are skipped. The cards give no arrival times or live service information.

| Example | Mapped evidence | In-game result |
| --- | --- | --- |
| Poliklinika 9 near 21 Dhjetori | [5295449527](https://www.openstreetmap.org/node/5295449527) and [5295845235](https://www.openstreetmap.org/node/5295845235) | L12A has opposite directions toward Uzina Dinamo and Karburanti (Vaqarr) |
| Ura Teknologjike | [5295814286](https://www.openstreetmap.org/node/5295814286) | Four lines, illuminated canopy and bench without a bin |
| Mine Peza | [10906083591](https://www.openstreetmap.org/node/10906083591) | A narrow post with L3B, L4, L5B and L6 |
| Karl Topia | [4483045893](https://www.openstreetmap.org/node/4483045893) | L16A with Inxhinieria, Sabaudin Gabrani and Vasil Shanto along the line |
| Shallvaret and Libri Universitar | [581363288](https://www.openstreetmap.org/node/581363288) and [581363300](https://www.openstreetmap.org/node/581363300) | Original central fixtures with line plates for L16B and for L13A and L2 respectively |

The 44 central stops remain owned by Street Life. Direct relation membership supplies printed line plates for 38 of them. Six keep the existing name and bus symbol alone. In the expanded layer, smaller braces, roof seams, arm rests and bin trim appear within 62 m or 34 m on battery. The same batches serve both levels of detail. Battery mode disables cast shadows for the frames.

## Regeneration

With Node 24, Python 3, the osmium package and a local Albania PBF, run from the repository root after rebuilding street signage.

```sh
python3 webapp/scripts/tirana/extract_transit.py /path/to/albania.osm.pbf > /tmp/tirana-transit.jsonl
node webapp/scripts/tirana/compileTransit.mjs /tmp/tirana-transit.jsonl
node webapp/scripts/tirana/compileTransitBoards.mjs /tmp/tirana-transit.jsonl
node --test test/tiranaStreetLife.test.mjs
npm run test:navigation --prefix webapp -- NorthernTransitLayer --maxWorkers=1 --minWorkers=1
```

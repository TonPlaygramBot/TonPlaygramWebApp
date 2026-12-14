# Tirana 27 and Racing · residential walls and gates

Both games stream the same additions through `WorldEnhancements`. The two layers have different evidence. `MappedPerimeterWalls` follows existing barrier coordinates. `ResidentialYards` dresses the [previously modelled home entrances](tirana-residential-gates.md) with procedural details.

## Mapped coverage

| Inventory | Previous | Current |
| --- | ---: | ---: |
| Clipped panels | 1,445 | 1,595 |
| Mapped length | 9,347.10 m | 10,323.96 m |
| Distinct barrier ways | 173 | 181 |
| Occupied 72 m cells | 318 | 341 |

The new batch adds 976.86 m in 47 cells. It follows 29 mapped ways, including 21 whose other sections already rendered. Fences account for 115 panels along 736.26 m. Walls account for 35 along 240.60 m. These are lengths of accepted segments across the shared map inventory. Camera distance, scene masks and custom racing courses affect visibility.

Source data and derived coordinates © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, from the pinned September 12, 2026 archive under `assets-source/tirana-urban`. A span must follow a real wall or fence edge. This pass examines midpoints more than 24 m and up to 55 m from a mapped ground-level residential or living street, excluding the [previous frontage contexts](tirana-residential-frontage.md). A nearby street only supplies context. No line is inferred from a parcel, road edge or building shape. The importer preserves mapped entrance openings and existing exclusions.

Of 648 candidate spans, 364 pieces cleared both world masks. An overlap check removed 98 and a further clearance check excluded 116 around existing fixtures and map limits. The compiler checks the old and new panel counts together before adding to any cell. One legacy cell already had 31 panels against the current limit of 30. It receives no extra geometry. Tests check pedestrian routes, yard approaches, kiosks, existing railings and all 20 built-in racing routes.

There are 13 masonry, 22 stone, 51 wire and 64 picket panels in the addition. 63 of the picket panels use a visual estimate on 15 otherwise unspecified fence ways, including 9 ways with that finish already in the frontage layer. The generated metadata lists them. Missing dimensions are estimates. The archive cannot establish individual ownership, street-level appearance or complete coverage of every neighbourhood.

## Close views

The shared wall texture now varies the darkened foot and fine streaks below coping. A five-metre transition band reduces switching between the detailed geometry and distant shell when the viewer reverses direction.

The existing 5,734 driveway entrances have drainage grilles inset into their sills. The 4,530 smaller pedestrian gates have raised metalwork with a brass centre. The generated yard inventory averages 53.59 near and 4.42 distant box instances per ten metres of yard edge, within the existing budgets of 55 and 7. Counts precede visibility and course filtering. All pieces use existing batches. The new details leave the central 1.4 m opening clear. Navigation and collision data are unchanged.

## Regenerate and check

Use the repository root with the previous frontage inventory in place.

```sh
PYTHONDONTWRITEBYTECODE=1 python webapp/scripts/build-tirana-mapped-boundaries.py --residential-returns /tmp/tirana-returns.json
node webapp/scripts/compile-tirana-residential-frontage.mjs /tmp/tirana-returns.json
PYTHONDONTWRITEBYTECODE=1 python test/tirana_residential_frontage_source_test.py
node --test --test-isolation=none test/tiranaMappedOrdinaryBoundaries.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs test/tiranaResidentialFrontage.test.mjs test/tiranaBoundaryFinishes.test.mjs test/tiranaResidentialGates.test.mjs test/tiranaResidentialYardArt.test.mjs test/tiranaResidentialYardStreaming.test.cjs test/tiranaResidentialYardArbours.test.mjs test/tiranaResidentialYardGarden.test.mjs
```

# Tirana International Hotel on Sheshi Skënderbej

Tirana 27 and Racing draw one hotel through the shared `ReferenceFacades`
renderer. The hotel retains its mapped perimeter and collision data. The
original 21 m fallback in WORLD remains unchanged. The renderer now builds a
three-storey podium and a smaller tower on that perimeter. The neighbouring
InterContinental tower has its own footprint and height.

## Evidence for the two volumes

The archived OpenStreetMap extract in `assets-source/tirana-urban` contains
[building relation 14601695 v2](https://www.openstreetmap.org/relation/14601695/history/2).
Its [outline 236566876](https://www.openstreetmap.org/way/236566876) is the
in-game hotel. Its two parts have matching boundaries.

* [Way 523969879 v7](https://www.openstreetmap.org/way/523969879/history/7)
  records 56 m and 15 levels. The model uses the 12 distinct nodes of this
  way, including the narrow eastern projection. Its roof is at 56 m. The
  nameboard and stars rise above it.
* [Relation 14679392 v1](https://www.openstreetmap.org/relation/14679392/history/1)
  records three levels. Its outer ring matches the hotel perimeter. Its
  inner ring matches the tower. The model joins the two solids at an
  estimated height of 11.2 m, calculated as 56 × 3 / 15. The source gives
  no separate podium height in metres.

Geography © OpenStreetMap contributors under
[ODbL 1.0](https://www.openstreetmap.org/copyright). The source test checks
the archive hashes, resolves both part memberships and ring identities,
and projects every tower vertex to game metres.

## Visible details

The [6 December 2015 front view by Leeturtle / Andis Rado](https://commons.wikimedia.org/wiki/File:Tirana_International_Hotel_(front).JPG)
is archived under CC0 1.0 at
`webapp/public/assets/tirana-streets/references/tirana-international-2015.jpg`.
It shows twelve blue window ribbons, pale spandrels, a dark eastern screen,
a sheltered terrace with blue supports, a glazed entrance beneath a canopy
and two hotel inscriptions with four stars apiece. The model uses the
existing local typeface. The photograph stays out of the runtime materials.

The dated view establishes the appearance from the square. Window spacing,
colours, terrace and entrance depths, and letter sizes are visual estimates.
Unseen rear walls carry simplified trim. The entrance is scenery. This work
makes no claims about current hotel branding or surveyed elevations.

Run `npm run test:navigation --prefix webapp -- InternationalHotel --maxWorkers=1 --minWorkers=1`.
Both worlds are checked for roof heights inside and outside the tower,
twelve rows of recessed glazing, the covered entrance and terrace, bounded
geometry, disposal and unchanged gameplay source data.

# Public and education facades in Tirana

Tirana 27 and Racing share the exterior finishes through `FacadeCompletionLayer`. This pass covers existing buildings outside the dedicated landmarks and the bespoke municipal frontage. It adds no new address, institution name, public entrance, interior or collision surface.

| Exterior family | Neighbourhood shells | Older central shells | Total |
| --- | ---: | ---: | ---: |
| School | 211 | 15 | 226 |
| Kindergarten / nursery | 43 | 2 | 45 |
| University / college | 57 | 10 | 67 |
| General public buildings | 149 | 9 | 158 |
| **All families** | **460** | **36** | **496** |

The counts are distinct WORLD shell IDs. One campus can have several buildings. General public buildings use the same stone finish across categories. Dedicated government and education models, business signs, storefronts, residential kits and reference buildings retain their existing ownership. The new layer uses the existing classroom rows and existing footprint edges. Legacy central buildings retain their original deep glazing and receive only the stone courses.

The rendered forms are architectural interpretations. The paint palette, school fins, nursery enamel landscape, transom lights, linen blinds, pilasters, courses and ledges are original artwork. The nameplates use the existing institution registry. The wall art and window sizes have not been verified against street photographs. Height estimates and missing names remain as in the shared map.

## Reproducing the lookup

The local Geofabrik Albania snapshot is dated 12 December 2026. The extract SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download source [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html). The Python script uses pyosmium and Python 3.11 or newer.

```sh
python3 webapp/scripts/tirana/extract_civic_exteriors.py /path/to/albania.osm.pbf > /tmp/exterior-source.json
node webapp/scripts/tirana/compileCivicExteriors.mjs /tmp/exterior-source.json
npm run test:navigation --prefix webapp -- CivicExterior InstitutionLayer --maxWorkers=1 --minWorkers=1
```

The compiler compares 612 tagged closed ways against the current WORLD, site registry and explicit building tags. It matches a building ID or accepts a shell fully inside a campus through the existing place resolver. A tenant point alone does not assign a whole wall. Omitted cases include conflicting uses, separately owned art, roofs and accessory shells below 50 m². The runtime lookup contains only existing building IDs grouped under four art families. The raw source polygons stay offline.

## Rendering constraints

The close layer updates on the existing facade tick. It ranks nearby edges, omits any crossing the race ribbon and admits complete faces only. The previous Blender bays remain wherever a new facade has no corresponding close window pass. There are at most three additional instanced draws. The standard limits are 1,500 masonry pieces, 350 window kits and 68 nursery panels, reduced to 40% in battery mode. The cache holds up to 64 layouts and releases GPU resources on disposal. Those limits describe allocations and do not represent a device frame-rate measurement.

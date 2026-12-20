# Mapped doors in Tirana 27 and Racing

The shared facade kit now places 64 doors on entrance nodes instead of the midpoints of the longest walls. The affected outlines occupy 31 streaming districts of 960 m each. The map identifies 25 apartment buildings, two other residential buildings and 37 buildings with unspecified use. Examples include Gjergj Legisi, Don Bosko, Sulejman Pitarka, Fuat Toptani, Mustafa Mara, Faik Konica, Siri Kodra, Artan Boriçi and Halit Bega. These are streets recorded on the outlines.

## Evidence and limits

The compiler reads the project's [September 2026 urban archive](../assets-source/tirana-urban/source.osm.json.gz.parts.json). Each retained way has a single entrance tagged `yes` or `main` on a straight section of its outer wall. The same node IDs, positions and building types were cross-checked in the [12 December 2026 Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) at centimetre precision in the local map coordinate system. Map data and generated rows © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

The door, canopy and threshold use the existing Blender artwork. Their dimensions, materials and colours are illustrative. The entrance marks do not establish ownership, public access, the number of floors or today's appearance. The game does not create an interior, move the collision shell or change a route.

## Rendering and verification

A match requires the building type and three consecutive wall vertices to agree. The runtime uses the bisector of the two outward normals and fits the canopy between the nearest projected panes. The near kit, door relief, glazing and fallback share the same transform and instance limits. Regional gutters, ground windows and secondary porches leave room for the door. A shopfront retains priority.

Run with Node 24 or a current Node 22 release supporting TypeScript stripping.

```sh
node webapp/scripts/tirana/compileMappedEntrances.mjs --check
npm run test:navigation --prefix webapp -- MappedEntrances DoorTrim AddressPlaques ShopClearance --maxWorkers=1
```

Omit `--check` to regenerate the compact table. The compiler checks the source archive, both worlds, the neighbouring shells, streets, mapped boundaries and existing yard runs. It excludes civic exteriors and dedicated facade layers. Review changed map evidence before accepting a regeneration.

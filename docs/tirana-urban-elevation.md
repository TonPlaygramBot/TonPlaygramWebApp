# Tirana urban elevation

The city uses a single [public Copernicus GLO-30 tile](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N41_00_E019_00_DEM/Copernicus_DSM_COG_10_N41_00_E019_00_DEM.tif) across the urban extent. The original Mapzen grids for the regional horizon and eastern hills remain separate. The [receipt](../assets-source/tirana-east/urban-elevation.json) pins the GeoTIFF, mapped lake polygons and decoded grid by SHA-256.

## What a sample means

- `urbanElevation(x, z)` returns absolute EGM2008 metres (EPSG:3855) using bilinear interpolation. The 333 × 267 grid has 30 m spacing and a minimum 660 m apron around the playable bounds. Sampling beyond the apron clamps to its edge.
- `geoToStreet(latitude, longitude)` and `streetToGeo(x, z)` follow the game's existing local projection. The WGS84 origin is 41.3275° N, 19.8188° E. X runs east and Z runs south. The latitude scale is 111,320 metres per degree. Longitude uses that scale multiplied by the cosine of the origin latitude.
- The [source](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) is a surface model acquired mainly from 2011 to 2015. Buildings, trees and infrastructure affect the samples. Treat the filtered output as an estimate of neighbourhood relief. It cannot resolve exact road camber, individual kerbs, bridges, tunnels or today's surface elevations.

## Processing and checks

The offline importer uses the pixel centres of the WGS84 raster. Progressive morphological openings at radii of 1, 2, 3 and 5 cells reduce isolated high points. A cap limits the correction on broad convex terrain, then a 1.4-cell Gaussian smooths the result. The importer trims the surrounding 50 cells and quantises the result in quarter metres. That is the storage precision.

In the central square within 700 m of both axes, the median gradient magnitude across 2,209 samples falls from 4.89% to 1.32% after filtering. The 99th percentile falls from 18.70% to 4.49%. These are centered differences on the 30 m grid, measured before runtime interpolation. The filtered terrain preserves low ground in the northwest and a southern ridge above 300 m. The origin sample is 109.5 m.

The two [mapped lake outlines](tirana-mapped-lakes.md) remain unchanged. Removing the outermost row of interior water samples before taking the median gives 114 m for Liqeni Artificial (284 samples) and 124.5 m for Liqeni i Thatë (10 samples). The importer levels all grid cells touched by each polygon plus one surrounding vertex in each direction for cubic interpolation. After a 120 m initial blend, six local smoothing passes soften artificial gradients west of Liqeni i Thatë. The passes keep both lakes pinned and fade to zero 210 m beyond the pinned vertices. Water levels are estimates from the source epoch.

The generated module stores signed two-dimensional byte differences, about 39 kB gzipped. Its one decoded Int16 grid uses 177,822 bytes. The browser performs no GIS processing or data downloads beyond the game bundle.

## Reproduction

Run from the repository root with Node and Python with GDAL, NumPy and SciPy. The recorded build used GDAL 3.10.3, NumPy 2.2.4 and SciPy 1.15.3. The 26,914,417-byte input stays outside the repository.

```sh
curl -fL "$(node -p "require('./assets-source/tirana-east/urban-elevation.json').source.url")" -o /tmp/tirana-glo30.tif
python3 webapp/scripts/build-tirana-urban-elevation.py /tmp/tirana-glo30.tif --check
node --test test/tiranaUrbanElevation.test.mjs
```

Omit `--check` to regenerate both the grid and receipt. If the source checksum changes, review the new release before updating the pinned digest.

## Redistribution

The [Copernicus DEM licence](https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf) applies to the terrain data. See the final section for **COP-DEM-GLO-30-F Global 30m Full, Free & Open**. Downstream distributors must comply with Article 6 and preserve the following notices. This game is independent of the source providers.

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
>
> The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

Lake outlines © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

## Street height in Tirana 27 and Racing

The [two render passes](../webapp/src/games/tirana-east/CityRelief.ts) preserve the metre frame used by existing routes, building footprints and saves. An object's stored Y measures vertical clearance above its local datum. For a street-space point, the corresponding absolute height is `cityAltitude(x,z) + y`. Rendering subtracts the altitude at the camera to preserve precision and applies the same displacement after instance transforms in the colour and shadow passes. The old `groundHeight` contract remains an offset, including the legacy transition outside the playable boundary. Applying the new altitude in that function as well would lift objects twice.

A positive cubic B-spline evaluated every 15 m smooths the 30 m input samples. The two triangles in every lattice square meet on the northeast–southwest diagonal. The CPU sampler, vertex shader and base ground use the same diagonal. The 665 × 533 float field is shared between the CPU and the texture upload. Each renderer releases its GPU texture on teardown. The terrain overlay uses the same field for hill shading and 20 m elevation bands. Open **Relief** in either city atlas and select a location to read the estimated elevation and steepest local ground slope. A road crossing the slope at an angle can have a different grade.

Street driving uses the signed grade in the vehicle's forward direction, sampled over 10 m. Both player cars and city race karts reduce speed uphill and gain speed downhill. Braking, stationary vehicles and airborne karts retain the original controls. The gravitational term tapers at low speed and saturates at a 22% grade to limit the effect of small-scale surface errors. This limit does not change the mapped elevations.

The terrain grid shares one dry tile geometry. A separate preprocessing step cuts real channel openings into the intersected triangles. It preserves the source waterways and makes adjacent cross-sections overlap by 2 cm to avoid floating-point slivers at joins. Regenerate these openings after changing the channels or the grid spacing.

```sh
node webapp/scripts/compile-tirana-channel-cells.mjs
node --test --test-isolation=none test/tiranaCityTerrain.test.mjs test/tiranaUrbanElevation.test.mjs test/tiranaEnvironment.test.mjs test/tiranaRegionalHorizon.test.mjs
npm run test:navigation --prefix webapp -- CityRelief refineSurface GroundCover RegionalHorizon
```

The outer horizon uses the archived regional elevation model with one draw call and two detail levels. The first ring lies 300 m beyond the playable district. The far mountains are scenery. The city boundary stays unchanged.

## Interpreting the result

Street geometry now samples the terrain along and across each surface. A geometry audit of 98,570 urban strips found a longest triangle edge of 8 m, previously 727.14 m. This describes the tessellation, not survey accuracy. The banks of both mapped lakes stay level. After adjusting the transition to the banks, 66 of the 70,104 tested road segments longer than 1 m still had a grade above 30%, concentrated on the southern hills. The audit excluded footpaths, bridges and tunnels. These steep segments merit comparison against a higher-resolution bare-earth survey. The source does not resolve individual kerbs, retaining walls, buried infrastructure or bridge decks. Large buildings can inherit a visible roof slope because their entire footprint follows the field. The local collision and sight-line systems continue to operate in street coordinates.

See the coverage notes for [walls and railings](tirana-residential-frontage.md), [gates](tirana-residential-gates.md) and [residential roofs](tirana-residential-roof-forms.md).

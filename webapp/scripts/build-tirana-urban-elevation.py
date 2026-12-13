#!/usr/bin/env python3
"""Rebuild Tirana's urban relief from the pinned GLO-30 GeoTIFF, offline."""
import argparse
import base64
from hashlib import sha256
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from scipy import ndimage as nd
from osgeo import gdal, ogr, osr

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'webapp/src/games/tirana-east/urbanElevationData.mjs'
MANIFEST = ROOT / 'assets-source/tirana-east/urban-elevation.json'
TILE = 'Copernicus_DSM_COG_10_N41_00_E019_00_DEM'
URL = f'https://copernicus-dem-30m.s3.amazonaws.com/{TILE}/{TILE}.tif'
SHA256 = '51faf559c4de2ded1a6d9a5e98b24b8e708bdcc6d91fe4815e552ef7569b6270'
LICENCE = ('https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/'
           'copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf')
CREDIT = ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space '
          'GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. '
          'The organisations in charge of the Copernicus programme by law or by delegation do not incur '
          'any liability for any use of the Copernicus WorldDEM-30. '
          'Lake outlines © OpenStreetMap contributors, ODbL 1.0.')
LAT, LON = 41.3275, 19.8188
X0, Z0, NX, NZ, STEP = -5700, -4200, 333, 267, 30
PAD = 50  # context for morphology, discarded before quantisation


def sample(tile):
    if sha256(tile.read_bytes()).hexdigest() != SHA256:
        raise ValueError('Unexpected GLO-30 tile revision, verify provenance before rebuilding')
    dataset = gdal.Open(str(tile))
    if dataset.GetSpatialRef().GetAuthorityCode(None) != '4326' or dataset.GetMetadataItem('AREA_OR_POINT') != 'Point':
        raise ValueError('Expected WGS84 pixel-centre elevation samples')
    west, dx, _, north, _, dy = dataset.GetGeoTransform()
    rows, cols = np.mgrid[-PAD:NZ+PAD, -PAD:NX+PAD]
    lat = LAT - (Z0 + rows*STEP) / 111320
    lon = LON + (X0 + cols*STEP) / (111320*math.cos(math.radians(LAT)))
    # GDAL reports the pixel corner even for RasterPixelIsPoint.
    row, col = (lat-north)/dy-.5, (lon-west)/dx-.5
    top, left = math.floor(row.min()), math.floor(col.min())
    width, height = math.ceil(col.max())-left+1, math.ceil(row.max())-top+1
    src = dataset.ReadAsArray(left, top, width, height)
    if not np.isfinite(src).all() or src.min() <= 0:
        raise ValueError('Unexpected no-data or nonpositive heights in Tirana window')
    return nd.map_coordinates(src, [row-top, col-left], order=1)


def ground(surface):
    # Progressive openings suppress isolated positive bumps. Attenuate the
    # correction on broad convex relief to keep coherent hilltops and ridges.
    model = surface
    for radius in (1, 2, 3, 5):
        opened = nd.grey_opening(model, size=2*radius+1)
        relief = nd.gaussian_filter(model, .55*radius) - nd.gaussian_filter(model, 1.7*radius)
        cap = np.maximum(0, 2.3 + .7*radius - .7*relief)
        model = model - np.minimum(model-opened, cap)
    return nd.gaussian_filter(model, 1.4)[PAD:-PAD, PAD:-PAD].copy()


def lake_mask(polygons, cells):
    # Sample 30m grid vertices for the interior estimate. For display, mark
    # *every* 30m terrain cell touched by water (including narrow inlets).
    offset = 0 if cells else STEP/2
    width, height = (NX-1, NZ-1) if cells else (NX, NZ)
    raster = gdal.GetDriverByName('MEM').Create('', width, height, 1, gdal.GDT_Byte)
    reference = osr.SpatialReference()
    reference.SetLocalCS('Tirana gameplay metre frame')
    raster.SetSpatialRef(reference)
    raster.SetGeoTransform((X0-offset, STEP, 0, Z0-offset, 0, STEP))
    vectors = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = vectors.CreateLayer('water', reference, ogr.wkbPolygon)
    for poly in polygons:
        boundary = ogr.Geometry(ogr.wkbPolygon)
        for points in [poly['outer'], *poly.get('holes', [])]:
            ring = ogr.Geometry(ogr.wkbLinearRing)
            for x, z in points:
                ring.AddPoint_2D(x, z)
            ring.CloseRings()
            boundary.AddGeometry(ring)
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetGeometry(boundary)
        layer.CreateFeature(feature)
    options = ['ALL_TOUCHED=TRUE'] if cells else []
    gdal.RasterizeLayer(raster, [1], layer, burn_values=[1], options=options)
    mask = raster.ReadAsArray().astype(bool)
    if not cells:
        return mask
    # All four corners plus one extra node in each direction for a cubic
    # spline support. Leave the mapped shore geometry itself untouched.
    vertices = np.zeros((NZ, NX), dtype=bool)
    for j in (0, 1):
        for i in (0, 1):
            vertices[j:j+height, i:i+width] |= mask
    return nd.binary_dilation(vertices, structure=np.ones((3, 3), dtype=bool))


def water_levels(model, raw):
    lake_json = subprocess.check_output(['node', '--input-type=module', '-e', """
      import {NEIGHBOURHOOD} from './webapp/src/games/tirana-neighbourhood/data.mjs';
      import {selectMappedLakes} from './webapp/src/games/tirana-environment/mappedLakeCore.mjs';
      const lakes = selectMappedLakes(NEIGHBOURHOOD.water).map(({id,polygons})=>({id,polygons}));
      console.log(JSON.stringify(lakes));
    """], cwd=ROOT)
    lakes = json.loads(lake_json)
    if len(lakes) != 2:
        raise ValueError('Expected both mapped lakes')
    levels = {}
    water = np.zeros_like(model)
    for lake in lakes:
        interior = nd.binary_erosion(lake_mask(lake['polygons'], False))
        if interior.sum() < 5:
            raise ValueError('Missing interior water samples')
        level = round(float(np.median(raw[interior]))*4)/4
        vertices = lake_mask(lake['polygons'], True)
        if np.any(water[vertices]):
            raise ValueError('Lake interpolation footprints overlap')
        water[vertices] = level
        levels[lake['id']] = dict(metres=level, interiorSamples=int(interior.sum()))

    # Reconcile the two banks simultaneously. A direct fade alone leaves
    # an artificial steep step just west of Liqeni i Thatë. Relax only the
    # shore band and enforce both flat water constraints at every iteration.
    fixed = water > 0
    distance, indices = nd.distance_transform_edt(~fixed, return_indices=True)
    distance *= STEP
    nearest = water[tuple(indices)]
    t = np.minimum(1, distance/120)
    surface = nearest + (model-nearest)*t*t*(3-2*t)
    weight = np.clip((210-distance)/120, 0, 1)
    weight = weight*weight*(3-2*weight)
    for _ in range(6):
        surface = nd.gaussian_filter(surface, 1.25)*weight + surface*(1-weight)
        surface[fixed] = water[fixed]
    model[:] = surface
    return dict(sha256=sha256(lake_json).hexdigest(), levels=levels)


def generate(tile):
    gdal.UseExceptions()
    ogr.UseExceptions()
    surface = sample(tile)
    model = ground(surface)
    raw = surface[PAD:-PAD, PAD:-PAD]
    water = water_levels(model, raw)
    quant = np.rint(model*4).astype(np.int32)
    delta = np.diff(np.diff(quant, axis=0, prepend=0), axis=1, prepend=0)
    delta[0, 0] = 0
    if np.abs(delta).max() > 127 or np.abs(quant).max() > 32767:
        raise ValueError('Grid encoding overflow')
    info = dict(x=X0, z=Z0, nx=NX, nz=NZ, step=STEP, first=int(quant[0, 0]), source=URL, attribution=CREDIT,
                latitude=LAT, longitude=LON, metresPerDegreeLat=111320)
    encoded = base64.b64encode(delta.astype(np.int8).tobytes()).decode()
    output = ('// Generated by webapp/scripts/build-tirana-urban-elevation.py\n'
              'export const URBAN_ELEVATION = Object.freeze(' + json.dumps(info, indent=2, ensure_ascii=False) +
              ');\nexport const DELTA = "' + encoded + '";\n')
    manifest = dict(
        source=dict(url=URL, sha256=SHA256, bytes=tile.stat().st_size, dataset='COP-DEM-GLO-30-F',
                    licence=LICENCE, attribution=CREDIT),
        projection=dict(originLatLon=[LAT, LON], horizontal='EPSG:4326', vertical='EPSG:3855',
                        metresPerDegreeLat=111320, x='east', z='south'),
        lakes=water,
        grid=dict(x=X0, z=Z0, nx=NX, nz=NZ, step=STEP, metresPerUnit=.25,
                  minMetres=float(quant.min()/4), maxMetres=float(quant.max()/4),
                  int16LeSha256=sha256(quant.astype('<i2').tobytes()).hexdigest()))
    return output, json.dumps(manifest, indent=2, ensure_ascii=False) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tile', type=Path, help=URL)
    parser.add_argument('--check', action='store_true', help='Verify both committed artefacts without writing')
    args = parser.parse_args()
    data, receipt = generate(args.tile)
    for path, value in [(OUTPUT, data), (MANIFEST, receipt)]:
        if args.check:
            if path.read_text() != value:
                raise SystemExit('Stale output: ' + str(path))
        else:
            path.write_text(value)
        print(path.relative_to(ROOT), len(value.encode()), 'bytes')

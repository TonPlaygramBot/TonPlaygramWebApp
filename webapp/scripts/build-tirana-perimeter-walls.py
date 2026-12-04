#!/usr/bin/env python3
"""Extract residential-context OSM walls in the shared Tirana world frame."""
import collections
import gzip
import hashlib
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
ORIGIN = (41.3275, 19.8188)  # shared/centralWorld.mjs
HOME = {'house', 'apartments', 'residential', 'detached', 'semidetached_house',
        'terrace', 'bungalow', 'dormitory'}
OPENINGS = {'gate', 'lift_gate', 'swing_gate', 'sliding_gate', 'kissing_gate',
            'cycle_barrier', 'entrance'}
CELL = 32
NEAR_HOME = 20
MAX_PANEL = 8


def project(node):
    return ((node['lon'] - ORIGIN[1]) * 111320 * math.cos(math.radians(ORIGIN[0])),
            (ORIGIN[0] - node['lat']) * 111320)


def grid_bins(a, b, pad=0):
    for x in range(math.floor((min(a[0], b[0])-pad)/CELL),
                   math.floor((max(a[0], b[0])+pad)/CELL)+1):
        for z in range(math.floor((min(a[1], b[1])-pad)/CELL),
                       math.floor((max(a[1], b[1])+pad)/CELL)+1):
            yield x, z


def along(p, a, b):
    d = (b[0]-a[0], b[1]-a[1])
    d2 = d[0]*d[0]+d[1]*d[1]
    return min(1, max(0, ((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/d2)) if d2 else 0


def at(a, b, t):
    return (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)


def distance(p, a, b):
    return math.dist(p, at(a, b, along(p, a, b)))


def metres(raw, low, high):
    if not re.fullmatch(r'[0-9]+(?:\.[0-9]+)?(?: *m)?', raw or ''):
        return None
    value = float(raw.rstrip(' m'))
    return value if low <= value <= high else None


def subtract_openings(length, openings):
    """Keep original edge alignment; only carve intervals around observed entrances."""
    cursor = 0
    for start, end in sorted(openings):
        start, end = max(0, start), min(length, end)
        if end <= cursor:
            continue
        if start > cursor:
            yield cursor, start
        cursor = end
    if cursor < length:
        yield cursor, length


def build(raw, digest):
    elements = raw['elements']
    nodes = {e['id']: e for e in elements if e['type'] == 'node'}
    points = {}
    def point(n):
        if n not in points:
            points[n] = project(nodes[n])
        return points[n]

    home_bins, gate_bins = collections.defaultdict(list), collections.defaultdict(list)
    opening_ids = {}
    partial_walls = collections.Counter()
    for e in elements:
        t = e['tags']
        if e['type'] == 'node' and (t.get('barrier') in OPENINGS or
                                  t.get('entrance') in ('yes', 'main', 'home', 'service')):
            xz = point(e['id'])
            w = metres(t.get('width') or t.get('maxwidth'), .6, 12)
            if w is None:
                w = 3.2 if t.get('barrier') in {'gate', 'lift_gate', 'swing_gate', 'sliding_gate'} else 1.4
            opening_ids[e['id']] = w
            gate_bins[next(grid_bins(xz, xz))].append((xz, w))
        if e['type'] != 'way' or t.get('building') not in HOME:
            continue
        for a, b in zip(e['nodes'], e['nodes'][1:]):
            if a not in nodes or b not in nodes:
                continue
            p, q = point(a), point(b)
            for cell in grid_bins(p, q, NEAR_HOME+4):
                home_bins[cell].append((p, q))

    walls, total, with_height = [], 0, 0
    omitted = collections.Counter()
    active_ids = set()
    for e in sorted((e for e in elements if e['type'] == 'way' and
                    e['tags'].get('barrier') == 'wall'), key=lambda e:e['id']):
        t, ns = e['tags'], e['nodes']
        total += 1
        with_height += int('height' in t)
        if (t.get('wall') == 'noise_barrier' or t.get('material') == 'plastic' or
            t.get('area') == 'yes' or t.get('building') or t.get('historic') or
            t.get('indoor') == 'yes' or t.get('location') in ('underground','roof','rooftop') or
            t.get('layer','0') != '0' or t.get('bridge') not in (None,'no') or
            t.get('tunnel') not in (None,'no') or t.get('disused') == 'yes'):
            omitted['non-ground/masonry-line use'] += 1
            continue
        if len(ns) < 2 or any(n not in nodes for n in ns):
            omitted['incomplete geometry'] += 1
            continue
        height = metres(t.get('height'), .25, 4.5)
        if 'height' in t and height is None:
            omitted['unsupported mapped height'] += 1
            continue
        kind = ('stone' if t.get('wall') in ('stone','dry_stone') or t.get('material') == 'stone'
                else 'concrete' if 'concrete' in (t.get('wall'), t.get('material'))
                else 'masonry')
        if height is None:
            height = {'stone':1.2, 'concrete':1.55, 'masonry':1.4}[kind]
        depth = metres(t.get('width'), .12, .65) or (.35 if kind == 'stone' else .24)

        before = len(walls)
        for i, (na, nb) in enumerate(zip(ns, ns[1:])):
            a, b = point(na), point(nb)
            length = math.dist(a, b)
            if length < .35:
                continue
            gaps = []
            if na in opening_ids:
                gaps.append((0, opening_ids[na]/2+.15))
            if nb in opening_ids:
                gaps.append((length-opening_ids[nb]/2-.15, length))
            for cell in grid_bins(a, b, .3):
                for p, w in gate_bins.get(cell, ()):
                    if distance(p, a, b) <= .27:
                        centre = length*along(p, a, b)
                        gaps.append((centre-w/2-.15, centre+w/2+.15))
            for start, end in subtract_openings(length, gaps):
                slices = max(1, math.ceil((end-start)/MAX_PANEL))
                for j in range(slices):
                    p = at(a, b, (start+(end-start)*j/slices)/length)
                    q = at(a, b, (start+(end-start)*(j+1)/slices)/length)
                    centre = at(p, q, .5)
                    # Context indicates near mapped dwellings, NOT that a wall's owner is identified.
                    h = home_bins.get(next(grid_bins(centre, centre)), ())
                    if not any(distance(centre, m, n) <= NEAR_HOME for m,n in h):
                        partial_walls['panel without mapped residential context'] += 1
                        continue
                    if math.dist(p, q) < .35:
                        continue
                    walls.append([e['id'], i, *[round(x,2) for x in (*p,*q)],
                                  height, depth, kind, 'height' in t])
        if len(walls) > before:
            active_ids.add(e['id'])
        else:
            omitted['no renderable panel near tagged dwelling'] += 1

    return walls, dict(sha256=digest, bbox=raw['selection']['bbox'],
                       acquiredAt=raw['receipts'][-1]['acquiredAt'], license='ODbL-1.0',
                       attribution='© OpenStreetMap contributors',
                       mappedWays=total, mappedHeightTags=with_height,
                       selectedWays=len(active_ids), panels=len(walls),
                       omissions=dict(omitted), skippedPanels=dict(partial_walls))


def main(source, result):
    manifest = json.loads((source/'source.osm.json.gz.parts.json').read_text())
    payload = []
    for part in manifest['parts']:
        b = (source/part['file']).read_bytes()
        if len(b) != part['bytes'] or hashlib.sha256(b).hexdigest() != part['sha256']:
            raise ValueError(f"Archive checksum failed for {part['file']}")
        payload.append(b)
    payload = b''.join(payload)
    if hashlib.sha256(payload).hexdigest() != manifest['sha256']:
        raise ValueError('Archive checksum failed')
    walls, provenance = build(json.loads(gzip.decompress(payload)), manifest['sha256'])
    out = '// Generated by build-tirana-perimeter-walls.py; OpenStreetMap contributors, ODbL 1.0.\n'
    out += 'export const WALL_SOURCE=' + json.dumps(provenance, ensure_ascii=False, separators=(',',':')) + ';\n'
    out += 'export const WALL_PANELS=[\n' + ''.join(json.dumps(w,separators=(',',':'))+',\n' for w in walls) + '];\n'
    result.write_text(out, encoding='utf-8')
    print(json.dumps(provenance, ensure_ascii=False))


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'assets-source/tirana-urban',
         pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'webapp/src/games/tirana-environment/mappedPerimeterWallData.mjs')

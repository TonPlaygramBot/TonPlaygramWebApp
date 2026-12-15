"""Check September barrier spans or source new boundaries from the pinned December Albania extract.

python webapp/scripts/extract-tirana-boundary-extensions.py albania.osm.pbf candidates.json
"""
import argparse
from collections import defaultdict
import hashlib
import importlib.util
import json
from pathlib import Path

import osmium

DECEMBER = '93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'
spec = importlib.util.spec_from_file_location('boundaries', Path(__file__).with_name('build-tirana-mapped-boundaries.py'))
boundaries = importlib.util.module_from_spec(spec)
spec.loader.exec_module(boundaries)
geo = boundaries.W


# The two courts already rendered in Ali Demi. Neither was tagged as a
# fence in September and one footprint changed, so never reuse old corners.
PITCHES = {382264779: 7, 1123612795: 2}


# December alignments of previously unrendered ways. Preserve the early
# layers' geometry if a mapped fence has moved between the two extracts.
COURTYARDS = {
    1292681654: 2, 1359386507: 3, 1491195130: 2, 1558799739: 1,
    1568512683: 1, 1568597590: 1, 1568610790: 1, 1571781260: 1, 1572032208: 1,
}


def extract(source, frontage=False, reach=120, pitches=False, courtyards=False):
    if hashlib.sha256(source.read_bytes()).hexdigest() != DECEMBER:
        raise ValueError('Unexpected Geofabrik Albania snapshot')
    archive = boundaries.read_pin(boundaries.ROOT / 'assets-source/tirana-urban')
    # Only mapped fences or walls qualify. The wider context includes the far
    # sides of longer blocks. All previous exclusions and openings still apply.
    new_ways, new_nodes = {}, {}
    candidates = set()
    reviewed = PITCHES if pitches else COURTYARDS if courtyards else {}
    if not reviewed:
        batch = boundaries.prepare(archive, boundaries.PIN, residential_frontage=frontage, residential_returns=not frontage, return_context=reach)
        candidates = {r[0] for r in batch['rows']}
    ways = {w['id']: w for w in archive['elements'] if w['type'] == 'way' and w['id'] in candidates}
    refs = {n for way in ways.values() for n in way['nodes']}
    nodes = {n['id']: n for n in archive['elements'] if n['type'] == 'node' and n['id'] in refs}
    matches, openings = {}, defaultdict(list)
    for feature in (osmium.FileProcessor(str(source), osmium.osm.NODE | osmium.osm.WAY)
                    .with_locations().with_filter(osmium.filter.KeyFilter('barrier', 'entrance', 'highway'))):
        tags = feature.tags
        if feature.is_node():
            if (tags.get('entrance') or tags.get('highway') == 'crossing'
                    or tags.get('barrier') in geo.OPENINGS):
                p = geo.project({'lat': feature.location.lat, 'lon': feature.location.lon})
                width = geo.metres(tags.get('width') or tags.get('maxwidth'), .6, 12) or 3.2
                openings[next(geo.grid_bins(p, p))].append((p, width))
            continue
        if reviewed:
            if feature.id not in reviewed:
                continue
            if (feature.version != reviewed[feature.id] or tags.get('barrier') not in ('fence', 'wall')
                    or tags.get('fixme') or (tags.get('barrier') == 'wall' and tags.get('fence_type'))):
                raise ValueError('Unreviewed boundary')
            if pitches and (tags.get('barrier') != 'fence' or tags.get('sport') != 'soccer'
                            or tags.get('leisure') != 'pitch'):
                raise ValueError('Unreviewed pitch boundary')
            refs = [n.ref for n in feature.nodes]
            new_ways[feature.id] = dict(id=feature.id, type='way', nodes=refs, tags=dict(tags))
            for i, n in enumerate(feature.nodes):
                new_nodes[n.ref] = dict(id=n.ref, type='node', lat=n.lat, lon=n.lon)
                if i:
                    matches[feature.id, i-1] = tags.get('fence_type')
            continue
        old = ways.get(feature.id)
        if not old or old['nodes'] != [n.ref for n in feature.nodes]:
            continue
        if tags.get('fixme') or (tags.get('barrier') == 'wall' and tags.get('fence_type')):
            continue
        if old['tags'] != dict(tags) and not (
                old['tags'] == {'barrier':'fence'} and dict(tags) == {'barrier':'fence','fence_type':'railing'}):
            continue
        aligned = [n.location.valid() and nodes[n.ref]['lat'] == n.lat and nodes[n.ref]['lon'] == n.lon
                   for n in feature.nodes]
        for i in range(len(aligned)-1):
            if aligned[i] and aligned[i+1]:
                matches[feature.id, i] = tags.get('fence_type')

    if reviewed:
        if new_ways.keys() != reviewed.keys():
            raise ValueError('Missing reviewed boundary')
        # Keep the original streets, exclusions and tagged entrances. Use
        # synthetic node IDs solely to isolate the updated boundary geometry.
        for way in new_ways.values():
            way['nodes'] = [-n for n in way['nodes']]
        for node in new_nodes.values():
            node['id'] *= -1
        archive['elements'] = [e for e in archive['elements'] if e['type'] != 'way' or e['id'] not in reviewed]
        installed = {e['id'] for e in archive['elements'] if e['type'] == 'way'
                     and e['tags'].get('barrier') in ('fence', 'wall')}
        archive['elements'].extend(new_nodes.values())
        archive['elements'].extend(new_ways.values())
        batch = boundaries.prepare(archive, boundaries.PIN, installed, residential_frontage=True)
        if courtyards:
            returns = boundaries.prepare(archive, boundaries.PIN, installed,
                                         residential_returns=True, return_context=120)
            batch['rows'].extend(returns['rows'])
    rows = []
    for row in batch['rows']:
        edge = tuple(row[:2])
        if edge not in matches:
            continue
        a, b = row[2:4], row[4:6]
        if any(geo.distance(p, a, b) < width/2 + .55
               for cell in geo.grid_bins(a, b, 7) for p, width in openings.get(cell, ())):
            continue
        if matches[edge] == 'railing':
            row[8] = 'metal-rail'
        rows.append(row)
    return {'rows': rows, 'provenance': {'sha256': boundaries.PIN,'comparison': DECEMBER}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--courtyards', action='store_true', help='Use December walls and fences on additional ways')
    mode.add_argument('--pitches', action='store_true', help='Use December-only fence tags on the two Ali Demi pitches')
    mode.add_argument('--outer', action='store_true', help='Include the far sides of larger blocks')
    mode.add_argument('--frontage', action='store_true', help='Check spans next to housing and along street frontages')
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    args.target.write_text(json.dumps(extract(args.source, args.frontage, 300 if args.outer else 120, args.pitches, args.courtyards), separators=(',', ':')))

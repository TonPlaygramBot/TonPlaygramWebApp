"""Recheck OSM yard boundaries in Geofabrik Albania, preserving the archived street mask.

python -B webapp/scripts/extract-tirana-yard-enclosures.py albania.osm.pbf spans.json
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location('boundaries', Path(__file__).with_name('build-tirana-mapped-boundaries.py'))
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)
geo = B.W
DECEMBER = '93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'
BARRIERS = {'wall', 'fence', 'hedge'}
# Longer returns and central metalwork checked against the December ways.
# Keep the broader street search limited to these mapped alignments.
RETURNS = {1174129014, 1292681654, 1359386507, 1558799739, 1572032203, 1572032208}


def extract(source):
    import osmium
    with source.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != DECEMBER:
            raise ValueError('Expected the December 12, 2026 Geofabrik Albania snapshot')
    archive = B.read_pin(B.ROOT / 'assets-source/tirana-urban')
    # Keep September streets, sensitive-site buffers and entrance clearances.
    # A superseded barrier must never become a second physical line.
    archive['elements'] = [e for e in archive['elements'] if e['type'] != 'way'
                           or e['tags'].get('barrier') not in BARRIERS]
    west, south, east, north = archive['selection']['bbox']
    nodes, ways, gates, context = {}, [], [], []
    keys = ('barrier', 'entrance', 'highway', 'building', 'amenity', 'military', 'government',
            'landuse', 'office', 'diplomatic', 'embassy', 'security', 'aeroway', 'power', 'man_made')
    records = osmium.FileProcessor(str(source), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for obj in records.with_filter(osmium.filter.KeyFilter(*keys)):
        if obj.is_node():
            if not (west < obj.location.lon < east and south < obj.location.lat < north):
                continue
            tags = dict(obj.tags)
            if tags.get('barrier') in geo.OPENINGS or tags.get('entrance') or tags.get('highway') == 'crossing':
                width = geo.metres(tags.get('width') or tags.get('maxwidth'), .6, 12)
                width = width or (3.2 if tags.get('barrier') in B.OPEN_VEHICLE else 1.4)
                # Treat crossing nodes and all tagged openings as exclusions.
                if tags.get('barrier') not in geo.OPENINGS:
                    tags['entrance'] = 'yes'
            elif not B.sensitive(tags):
                continue
            node = dict(type='node', id=-obj.id, lat=obj.location.lat, lon=obj.location.lon, tags=tags)
            nodes[node['id']] = node
            if tags.get('barrier') == 'gate':
                gates.append([*geo.project(node), width])
            continue
        if not obj.nodes or not obj.nodes[0].location.valid():
            continue
        first = obj.nodes[0]
        if not (west < first.lon < east and south < first.lat < north):
            continue
        tags = dict(obj.tags)
        physical = tags.get('barrier') in BARRIERS
        if physical:
            if tags.get('fixme') or tags.get('sport') or tags.get('leisure') or tags.get('landuse') == 'construction':
                continue
        extra = (not physical and tags.get('building') not in geo.HOME and not B.sensitive(tags)
                 and tags.get('landuse') != 'education' and tags.get('barrier') not in geo.OPENINGS)
        if extra and tags.get('highway') not in ('residential', 'living_street') and tags.get('landuse') != 'residential':
            continue
        if not all(n.location.valid() for n in obj.nodes):
            continue
        # Negative temporary refs keep revised nodes separate from September.
        refs = []
        for n in obj.nodes:
            refs.append(-n.ref)
            if -n.ref not in nodes:
                nodes[-n.ref] = dict(type='node', id=-n.ref, lat=n.lat, lon=n.lon, tags={})
        (context if extra else ways).append(dict(type='way', id=obj.id if physical else -obj.id, nodes=refs, tags=tags))
    archive['elements'].extend(nodes.values())
    archive['elements'].extend(ways)
    batch = B.prepare(archive, B.PIN, yard_enclosures=True)
    # The previous 55 m pass keeps priority, including its entrance cuts.
    # The extra streets supply context only. Neither snapshot provides
    # evidence for a fence along a road or parcel without a barrier way.
    archive['elements'].extend(context)
    outer = B.prepare(archive, B.PIN, yard_enclosures=True, return_context=120)
    original = set(map(tuple, batch['rows']))
    batch['returns'] = [r for r in outer['rows'] if r[0] in RETURNS and tuple(r) not in original]
    batch['plainFences'] = sorted(set(batch['plainFences']) | (RETURNS & set(outer['plainFences'])))
    batch['provenance']['comparison'] = DECEMBER
    batch['gates'] = gates
    return batch


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    result = extract(args.source)
    args.target.write_text(json.dumps(result, separators=(',', ':')))
    print(result['provenance'], len(result['gates']))

#!/usr/bin/env python3
"""Queue source-backed wall / gate checks; never infer a private perimeter."""
import argparse
import collections
import gzip
import hashlib
import json
import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
HOUSE = {'house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'villa'}
GATE = {'gate', 'sliding_gate', 'swing_gate', 'lift_gate', 'kissing_gate'}
NON_HOME_KEYS = ('office', 'amenity', 'diplomatic', 'military', 'leisure', 'shop',
                 'industrial', 'parking', 'healthcare', 'man_made', 'tourism')
NON_HOME_LANDUSE = {'industrial', 'military', 'retail', 'commercial', 'cemetery',
                   'railway', 'education', 'religious', 'recreation_ground'}
CELL, LIMIT = 64, 25


def non_house(tags):
    return (any(tags.get(key) for key in NON_HOME_KEYS)
            or tags.get('landuse') in NON_HOME_LANDUSE)


def read_archive(directory):
    manifest = json.loads((directory/'source.osm.json.gz.parts.json').read_text())
    parts = []
    for part in manifest['parts']:
        chunk = (directory/part['file']).read_bytes()
        if (len(chunk) != part['bytes'] or
                hashlib.sha256(chunk).hexdigest() != part['sha256']):
            raise ValueError('Archive part checksum mismatch: '+part['file'])
        parts.append(chunk)
    packed = b''.join(parts)
    if hashlib.sha256(packed).hexdigest() != manifest['sha256']:
        raise ValueError('Archive checksum mismatch')
    return json.loads(gzip.decompress(packed)), manifest['sha256']


def xy(node):
    latitude = 41.3275
    return ((node['lon']-19.8188)*111320*math.cos(math.radians(latitude)),
            (node['lat']-latitude)*111320)


def distance(x, z, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]
    dd = dx*dx+dz*dz
    t = min(1, max(0, ((x-a[0])*dx+(z-a[1])*dz)/dd)) if dd else 0
    return math.hypot(x-a[0]-t*dx, z-a[1]-t*dz)


def cells(a, b, pad):
    for x in range(math.floor((min(a[0],b[0])-pad)/CELL),
                   math.floor((max(a[0],b[0])+pad)/CELL)+1):
        for z in range(math.floor((min(a[1],b[1])-pad)/CELL),
                       math.floor((max(a[1],b[1])+pad)/CELL)+1):
            yield (x,z)


def review(elements):
    ways = [e for e in elements if e['type']=='way']
    nodes = {e['id']:e for e in elements if e['type']=='node'}
    gates = {i for i,n in nodes.items() if n['tags'].get('barrier') in GATE}
    home_index, roads = collections.defaultdict(list), collections.defaultdict(list)
    for w in ways:
        ns, t = w['nodes'],w['tags']
        if t.get('highway'):
            for i in gates.intersection(ns):
                roads[i].append(w)
        if t.get('building') not in HOUSE or non_house(t):
            continue
        for a,b in zip(ns,ns[1:]):
            if a not in nodes or b not in nodes:
                continue
            p,q = xy(nodes[a]), xy(nodes[b])
            for bucket in cells(p,q,LIMIT):
                home_index[bucket].append((p,q))

    mapped = [w for w in ways if w['tags'].get('barrier')=='wall']
    blocked = {w['id'] for w in mapped if non_house(w['tags'])}
    with_gate = [w for w in mapped if gates.intersection(w['nodes'])]
    rows = []
    for w in with_gate:
        if (w['id'] in blocked or len(w['nodes'])<2 or
                any(i not in nodes for i in w['nodes'])):
            continue
        for i in sorted(gates.intersection(w['nodes'])):
            gate = nodes[i]
            if gate['tags'].get('access') in {'customers','delivery','permissive'}:
                continue
            connected = roads.get(i,())
            if any(r['tags'].get('service')=='parking_aisle' or
                   r['tags'].get('access') in {'customers','delivery'}
                   for r in connected):
                continue
            x,z = xy(gate)
            near = home_index.get((math.floor(x/CELL), math.floor(z/CELL)),())
            d = min((distance(x,z,a,b) for a,b in near), default=math.inf)
            if d > LIMIT:
                continue
            drives = [r for r in connected if r['tags'].get('service')=='driveway']
            rows.append({
                'wallWay':w['id'], 'gateNode':i,
                'distanceToMappedHouseEdgeM':round(d,1),
                'connectedDrivewayWays':[r['id'] for r in drives],
                'state':'unreviewed-public-street-view',
                'promoteOnlyWith':['dated public street view','unambiguous house frontage',
                                   'actual wall and opening','licensed geometry']
            })
    return dict(counts=dict(mappedWallWays=len(mapped),explicitNonHomeWays=len(blocked),
                           gateLinkedWays=len(with_gate),candidates=len(rows),
                           verifiedHouseProperties=0), candidates=rows)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=pathlib.Path,
                        default=ROOT/'assets-source/tirana-urban')
    args=parser.parse_args()
    archive,digest=read_archive(args.source)
    result=review(archive['elements'])
    result['source']={'sha256':digest,'acquiredAt':archive['receipts'][-1]['acquiredAt'],
                      'license':'ODbL-1.0','attribution':'© OpenStreetMap contributors'}
    print(json.dumps(result,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()

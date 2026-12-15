"""Find mapped gates present at the same point in both Tirana snapshots."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import runpy

import osmium

source = runpy.run_path(str(Path(__file__).with_name('extract-tirana-boundary-extensions.py')))
B = source['boundaries']
W = B.W


def direction(point, neighbours):
    """Mean tangent at a gate, rejecting forks and significant bends."""
    rays = []
    for p in neighbours:
        length = math.dist(point, p)
        if length < .25:
            return None
        rays.append(tuple((p[i]-point[i])/length for i in (0, 1)))
    if len(rays) == 1:
        return rays[0]
    if len(rays) == 2 and math.dist(*rays) > 1.97:
        dx, dz = (rays[0][i]-rays[1][i] for i in (0, 1))
        length = math.hypot(dx, dz)
        return dx/length, dz/length
    return None


def eligible(tags):
    return (tags.get('barrier') == 'gate' and B.ground_line(tags)
            and not B.sensitive(tags) and tags.get('access') in (None, 'yes', 'permissive')
            and not any(tags.get(k) for k in ('fixme', 'width', 'maxwidth', 'height', 'locked')))


def extract(path):
    if sha256(path.read_bytes()).hexdigest() != source['DECEMBER']:
        raise ValueError('Unexpected Geofabrik Albania snapshot')
    elements = B.read_pin(B.ROOT/'assets-source/tirana-urban')['elements']
    nodes = {e['id']: e for e in elements if e['type'] == 'node'}
    ways = {e['id']: e for e in elements if e['type'] == 'way'}
    gates = {}
    for item in osmium.FileProcessor(str(path), osmium.osm.NODE).with_filter(osmium.filter.KeyFilter('barrier')):
        e = nodes.get(item.id)
        if (e and eligible(item.tags) and e['tags'] == dict(item.tags)
                and (e['lat'], e['lon']) == (item.lat, item.lon)):
            gates[item.id] = W.project(e)

    def shape(e):
        if e['type'] == 'node':
            return [W.project(e)]
        if e['type'] == 'way':
            return [W.project(nodes[n]) for n in e['nodes'] if n in nodes]
        return [p for m in e['members'] if m['type'] in ('way', 'node')
                for index in [ways if m['type'] == 'way' else nodes]
                if m['ref'] in index for p in shape(index[m['ref']])]

    blocked, context, areas, links = (defaultdict(list) for _ in range(4))
    for e in elements:
        tags = e.get('tags', {})
        if B.sensitive(tags) or tags.get('landuse') == 'education':
            points = shape(e)
            if points:
                lo = tuple(min(v)-85 for v in zip(*points))
                hi = tuple(max(v)+85 for v in zip(*points))
                for cell in W.grid_bins(lo, hi):
                    blocked[cell].append((*lo, *hi))
        if e['type'] != 'way':
            continue
        refs = e['nodes']
        if tags.get('barrier') or tags.get('highway') or tags.get('building'):
            for i, ref in enumerate(refs):
                if ref in gates:
                    links[ref].append((e, i))
        if len(refs)<2 or tags.get('access') in B.RESTRICTED:
            continue
        if (tags.get('building') in W.HOME or tags.get('highway') in ('residential', 'living_street')) and all(n in nodes for n in refs):
            points = shape(e)
            reach = B.HOME_CONTEXT if tags.get('building') in W.HOME else B.RETURN_CONTEXT
            for a, b in zip(points, points[1:]):
                for cell in W.grid_bins(a, b, reach):
                    context[cell].append((a, b, reach))
        if tags.get('landuse') == 'residential' and refs[0] == refs[-1] and len(refs) >= 4:
            points = shape(e)
            if len(points) == len(refs):
                for cell in W.grid_bins(tuple(map(min, zip(*points))), tuple(map(max, zip(*points)))):
                    areas[cell].append(points)

    rows = []
    for node, p in sorted(gates.items()):
        cell = next(W.grid_bins(p, p))
        if any(x <= p[0] <= u and z <= p[1] <= v for x, z, u, v in blocked[cell]):
            continue
        if not (any(W.distance(p, a, b) <= reach for a, b, reach in context[cell])
                or any(B.inside(p, polygon) for polygon in areas[cell])):
            continue
        axis, road = [], []
        kinds = set()
        for way, i in links[node]:
            t, refs = way['tags'], way['nodes']
            if (t.get('building') or t.get('access') in B.RESTRICTED or t.get('layer', '0') != '0'
                    or t.get('tunnel') or t.get('bridge') or t.get('fixme') or B.sensitive(t)):
                break
            if t.get('barrier') in ('fence', 'wall') and B.ground_line(t):
                target = axis
            elif t.get('highway') in ('service', 'footway', 'path') and not t.get('barrier'):
                kinds.add('drive' if t['highway'] == 'service' else 'walk')
                target = road
            else:
                break
            adjacent = [refs[j] for j in (i-1, i+1) if 0 <= j < len(refs)]
            if any(ref not in nodes for ref in adjacent):
                break
            target.extend(W.project(nodes[ref]) for ref in adjacent)
        else:
            if len(kinds) > 1:
                continue
            tangent = direction(p, axis or road)
            if tangent:
                dx, dz = tangent
                if not axis:
                    dx, dz = -dz, dx
                rows.append([node, *p, dx, dz, next(iter(kinds), 'free'), bool(axis)])
    return {'archive': B.PIN, 'comparison': source['DECEMBER'], 'rows': rows}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    data = extract(args.source)
    print(len(data['rows']), 'eligible gate nodes')
    args.output.write_text(json.dumps(data))

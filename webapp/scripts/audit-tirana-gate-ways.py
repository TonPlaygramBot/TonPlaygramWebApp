#!/usr/bin/env python3
"""Read-only review queue for OSM gates mapped as ways, not just nodes."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2] / 'assets-source/tirana-urban'
GATES = {'gate', 'swing_gate', 'sliding_gate'}
FLANKS = {'wall', 'retaining_wall', 'fence'}
LIMITED = {'no', 'permit', 'customers', 'delivery', 'permissive', 'military'}
NON_HOME = ('amenity', 'office', 'diplomatic', 'military', 'shop', 'healthcare',
            'industrial', 'tourism', 'leisure')


def read_archive(directory):
    manifest = json.loads((directory / 'source.osm.json.gz.parts.json').read_text())
    parts = []
    for part in manifest['parts']:
        chunk = (directory / part['file']).read_bytes()
        if len(chunk) != part['bytes'] or hashlib.sha256(chunk).hexdigest() != part['sha256']:
            raise ValueError(f"Archive part checksum mismatch: {part['file']}")
        parts.append(chunk)
    packed = b''.join(parts)
    sha = hashlib.sha256(packed).hexdigest()
    if len(packed) != manifest['bytes'] or sha != manifest['sha256']:
        raise ValueError('Archive checksum mismatch')
    return json.loads(gzip.decompress(packed)), sha


def xy(node, origin):
    return ((node['lon'] - origin['lon']) * 111320 * math.cos(math.radians(origin['lat'])),
            (node['lat'] - origin['lat']) * 111320)


def gate_way_queue(elements):
    ways = [e for e in elements if e['type'] == 'way']
    nodes = {e['id']: e for e in elements if e['type'] == 'node'}
    gate_ways = [w for w in ways if w.get('tags', {}).get('barrier') in GATES]
    end_ids = {n for g in gate_ways for n in (*g.get('nodes', ())[:1], *g.get('nodes', ())[-1:])}
    incident = defaultdict(list)
    for w in ways:
        tags = w.get('tags', {})
        if tags.get('barrier') not in FLANKS and not tags.get('highway'):
            continue
        for i in end_ids.intersection(w.get('nodes', ())):
            incident[i].append(w)
    rows = []
    for g in sorted(gate_ways, key=lambda w: w['id']):
        ns = g.get('nodes', ())
        tags = g.get('tags', {})
        reason = 'unreviewed-dated-street-view'
        measured = None
        both_mapped_boundaries = False
        has_terminal_pair = False
        if len(ns) < 2 or ns[0] == ns[-1] or any(i not in nodes for i in ns):
            reason = 'not-open-gate-line'
        else:
            start, end = ns[0], ns[-1]
            points = [xy(nodes[i], nodes[start]) for i in ns]
            x, z = points[-1]
            measured = math.hypot(x, z)
            boundaries = [[w for w in incident[i] if w.get('tags', {}).get('barrier') in FLANKS]
                          for i in (start, end)]
            both_mapped_boundaries = all(boundaries)
            flanks = [[w for w in group if len(w['nodes']) >= 2 and
                       at in (w['nodes'][0], w['nodes'][-1])]
                      for at, group in zip((start, end), boundaries)]
            has_terminal_pair = any(l['id'] != r['id'] for l in flanks[0] for r in flanks[1])
            context = incident[start] + incident[end]
            legs = [w.get('tags', {}) for w in context]
            if (any(tags.get(k) in LIMITED for k in ('access', 'foot', 'vehicle', 'motor_vehicle'))
                    or any(t.get(k) for t in [tags] + legs for k in NON_HOME)
                    or any(t.get('service') == 'parking_aisle' for t in legs)):
                reason = 'restricted-or-non-residential-context'
            elif not both_mapped_boundaries:
                reason = 'missing-opposing-mapped-boundary'
            elif not has_terminal_pair:
                reason = 'ambiguous-through-boundary'
            elif not .9 <= measured <= 5.2:
                reason = 'opening-outside-supported-width'
            elif any(abs(px * z - pz * x) / measured > .2 or
                     not 0 <= (px * x + pz * z) / measured <= measured
                     for px, pz in points[1:-1]):
                reason = 'gate-line-not-straight'
        rows.append({'osmGateWay': g['id'], 'state': reason,
                     'spanM': None if measured is None else round(measured, 2),
                     'pairedMappedBoundaries': both_mapped_boundaries,
                     'distinctTerminalFlanks': has_terminal_pair})
    return {
        'counts': {'mappedGateWays': len(rows),
                   'pairedMappedBoundaries': sum(r['pairedMappedBoundaries'] for r in rows),
                   'newManualReviewRows': sum(r['state'] == 'unreviewed-dated-street-view' for r in rows),
                   'verifiedPlacements': 0},
        'review': rows
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=SOURCE)
    args = parser.parse_args()
    archive, sha = read_archive(args.source)
    report = gate_way_queue(archive['elements'])
    report['source'] = {'sha256': sha, 'license': 'ODbL-1.0',
                        'attribution': '© OpenStreetMap contributors'}
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()

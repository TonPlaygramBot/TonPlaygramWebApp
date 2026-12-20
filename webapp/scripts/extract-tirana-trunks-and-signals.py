"""Export public vegetation and signal tags from the pinned Albanian extract.

Requires pyosmium for this offline step only. Pass the temporary JSON file to
webapp/scripts/tirana/compileStreetNodes.mjs. No map service is queried at runtime.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

import osmium

DIGEST = '93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'
ORIGIN = 41.3275, 19.8188
TREES = ('height', 'diameter_crown', 'leaf_type', 'leaf_cycle', 'genus', 'species')
SIGNALS = ('highway', 'traffic_signals:direction', 'crossing', 'traffic_signals')


def extract(source):
    with source.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != DIGEST:
            raise ValueError('The Albania extract must match the reviewed source.')
    east = 111_320 * math.cos(math.radians(ORIGIN[0]))
    trees, signals = [], []
    for node in osmium.FileProcessor(source, osmium.osm.NODE):
        loc = node.location
        if not loc.valid() or not (19.758 < loc.lon < 19.863 and 41.299 < loc.lat < 41.36):
            continue
        tree = node.tags.get('natural') == 'tree'
        if not tree and node.tags.get('highway') != 'traffic_signals':
            continue
        if node.tags.get('layer', '0') != '0' or node.tags.get('indoor') == 'yes':
            continue
        if tree and ('amenity' in node.tags or node.tags.get('location') == 'roof'):
            continue
        x, z = round((loc.lon - ORIGIN[1])*east, 2), round((ORIGIN[0] - loc.lat)*111_320, 2)
        if not (-5000 <= x <= 3600 and -3500 <= z <= 3100):
            continue
        tags = {k: node.tags[k] for k in (TREES if tree else SIGNALS) if k in node.tags}
        (trees if tree else signals).append([node.id, node.version, x, z, tags])
    return dict(sha256=DIGEST, trees=sorted(trees), signals=sorted(signals))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    data = extract(args.source)
    args.output.write_text(json.dumps(data, separators=(',', ':')), encoding='utf-8')
    print(len(data['trees']), 'trees and', len(data['signals']), 'traffic controls')

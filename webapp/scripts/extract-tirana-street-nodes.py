"""Compact offline input for the shop and Lana placement compilers.

Only the OSM public point attributes required by the two planners leave this
process. The source digest and object versions allow a new run to be audited.
"""
import hashlib
import json
from pathlib import Path
import sys

import osmium


def extract(path):
    source = osmium.FileProcessor(str(path), osmium.osm.NODE)
    points = []
    for node in source:
        if not node.location.valid() or not (41.298 < node.lat < 41.360 and 19.758 < node.lon < 19.863):
            continue
        tags = node.tags
        if not (tags.get('shop') or tags.get('amenity') in {
                'bench', 'pharmacy', 'bar', 'pub', 'cafe', 'fast_food', 'restaurant', 'ice_cream'
                } or tags.get('natural') == 'tree' or tags.get('highway') == 'street_lamp'):
            continue
        keep = ('name', 'shop', 'amenity', 'natural', 'highway', 'disused', 'abandoned',
                'location', 'indoor', 'access', 'layer', 'level', 'direction')
        points.append(dict(type='node', id=node.id, version=node.version, lat=node.lat,
                           lon=node.lon, tags={k: tags[k] for k in keep if k in tags}))
    return dict(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                timestamp=source.header.get('osmosis_replication_timestamp'),
                attribution='© OpenStreetMap contributors, ODbL 1.0', elements=points)


if __name__ == '__main__':
    json.dump(extract(Path(sys.argv[1])), sys.stdout, ensure_ascii=False)

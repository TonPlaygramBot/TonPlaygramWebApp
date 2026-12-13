"""Distil public and education footprints from an offline Albania extract."""
import hashlib
import json
import math
import sys

import osmium

EDUCATION = {'school': 'school', 'university': 'university',
             'college': 'university', 'kindergarten': 'kindergarten'}
CIVIC = {'government', 'townhall', 'fire_station', 'police', 'prison'}
EAST = 111320 * math.cos(math.radians(41.3275))


def xy(node):
    return [round((node.lon - 19.8188) * EAST, 2), round((41.3275 - node.lat) * 111320, 2)]


class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rows = []

    def way(self, way):
        if not way.is_closed() or len(way.nodes) < 4:
            return
        node = way.nodes[0]
        if not (19.75 < node.lon < 19.88 and 41.285 < node.lat < 41.372):
            return
        for tag in ('amenity', 'office', 'building'):
            value = way.tags.get(tag)
            style = 'civic' if value in CIVIC else EDUCATION.get(value)
            if style:
                self.rows.append([str(way.id), style, bool(way.tags.get('building')),
                                  [xy(n) for n in way.nodes][:-1]])
                return


if __name__ == '__main__':
    reader = Reader()
    reader.apply_file(sys.argv[1], locations=True)
    with open(sys.argv[1], 'rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    json.dump({'sha256': digest, 'rows': reader.rows}, sys.stdout)

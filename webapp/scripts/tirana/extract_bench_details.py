"""Pipe the local Geofabrik extract's bench finish tags to the offline compiler."""
import hashlib
import math
import json
import sys

import osmium


EAST = 111320 * math.cos(math.radians(41.3275))


class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.tags = {}

    def node(self, node):
        if node.tags.get('amenity') != 'bench':
            return
        if 19.75 < node.location.lon < 19.88 and 41.28 < node.location.lat < 41.38:
            keys = ['direction', 'backrest', 'material', 'seats', 'length', 'colour', 'armrest']
            if any(key in node.tags for key in ('indoor', 'level', 'access', 'private')):
                return
            self.tags[node.id] = dict(x=round((node.location.lon - 19.8188) * EAST, 2),
                                      z=round((41.3275 - node.location.lat) * 111320, 2),
                                      **{key: node.tags[key] for key in keys if key in node.tags})


if __name__ == '__main__':
    reader = Reader()
    reader.apply_file(sys.argv[1])
    with open(sys.argv[1], 'rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    json.dump({'sha256': digest, 'tags': reader.tags}, sys.stdout)

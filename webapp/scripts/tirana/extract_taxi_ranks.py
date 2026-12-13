"""Extract Tirana taxi rank nodes and mapped area ways as local-metre JSON lines."""
import json
import math
import sys

import osmium

SCALE = 111320
EAST = SCALE * math.cos(math.radians(41.3275))


def xy(node):
    return round((node.lon - 19.8188) * EAST, 3), round((41.3275 - node.lat) * SCALE, 3)


def local(point):
    return 19.75 < point.lon < 19.88 and 41.284 < point.lat < 41.377


def taxi(tags):
    return any(tags.get(k) == 'taxi' for k in ('amenity', 'parking', 'parking_space'))


class Reader(osmium.SimpleHandler):
    def node(self, node):
        if local(node.location) and taxi(node.tags):
            row = ['node/' + str(node.id), [xy(node.location)], dict(node.tags)]
            print(json.dumps(row, ensure_ascii=False))

    def way(self, way):
        if taxi(way.tags) and way.nodes and local(way.nodes[0]):
            row = ['way/' + str(way.id), [xy(n) for n in way.nodes], dict(way.tags)]
            print(json.dumps(row, ensure_ascii=False))


if __name__ == '__main__':
    Reader().apply_file(sys.argv[1], locations=True)

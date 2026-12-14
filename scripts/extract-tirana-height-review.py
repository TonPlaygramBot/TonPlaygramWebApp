"""Optional OSM height evidence for the offline audit. Requires pyosmium."""
import json
import math
import sys

import osmium


def project(node):
    x = (node.lon - 19.8188) * 111320 * math.cos(math.radians(41.3275))
    z = (41.3275 - node.lat) * 111320
    return [round(x, 2), round(z, 2)]


class Heights(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rows = {}

    def add(self, key, feature, nodes=None):
        tags = {k: feature.tags[k] for k in
                ('height', 'building:levels', 'building', 'building:part', 'name',
                 'building:min_level', 'min_height', 'roof:levels', 'roof:height', 'roof:shape')
                if k in feature.tags}
        outline = []
        if nodes and ('building:levels' in tags or 'height' in tags):
            outline = [project(n) for n in nodes][:-1]
        self.rows[key] = [tags, outline, feature.version]

    def relation(self, relation):
        if 'building' in relation.tags or 'building:part' in relation.tags:
            self.add('relation/' + str(relation.id), relation)

    def way(self, way):
        if not way.is_closed() or len(way.nodes) < 4:
            return
        if not (way.tags.get('building') or way.tags.get('building:part')):
            return
        # Expand the broad pass around the game's exact rectangular bounds.
        start = way.nodes[0]
        if 19.75 < start.lon < 19.88 and 41.285 < start.lat < 41.372:
            self.add(str(way.id), way, way.nodes)


if __name__ == '__main__':
    source = sys.argv[1]
    handler = Heights()
    handler.apply_file(source, locations=True, idx='flex_mem')
    stamp = osmium.io.Reader(source).header().get('osmosis_replication_timestamp')
    json.dump(dict(timestamp=stamp, records=handler.rows), sys.stdout, separators=(',', ':'))

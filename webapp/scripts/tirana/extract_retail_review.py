"""Index only POIs referenced by the game, using an offline Geofabrik PBF."""
import json
import math
import sys
import osmium

KEYS = ("name", "shop", "amenity", "craft", "addr:street", "level", "outdoor_seating")


class Retail(osmium.SimpleHandler):
    def __init__(self, ids):
        super().__init__()
        self.ids = ids
        self.rows = {}

    def collect(self, feature, key, point=None):
        tags = {k: feature.tags[k] for k in KEYS if k in feature.tags}
        self.rows[key] = [point, tags, feature.version]

    def node(self, n):
        key = f"node/{n.id}"
        if key in self.ids:
            self.collect(n, key, [
                round((n.lon - 19.8188) * 111320 * math.cos(math.radians(41.3275)), 2),
                round((41.3275 - n.lat) * 111320, 2)
            ])

    def way(self, w):
        key = f"way/{w.id}"
        if key in self.ids:
            self.collect(w, key)

    def relation(self, r):
        key = f"relation/{r.id}"
        if key in self.ids:
            self.collect(r, key)


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as src:
        review = Retail(set(json.load(src)))
    review.apply_file(sys.argv[2])
    json.dump(review.rows, sys.stdout, ensure_ascii=False)

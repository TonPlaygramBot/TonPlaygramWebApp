"""Assemble closed building ways and relation components for offline QA.

Use pyosmium with Geofabrik's Albania extract. The coordinates follow the
game's existing local projection rounded to centimetres. Only review the
result in tools. It must never add anonymous or speculative boxes at runtime.
"""
import json
import math
import sys

import osmium


EAST = 111320 * math.cos(math.radians(41.3275))
KEYS = {"name", "building", "building:part", "height", "building:levels",
        "building:min_level", "min_height", "location", "layer"}


def project(node):
    return [round((node.lon - 19.8188) * EAST, 2),
            round((41.3275 - node.lat) * 111320, 2)]


class Areas(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rows = {}

    def area(self, area):
        if not (area.tags.get("building") or area.tags.get("building:part")):
            return
        components = []
        for ring in area.outer_rings():
            node = ring[0]
            if not (19.75 < node.lon < 19.88 and 41.285 < node.lat < 41.372):
                continue
            rings = [ring, *area.inner_rings(ring)]
            components.append([list(map(project, r))[:-1] for r in rings])
        if components:
            key = ("" if area.from_way() else "relation/") + str(area.orig_id())
            tags = {k: v for k, v in area.tags if k in KEYS}
            self.rows[key] = [tags, components, area.version]


if __name__ == "__main__":
    handler = Areas()
    handler.apply_file(sys.argv[1], locations=True, idx="flex_mem")
    json.dump(handler.rows, sys.stdout, separators=(",", ":"))

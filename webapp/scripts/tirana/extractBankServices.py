"""Extract the bank/ATM subset of the Geofabrik Albania PBF with pyosmium."""
import json
import math
import sys
import osmium

EAST = 111320 * math.cos(math.radians(41.3275))
FIELDS = {"amenity", "name", "brand", "operator", "short_name", "atm",
          "addr:street", "addr:housenumber", "level", "branch", "indoor"}


def service(feature):
    return feature.tags.get("amenity") in ("bank", "atm") or feature.tags.get("atm") == "yes"


class Services(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rows = []

    def record(self, kind, feature, lon, lat):
        x, z = (lon - 19.8188) * EAST, (41.3275 - lat) * 111320
        if -5000 <= x <= 3600 and -3500 <= z <= 3100:
            tags = {k: v for k, v in feature.tags if k in FIELDS}
            self.rows.append([f"{kind}/{feature.id}", feature.version,
                              round(x, 2), round(z, 2), tags])

    def node(self, node):
        if service(node):
            self.record("node", node, node.location.lon, node.location.lat)

    def way(self, way):
        if service(way):
            # Match the project's centre convention for a closed way.
            if not way.is_closed():
                raise ValueError(f"Review open service way {way.id}")
            nodes = list(way.nodes)[:-1]
            self.record("way", way, sum(n.lon for n in nodes) / len(nodes),
                        sum(n.lat for n in nodes) / len(nodes))

    def relation(self, relation):
        if service(relation):
            raise ValueError(f"Review additional service relation {relation.id}")


if __name__ == "__main__":
    services = Services()
    services.apply_file(sys.argv[1], locations=True, idx="flex_mem")
    json.dump(services.rows, sys.stdout, ensure_ascii=False, separators=(",", ":"))

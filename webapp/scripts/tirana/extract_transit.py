"""Extract mapped urban stops, stands and their bus relation refs, one row per line."""
import json
import math
import sys
import osmium


class Transit(osmium.SimpleHandler):
    def node(self, node):
        lon, lat = node.location.lon, node.location.lat
        if not (19.75 < lon < 19.88 and 41.284 < lat < 41.377):
            return
        tags = node.tags
        if tags.get("highway") != "bus_stop" and tags.get("amenity") != "bicycle_parking":
            return
        x = (lon - 19.8188) * 111320 * math.cos(math.radians(41.3275))
        z = (41.3275 - lat) * 111320
        print(json.dumps([node.id, round(x, 3), round(z, 3), dict(tags)], ensure_ascii=False))

    def relation(self, rel):
        # Four Tirana city services carry the alternate network name. Keep
        # exact identities so an identically named service elsewhere cannot
        # leak into the game as new Albania extracts are reviewed.
        alternate = (
            rel.tags.get("network") == "Transporti Publik Urban"
            and rel.tags.get("operator") == "Shoqata Kombëtare e Transportit Qytetës"
            and rel.tags.get("ref") == {7516807:"L11", 7517386:"L11", 7826235:"L15A", 14759853:"L15B"}.get(rel.id)
            and rel.tags.get("ref") is not None
        )
        if rel.tags.get("route") == "bus" and (rel.tags.get("network") == "Tirana Bus" or alternate):
            print(json.dumps([rel.id, dict(rel.tags), [m.ref for m in rel.members if m.type == "n"]], ensure_ascii=False))


if __name__ == "__main__":
    Transit().apply_file(sys.argv[1])

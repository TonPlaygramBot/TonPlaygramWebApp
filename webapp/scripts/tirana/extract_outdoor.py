"""Filter a local Geofabrik Albania PBF with pyosmium. Pipe JSON to a file."""
import hashlib
import math
import json
import sys

import osmium

source = sys.argv[1]
rows = []
east = 111320 * math.cos(math.radians(41.3275))
data = osmium.FileProcessor(source, osmium.osm.NODE | osmium.osm.WAY).with_filter(
    osmium.filter.KeyFilter("outdoor_seating")
)
for obj in data:
    tags = obj.tags
    if tags.get("outdoor_seating") not in {"yes", "terrace", "sidewalk", "patio", "pedestrian_zone"}:
        continue
    if tags.get("amenity") not in {"cafe", "bar", "fast_food", "restaurant", "pub"}:
        continue
    if tags.get("level", "0") != "0" or tags.get("access", "yes") not in {"yes", "customers", "public"}:
        continue
    if tags.get("location") in {"underground", "rooftop"} or not tags.get("name"):
        continue
    # A standalone point may support seating when the game has no facade.
    # Never place a group at the centroid of a building or multipolygon.
    point = None
    if obj.is_node() and tags.get("indoor") != "yes":
        point = [round((obj.location.lon - 19.8188) * east, 2),
                 round((41.3275 - obj.location.lat) * 111320, 2)]
    rows.append(dict(point=point, id=("way/" if obj.is_way() else "node/") + str(obj.id),
                     v=obj.version, name=tags["name"], kind=tags["amenity"], outdoor=tags["outdoor_seating"]))

with open(source, "rb") as pbf:
    digest = hashlib.file_digest(pbf, "sha256").hexdigest()
json.dump(dict(sha256=digest, timestamp=data.header.get("osmosis_replication_timestamp"),
               items=rows), sys.stdout, ensure_ascii=False)

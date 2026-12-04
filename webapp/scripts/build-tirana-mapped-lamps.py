#!/usr/bin/env python3
"""Compile deterministic mapped lamp inputs from the pinned Tirana ODbL archive."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import sys

ARCHIVE_SHA256 = "dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602"
ORIGIN = (41.3275, 19.8188)
BOUNDS = (19.752, 41.285, 19.878, 41.375)
def sha(payload): return hashlib.sha256(payload).hexdigest()

def build(source):
    manifest = json.loads((source / "source.osm.json.gz.parts.json").read_text())
    parts = []
    for index, part in enumerate(manifest["parts"]):
        name = f"source.osm.json.gz.{index:03}"
        if part["file"] != name:
            raise ValueError("unexpected archive part order")
        payload = (source / name).read_bytes()
        if len(payload) != part["bytes"] or sha(payload) != part["sha256"]:
            raise ValueError("archive part hash mismatch")
        parts.append(payload)
    raw = b"".join(parts)
    if len(raw) != manifest["bytes"] or sha(raw) != ARCHIVE_SHA256 or manifest["sha256"] != ARCHIVE_SHA256:
        raise ValueError("archive hash mismatch")
    source_data = json.loads(gzip.decompress(raw))
    if tuple(source_data["selection"]["bbox"]) != BOUNDS:
        raise ValueError("archive bounds mismatch")
    nodes = sorted((e for e in source_data["elements"] if e.get("type") == "node" and e.get("tags", {}).get("highway") == "street_lamp"),key=lambda node:node["id"])
    if len(nodes) != 1363 or len({n["id"] for n in nodes}) != 1363:
        raise ValueError("unexpected lamp count or duplicate node")
    rows=[]
    for node in nodes:
        lon,lat=node["lon"],node["lat"]
        if not BOUNDS[0] <= lon <= BOUNDS[2] or not BOUNDS[1] <= lat <= BOUNDS[3]:
            raise ValueError("node is outside archive bounds")
        tags=node["tags"]
        x=round((lon-ORIGIN[1])*111320*math.cos(math.radians(ORIGIN[0])),2)
        z=round((ORIGIN[0]-lat)*111320,2)
        rows.append([node["id"], x, z, 5 if tags.get("height")=="5" else None,
            tags.get("lamp_type") if tags.get("lamp_type") in {"led","electric"} else None,
            "pole" if tags.get("lamp_mount") == "pole" or tags.get("support") == "pole" else "ground" if tags.get("support") == "ground" else None])
    meta={
        "archiveSha256":ARCHIVE_SHA256,"bbox":BOUNDS,"acquiredAt":source_data["receipts"][-1]["acquiredAt"],
        "origin":ORIGIN,"projection":"x=(lon-originLon)*111320*cos(originLat*pi/180); z=(originLat-lat)*111320; metres, 0.01 projection quantization",
        "license":"ODbL-1.0","attribution":"© OpenStreetMap contributors","attributionURL":"https://www.openstreetmap.org/copyright",
        "featureCount":len(rows),"pointBasis":"mapped node positions; not independently surveyed or current inventory",
        "columns":["osmNodeId","x","z","heightMeters","lampType","mount"]
    }
    return {"source":meta,"features":rows}

if __name__ == "__main__":
    output=build(Path(sys.argv[1]))
    destination=Path(sys.argv[2])
    payload=json.dumps(output,ensure_ascii=False,separators=(",",":"))
    destination.write_text(("export default "+payload+";\n") if destination.suffix==".mjs" else payload+"\n",encoding="utf-8")

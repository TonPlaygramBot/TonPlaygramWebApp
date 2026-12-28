"""Build the Unaza scene inputs offline from the shared game world and Geofabrik Albania."""

from pathlib import Path
from hashlib import sha256
import subprocess, math, json, collections, sys
import osmium
from shapely import Point, LineString, Polygon, STRtree

ROOT = Path(__file__).resolve().parents[2]
path = Path(sys.argv[1])
if (
    sha256(path.read_bytes()).hexdigest()
    != "204427759af9058314c265982003231f37248f7f05ad006b37642f534a597e10"
):
    raise ValueError(
        "Review crossings and directions before switching the source snapshot"
    )

# Use the compiled world, including its clipped roads and estimated lane widths.
world_js = """
import {WORLD as w} from './webapp/src/games/tiranastreets-november/shared/world.mjs';
import {RAILINGS as rails,MAPPED_ROADSIDE_GUARD_RAILS as g} from './webapp/src/games/tiranastreets/shared/landscape.mjs';
process.stdout.write(JSON.stringify({roads:w.roads,buildings:w.buildings.map(b=>b.p),g,rails}));
"""
w = json.loads(
    subprocess.check_output(["node", "--input-type=module", "-e", world_js], cwd=ROOT)
)
roads = w["roads"]


def xy(l):
    return [
        round((l.lon - 19.8188) * 111320 * math.cos(math.radians(41.3275)), 2),
        round((41.3275 - l.lat) * 111320, 2),
    ]


def home(l):
    return l.valid() and 19.753 < l.lon < 19.88 and 41.292 < l.lat < 41.365


osm = {}
for a in osmium.FileProcessor(str(path)).with_locations():
    t = a.tags
    if (
        a.is_way()
        and (
            "barrier" in t
            or "highway" in t
            and (
                "destination" in t
                or "destination:lanes" in t
                or "destination:forward" in t
                or "motorway" in t["highway"]
                or "trunk" in t["highway"]
            )
        )
        and len(a.nodes) > 1
        and home(a.nodes[0].location)
    ):
        osm["w" + str(a.id)] = [dict(t), [xy(n.location) for n in a.nodes]]
    if (
        a.is_node()
        and ("traffic_sign" in t or t.get("highway") == "motorway_junction")
        and home(a.location)
    ):
        osm["n" + str(a.id)] = [dict(t), [xy(a.location)]]

# Check the entire span against both road and building envelopes.
edges = [LineString([r["a"], r["b"]]) for r in roads]
halves = [r["w"] / 2 for r in roads]
near = STRtree(edges)
buildings = [Polygon(p) for p in w["buildings"] if len(p) > 2]
houses = STRtree(buildings)
fixture = [LineString([r["a"], r["b"]]) for r in w["g"] + w["rails"]]
guards = STRtree(fixture)


def ok(g, margin):
    if any(
        g.distance(edges[i]) < halves[i] + margin
        for i in near.query(g, predicate="dwithin", distance=22)
    ):
        return False
    return not len(houses.query(g, predicate="dwithin", distance=margin)) and not len(
        guards.query(g, predicate="dwithin", distance=margin + 0.15)
    )


def point(p):
    return [round(f, 2) for f in p]


def direction(r):
    a, b = r["a"], r["b"]
    d = math.dist(a, b) or 1
    return (b[0] - a[0]) / d, (b[1] - a[1]) / d


pieces = []
occupied = collections.defaultdict(list)


def add(id, src, a, b, gap):
    a, b = point(a), point(b)
    seg = LineString([a, b])
    if seg.length < 0.42 or not ok(seg, 0.48):
        return
    c = seg.centroid
    kx, kz = int(c.x // 10), int(c.y // 10)
    for i in range(kx - 1, kx + 2):
        for j in range(kz - 1, kz + 2):
            for prev in occupied[i, j]:
                if (
                    prev.distance(seg) < gap
                    and prev.coords[-1] != tuple(a)
                    and prev.coords[0] != tuple(b)
                ):
                    return
    pieces.append([id, src, *a, *b])
    occupied[kx, kz].append(seg)


for k, (t, p) in osm.items():
    if t.get("barrier") != "jersey_barrier":
        continue
    for a, b in zip(p, p[1:]):
        d = LineString([a, b])
        n = math.ceil(d.length / 4)
        for i in range(n):
            add(
                int(k[1:]),
                0,
                d.interpolate(i / n, normalized=True).coords[0],
                d.interpolate((i + 1) / n, normalized=True).coords[0],
                0.62,
            )
print("tagged", len(pieces), flush=True)


def divided(r):
    return (
        r.get("oneway")
        and not r.get("tunnel")
        and not r["bridge"]
        and (
            r.get("highway") in ("trunk", "motorway")
            or (
                r.get("highway") == "primary"
                and r.get("name")
                in ("Rruga Dritan Hoxha", "Rruga e Elbasanit", "Rruga Teodor Keko")
            )
        )
    )


# Keep only one side of each pair. The central gap must be clear on the complete run.
for i, r in enumerate(roads):
    if not divided(r):
        continue
    dx, dz = direction(r)
    if dx + 0.35 * dz < 0:
        continue
    line = edges[i]
    n = math.ceil(line.length / 3.5)

    def midpoint(p):
        close = []
        for j in near.query(p, predicate="dwithin", distance=13):
            b = roads[j]
            if (
                not divided(b)
                or b.get("layer") != r.get("layer")
                or b.get("name") != r.get("name")
                or b.get("highway") != r.get("highway")
            ):
                continue
            vx, vz = direction(b)
            if dx * vx + dz * vz > -0.965:
                continue
            q = edges[j].interpolate(edges[j].project(p))
            if (q.x - p.x) * dz - (q.y - p.y) * dx < 7.35:
                continue
            close.append((q.distance(p), j, q))
        if not close:
            return
        _, j, q = min(close)
        return ((p.x + q.x) / 2, (p.y + q.y) / 2), int(roads[j]["way"])

    prev = None
    for step in range(n + 1):
        m = midpoint(line.interpolate(step / n, normalized=True))
        if prev and m and math.dist(m[0], prev[0]) < 4.35:
            add(int(r["way"]), m[1], prev[0], m[0], 1.1)
        prev = m
# Remove isolated inferred blocks. Keep a full, connected island.
adj = collections.Counter(
    tuple(p) for _, _, x, z, u, v in pieces for p in [(x, z), (u, v)]
)
pieces = [
    row
    for row in pieces
    if not row[1] or adj[tuple(row[2:4])] > 1 or adj[tuple(row[4:])] > 1
]
print("panels", len(pieces), sum(math.dist(p[2:4], p[4:]) for p in pieces), flush=True)
seps = STRtree([LineString([row[2:4], row[4:]]) for row in pieces])
boards = []


def install(id, r, titles, kind, ref):
    if not r.get("oneway") or r.get("tunnel") or r["bridge"] or r.get("layer", 0) != 0:
        return
    dx, dz = direction(r)
    if not dx and not dz:
        return
    # Offset the whole face beyond the verge, both legs on the same clear patch.
    for t in [0.53, 0.18, 0.83]:
        cx = r["a"][0] * (1 - t) + r["b"][0] * t
        cz = r["a"][1] * (1 - t) + r["b"][1] * t
        for pad in [2.95, 3.8, 4.7]:
            x, z = point((cx - dz * (r["w"] / 2 + pad), cz + dx * (r["w"] / 2 + pad)))
            face = LineString(
                [(x + dz * 1.99, z - dx * 1.99), (x - dz * 1.99, z + dx * 1.99)]
            )
            if not ok(face, 0.69) or len(
                seps.query(face, predicate="dwithin", distance=1)
            ):
                continue
            if any(
                math.hypot(b[1] - x, b[2] - z) < (85 if set(b[5]) & set(titles) else 37)
                for b in boards
            ):
                return
            boards.append(
                [
                    id,
                    x,
                    z,
                    round(math.atan2(-dx, -dz), 6),
                    kind,
                    titles,
                    ref,
                    int(r["way"]),
                ]
            )
            return


for k, (tags, p) in osm.items():
    if tags.get("highway") != "motorway_junction" or not tags.get("name"):
        continue
    src = [
        roads[j]
        for j in near.query(Point(p[0]), predicate="dwithin", distance=1.4)
        if roads[j].get("highway") == "trunk" and roads[j].get("nodeB") == k[1:]
    ]
    for r in src:
        install(k, r, tags["name"].split(";")[:2], "exit", "")
for i, r in enumerate(roads):
    t = r.get("tags", {})
    dest = t.get("destination", "")
    if (
        not dest
        or r.get("highway")
        not in ("trunk", "trunk_link", "primary", "primary_link", "motorway")
        or edges[i].length < 6
    ):
        continue
    if not (r["a"][0] < -1550 or r["a"][1] > 1370 or r["highway"].startswith("trunk")):
        continue
    if any(b[-1] == int(r["way"]) for b in boards):
        continue
    if not osm.get("w" + r["way"], [{}])[0].get("destination") == dest:
        continue
    install(
        "w" + r["way"],
        r,
        dest.split(";")[:2],
        "link" if r["highway"].endswith("_link") else "through",
        t.get("destination:ref", "").split(";")[0],
    )
print("boards", len(boards), flush=True)

out = (
    Path(sys.argv[2])
    if len(sys.argv) > 2
    else ROOT / "webapp/src/games/tirana-environment/ringRoadData.mjs"
)
with out.open("w", encoding="utf-8") as f:
    f.write(
        """// © OpenStreetMap contributors (ODbL 1.0). Geofabrik Albania 2026-12-26.
// Source barrier way, zero (mapped) or opposing carriageway (inferred), x1,z1,x2,z2.
export const DIVIDERS = [\n"""
    )
    for row in pieces:
        f.write(json.dumps(row, separators=(",", ":")) + ",\n")
    f.write(
        "];\n// Source, position, yaw, movement, OSM destinations, route ref, directed host way.\nexport const DIRECTIONS = [\n"
    )
    for row in boards:
        f.write(json.dumps(row, separators=(",", ":"), ensure_ascii=False) + ",\n")
    f.write("];\n")

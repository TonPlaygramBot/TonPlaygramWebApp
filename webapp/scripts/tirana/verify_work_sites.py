"""Verify each extra Tirana work site against the original local OSM extract."""
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

import osmium

from extract_construction_status import inside

SNAPSHOT = '93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'


def edges(points):
    return zip(points, points[1:] + points[:1])


def crosses(a, b, c, d):
    def side(p, q, r):
        return (q[0]-p[0])*(r[1]-p[1]) - (r[0]-p[0])*(q[1]-p[1])

    return (side(a, b, c)*side(a, b, d) <= 0 and
            side(c, d, a)*side(c, d, b) <= 0 and
            all(max(a[i], b[i]) >= min(c[i], d[i]) and
                max(c[i], d[i]) >= min(a[i], b[i]) for i in (0, 1)))


def main(path):
    raw = subprocess.check_output([
        'node', '--input-type=module', '-e', """
        import {REVIEWED_WORK_SITES} from './src/games/tirana-neighbourhood/reviewedWorkSites.mjs';
        console.log(JSON.stringify(REVIEWED_WORK_SITES));
        """
    ], cwd=Path(__file__).resolve().parents[2])
    sites = json.loads(raw)
    wanted = {int(s[k]) for s in sites for k in ('id', 'constructionArea')}
    ways = {}
    east = 111320 * math.cos(math.radians(41.3275))

    class Handler(osmium.SimpleHandler):
        def way(self, way):
            if way.id not in wanted or not way.is_closed():
                return
            points = [[round((n.lon - 19.8188)*east, 2), round((41.3275 - n.lat)*111320, 2)]
                      for n in way.nodes][:-1]
            ways[way.id] = way.version, dict(way.tags), points

        def relation(self, rel):
            if rel.tags.get('type') == 'multipolygon' and any(
                    m.type == 'w' and m.ref in wanted for m in rel.members):
                raise ValueError(f'Check relation {rel.id} for holes or duplicate footprints')

    with open(path, 'rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != SNAPSHOT:
            raise ValueError('Expected the Geofabrik Albania extract from 2026-12-12')
    Handler().apply_file(path, locations=True)
    for site in sites:
        version, tags, ring = ways[int(site['id'])]
        area_version, area_tags, area = ways[int(site['constructionArea'])]
        if (version != site['sourceVersion'] or ring != site['p'] or
                tags.get('building') != 'construction' or 'building:levels' in tags or 'height' in tags):
            raise ValueError(f"Unmatched building geometry or classification {site['id']}")
        if (area_tags.get('landuse') != 'construction' or not inside(*ring[0], area) or
                any(crosses(a, b, c, d) for a, b in edges(ring) for c, d in edges(area))):
            raise ValueError(f"Unconfirmed work area for {site['id']}")
        print(f"{site['id']} v{version} inside {site['constructionArea']} v{area_version}")


if __name__ == '__main__':
    main(sys.argv[1])

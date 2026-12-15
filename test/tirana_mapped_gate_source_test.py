"""Check every shipped gate centre against the local ODbL archive without pyosmium."""
import json
import math
from pathlib import Path
import runpy
import unittest


ROOT = Path(__file__).resolve().parents[1]
B = runpy.run_path(str(ROOT/'webapp/scripts/build-tirana-mapped-boundaries.py'))


class MappedGateSource(unittest.TestCase):
    def test_centres(self):
        archive = B['read_pin'](ROOT/'assets-source/tirana-urban')
        gates = {e['id']: e for e in archive['elements']
                 if e['type'] == 'node' and e['tags'].get('barrier') == 'gate'}
        table = ROOT/'webapp/src/games/tirana-environment/mappedYardGates.mjs'
        rows = [json.loads(line.rstrip(',')) for line in table.read_text().splitlines() if line.startswith('[')]
        self.assertEqual(len(rows), 41)
        self.assertEqual(sum(row[6] == 8.8 for row in rows), 40)
        cells = {(math.floor((r[0]+r[2])/144), math.floor((r[1]+r[3])/144)) for r in rows}
        self.assertEqual(len(cells), 40)
        service, paths = set(), set()
        for e in archive['elements']:
            if e['type'] != 'way':
                continue
            road = e['tags'].get('highway')
            if road == 'service':
                service.update(e['nodes'])
            elif road in ('footway', 'path'):
                paths.update(e['nodes'])
        self.assertEqual(len(set(row[7] for row in rows)), len(rows))
        for x, z, u, v, _, _, gap, seed, *_ in rows:
            node = gates[seed-2**32]
            self.assertIn(node['id'], service if gap == 8.8 else paths)
            self.assertIn(node['tags'].get('access'), (None, 'yes', 'permissive'))
            self.assertLess(math.dist(B['W'].project(node), ((x+u)/2, (z+v)/2)), .0001)
            self.assertAlmostEqual(math.hypot(x-u, z-v)-gap, 2.12, delta=.0002)


if __name__ == '__main__':
    unittest.main()

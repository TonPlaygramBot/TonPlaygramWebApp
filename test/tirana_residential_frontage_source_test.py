"""The shared wall generator must keep residential context separate from shape."""
import json
import unittest

from tirana_ordinary_boundary_source_test import C, fixture, node, way


def spans(*elements):
    return C.prepare(fixture(*elements), C.PIN, residential_frontage=True)['rows']


class ResidentialFrontageTest(unittest.TestCase):
    def test_street_supplies_context_but_no_geometry(self):
        street = [node(1, 0, 0), node(2, 20, 1), way(100, [1, 2], {'highway': 'living_street'})]
        self.assertEqual(spans(*street), [])
        rail = [node(3, 4, 10), node(4, 9, 11), way(101, [3, 4], {
            'barrier': 'fence', 'fence_type': 'metal', 'height': '1.3 m'})]
        self.assertEqual(spans(*rail), [])
        rows = spans(*rail, *street)
        self.assertEqual(rows, [[101, 0, 4, 10, 9, 11, 1.3, .18, 'metal-rail', True]])
        self.assertEqual(spans(*rail, *street[:2], way(100, [1, 2], {
            'highway': 'residential', 'bridge': 'yes'})), [])
        self.assertEqual(spans(*rail, *street, node(5, 5, 45, {'amenity': 'school'})), [])

    def test_large_landuse_needs_inside_strip_and_a_mapped_barrier(self):
        area = [node(1, 0, 0), node(2, 1300, 0), node(3, 1300, 80), node(4, 0, 80),
                way(100, [1, 2, 3, 4, 1], {'landuse': 'residential'})]
        self.assertEqual(spans(*area), [])
        rows = spans(*area, node(5, 6, 30), node(6, 8, 30), node(7, 20, 79), node(8, 20, 81),
                     way(101, [5, 6], {'barrier': 'wall', 'wall': 'stone'}),
                     way(102, [7, 8], {'barrier': 'wall'}),
                     way(103, [5, 6], {'barrier': 'wall', 'access': 'private'}))
        self.assertEqual(rows, [[101, 0, 6, 30, 8, 30, 1.2, .35, 'stone', False]])

    def test_retained_panels_stay_on_their_source_edges_after_clipping(self):
        source = C.read_pin(C.ROOT / 'assets-source/tirana-urban')
        for name, returns in [('Frontage', False), ('Return', True)]:
            with self.subTest(name=name):
                self.assert_source_edges(source, name, returns)

    def assert_source_edges(self, source, name, returns):
        draft = C.prepare(source, C.PIN, residential_frontage=not returns, residential_returns=returns)
        eligible = {}
        for row in draft['rows']:
            eligible.setdefault(tuple(row[:2]), []).append(row)
        data = C.ROOT / f'webapp/src/games/tirana-environment/mappedResidential{name}Data.mjs'
        lines = data.read_text().splitlines()
        stats = json.loads(lines[1].split('=', 1)[1][:-1])
        self.assertEqual(stats['sha256'], C.PIN)
        self.assertEqual(stats['contexts'], draft['provenance']['contexts'])
        estimated = set(stats['estimatedPickets']['ways'])
        self.assertTrue(estimated.issubset(draft['plainFences']))
        retained = [json.loads(line.rstrip(',')) for line in lines if line.startswith('[')]
        self.assertEqual(len(retained), sum(g['panels'] for g in stats['renderCompatible'].values()))
        for row in retained:
            spans_on_edge = eligible[tuple(row[:2])]
            # A single candidate must contain both endpoints. Otherwise a
            # clipped span might bridge a gap carved for a gate.
            matches = [r for r in spans_on_edge
                       if all(C.W.distance(p, r[2:4], r[4:6]) < .00001
                              for p in (row[2:4], row[4:6]))]
            self.assertEqual(len(matches), 1, row)
            if row[0] in estimated:
                self.assertEqual(row[6:], [1.25, .18, 'metal-rail', False])
            else:
                self.assertEqual(row[6:], matches[0][6:])

    def test_return_zone_excludes_old_frontage_and_respects_gate_and_school_buffers(self):
        def returns(distance, *extras):
            return C.prepare(fixture(
                node(1, 0, 0), node(2, 15, 0), way(100, [1, 2], {'highway': 'residential'}),
                node(3, 1, distance), node(4, 13, distance), way(101, [3, 4], {'barrier': 'wall'}),
                node(5, 7, distance, {'barrier': 'gate', 'width': '4 m'}), *extras),
                C.PIN, residential_returns=True)['rows']
        self.assertEqual(returns(24), [])
        self.assertEqual(returns(56), [])
        self.assertEqual(returns(33, node(6, 7, 42, {'amenity': 'school'})), [])
        panels = returns(33)
        self.assertEqual(len(panels), 2)
        self.assertLessEqual(panels[0][4], 4.82)
        self.assertGreaterEqual(panels[1][2], 9.18)

    def test_tagged_gate_keeps_width_inside_the_new_street_context(self):
        records = [node(1, 0, 0), node(2, 15, 0), way(100, [1, 2], {'highway': 'residential'}),
                   node(3, 1, 9), node(4, 13, 9), node(5, 7, 9, {'barrier': 'gate', 'width': '4 m'}),
                   way(101, [3, 4], {'barrier': 'wall'})]
        rows = spans(*records)
        self.assertEqual(rows, spans(*reversed(records)))
        self.assertEqual(len(rows), 2)
        self.assertLessEqual(rows[0][4], 4.82)
        self.assertGreaterEqual(rows[1][2], 9.18)


if __name__ == '__main__':
    unittest.main()

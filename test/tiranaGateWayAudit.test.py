import runpy
from pathlib import Path
import unittest

gate_way_queue = runpy.run_path(str(Path(__file__).resolve().parents[1] /
    'webapp/scripts/audit-tirana-gate-ways.py'))['gate_way_queue']


def node(i, x, z=0):
    return {'type': 'node', 'id': i, 'lon': 19.8 + x / 83400, 'lat': 41.3 + z / 111320}


def way(i, nodes, **tags):
    return {'type': 'way', 'id': i, 'nodes': nodes, 'tags': tags}


class GateWayAudit(unittest.TestCase):
    def setUp(self):
        self.points = [node(1, 0), node(2, 1.3), node(3, -3), node(4, 4)]
        self.gate = way(100, [1, 2], barrier='gate')
        self.left = way(101, [3, 1], barrier='wall')
        self.right = way(102, [2, 4], barrier='fence')

    def row(self, *ways):
        return gate_way_queue(self.points + list(ways))['review'][0]

    def test_exact_source_terminal_connections_are_review_only(self):
        report = gate_way_queue(self.points + [self.left, self.gate, self.right])
        self.assertEqual(report['counts']['newManualReviewRows'], 1)
        self.assertEqual(report['counts']['verifiedPlacements'], 0)
        self.assertAlmostEqual(report['review'][0]['spanM'], 1.3, places=2)

    def test_missing_side_and_closed_polygon_are_excluded(self):
        self.assertEqual(self.row(self.gate, self.left)['state'], 'missing-opposing-mapped-boundary')
        self.assertEqual(self.row(way(100, [1, 2, 3, 1], barrier='gate'))['state'],
                         'not-open-gate-line')

    def test_through_boundary_does_not_confirm_an_opening(self):
        right = way(102, [3, 2, 4], barrier='wall')
        row = self.row(self.gate, self.left, right)
        self.assertEqual(row['state'], 'ambiguous-through-boundary')
        self.assertTrue(row['pairedMappedBoundaries'])
        self.assertFalse(row['distinctTerminalFlanks'])

    def test_permit_site_and_linked_parking_are_never_review_candidates(self):
        restricted = way(100, [1, 2], barrier='gate', foot='permit')
        aisle = way(103, [1, 4], highway='service', service='parking_aisle')
        for row in (self.row(restricted, self.left, self.right),
                    self.row(self.gate, self.left, self.right, aisle)):
            self.assertEqual(row['state'], 'restricted-or-non-residential-context')

    def test_bent_gate_line_is_not_traceable_as_a_straight_opening(self):
        self.points.append(node(5, .5, .45))
        gate = way(100, [1, 5, 2], barrier='gate')
        self.assertEqual(self.row(gate, self.left, self.right)['state'], 'gate-line-not-straight')


if __name__ == '__main__':
    unittest.main()

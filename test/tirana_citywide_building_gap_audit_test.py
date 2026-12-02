import importlib.util
import json
from pathlib import Path
import unittest

p = Path(__file__).resolve().parents[1] / "scripts/audit-tirana-citywide-building-gaps.py"
spec = importlib.util.spec_from_file_location("citywide", p)
citywide = importlib.util.module_from_spec(spec)
spec.loader.exec_module(citywide)


def roof(x, z):
    # At the equator both axes use 111320 m/degree; world +z is south.
    points = [(x, z), (x + 10, z), (x + 10, z + 10), (x, z + 10), (x, z)]
    return json.dumps({"geometry": {"type": "Polygon", "coordinates": [
        [[px / 111320, -pz / 111320] for px, pz in points]
    ]}})


class CitywideAuditTests(unittest.TestCase):
    def test_active_cells_count_once_and_exclude_bounding_rectangle_voids(self):
        central = {"origin": [0, 0], "buildings": [], "roads": [
            {"a": [10, 10], "b": [12, 10], "width": 6},
        ]}
        other = {"origin": [0, 0], "buildings": [], "roads": [
            {"a": [1050, 10], "b": [1052, 10], "width": 6},
        ]}
        result = citywide.report([central, other], [
            roof(250, 125), roof(250, 125), roof(270, 125),
            roof(750, 125), roof(1250, 125),
        ], sample_limit=1)
        self.assertEqual(result["activeCells"], 2)
        self.assertEqual(result["cellsWithCandidates"], 2)
        self.assertEqual(result["candidatesInActiveCells"], 3)
        self.assertEqual(result["candidatesOutsideActiveCells"], 1)
        self.assertEqual([c["candidateCount"] for c in result["cells"]], [2, 1])
        self.assertEqual([len(c["priority"]) for c in result["cells"]], [1, 1])

    def test_world_origin_and_empty_inputs_fail_closed(self):
        blank = {"origin": [0, 0], "buildings": [], "roads": []}
        with self.assertRaisesRegex(ValueError, "origins differ"):
            citywide.grid_inputs([blank, {**blank, "origin": [0, 2]}])
        with self.assertRaisesRegex(ValueError, "No map cells"):
            citywide.grid_inputs([blank])

    def test_includes_crossings_and_negative_world_coordinates(self):
        world = {"origin": [0, 0], "buildings": [], "roads": [
            {"a": [-510, -30], "b": [10, -30], "width": 6},
        ]}
        cells, _, _ = citywide.grid_inputs([world])
        self.assertEqual(cells, {(-2, -1), (-1, -1), (0, -1)})

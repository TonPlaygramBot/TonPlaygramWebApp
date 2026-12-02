import importlib.util
import json
import unittest
from pathlib import Path

p = Path(__file__).resolve().parents[1] / "scripts/audit-tirana-building-gaps.py"
spec = importlib.util.spec_from_file_location("tirana_gaps", p)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def record(x, y, width, height):
    p = [[x, y], [x + width, y], [x + width, y + height], [x, y + height], [x, y]]
    return json.dumps({"geometry": {"type": "Polygon", "coordinates": [p]},
                       "properties": {"height": None, "confidence": None}})


class AuditTests(unittest.TestCase):
    def test_checks_both_worlds_roads_size_and_extent_without_admitting_duplicates(self):
        world = {"origin": [0, 0], "roads": [{"a": [33, 0], "b": [33, -110], "w": 8}],
                 "buildings": []}
        alt = {"origin": [0, 0], "roads": [],
               "buildings": [{"p": [[11, -11], [23, -11], [23, -23], [11, -23]]}]}
        missing = record(.00060, .00014, .00012, .00012)
        result = audit.scan([world, alt], [
            missing, missing,
            record(.00010, .00010, .00010, .00010),
            record(.00027, .00032, .00010, .00010),
            record(.00070, .00070, .00002, .00002),
            record(.00110, .00050, .00010, .00010),
        ], (0, 0, .001, .001))
        self.assertEqual(result["counts"], {"in_scope": 4, "candidate": 1,
                                            "below_review_area": 1,
                                            "near_existing_building": 1, "near_circulation": 1})
        self.assertIsNone(result["candidates"][0]["sourceHeightM"])
        self.assertTrue(result["candidates"][0]["status"].startswith("needs_"))

    def test_origin_mismatch_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "origins differ"):
            audit.scan([{"origin": [1, 2]}, {"origin": [0, 2]}], [])


if __name__ == "__main__":
    unittest.main()

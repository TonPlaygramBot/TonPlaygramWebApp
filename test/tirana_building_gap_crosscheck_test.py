import hashlib
import json
import unittest
from shapely.geometry import box, mapping
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path

spec = spec_from_file_location("crosscheck", Path(__file__).resolve().parents[1] /
                               "scripts/crosscheck-tirana-building-gaps.py")
crosscheck = module_from_spec(spec)
spec.loader.exec_module(crosscheck)
check, find_candidates = crosscheck.check, crosscheck.find_candidates

class CrosscheckTest(unittest.TestCase):
    def test_geometry_is_matched_not_centroid_distance(self):
        target = box(0, 0, 1, 1)
        rows = [(box(1, 0, 2, 1), {"id": "touch-only"}), (box(0, 0, 1, 2), {"id": "partial"}),
                (target, {"id": "match", "height": None, "num_floors": 3})]
        candidates = {"id": target}
        self.assertEqual(check(candidates, rows), {"id": [
            {"id": "match", "iou": 1.0, "height": None, "num_floors": 3},
            {"id": "partial", "iou": 0.5},
        ]})
        self.assertEqual(check(candidates, []), {"id": []})

    def test_review_queue_fails_closed_for_wrong_tile(self):
        target = box(0, 0, 1, 1)
        key = hashlib.sha256(target.normalize().wkb).hexdigest()[:16]
        queue = {"candidates": [{"id": key}]}
        bounds = (-1, -1, 2, 2)
        lines = [json.dumps({"geometry": mapping(target)})]
        self.assertEqual(set(find_candidates(queue, lines, bounds)), {key})
        with self.assertRaises(ValueError):
            find_candidates(queue, [], bounds)

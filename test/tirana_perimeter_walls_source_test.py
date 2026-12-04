import importlib.util
import pathlib
import unittest
from collections import Counter

path = pathlib.Path(__file__).resolve().parents[1]/'webapp/scripts/build-tirana-perimeter-walls.py'
spec = importlib.util.spec_from_file_location('perimeter',path)
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


class PerimeterSourceTest(unittest.TestCase):
    def test_known_gate_gap_and_separated_ways(self):
        def node(i,x,z,t=None):
            return dict(id=i,type='node',tags=t or {},lat=p.ORIGIN[0]-z/111320,
                        lon=p.ORIGIN[1]+x/(111320*p.math.cos(p.math.radians(p.ORIGIN[0]))))
        def way(i,ns,t):
            return dict(id=i,type='way',nodes=ns,tags=t)
        e = [node(1,-8,0),node(2,0,0,{'barrier':'gate','width':'4 m'}),node(3,8,0),
             node(4,0,4),node(5,3,4),node(6,3,8),node(7,0,8),
             node(8,-8,1),node(9,8,1),node(10,-8,100),node(11,8,100),
             way(101,[1,2,3],{'barrier':'wall','height':'1.8'}),
             way(102,[4,5,6,7,4],{'building':'house'}),
             way(103,[8,9],{'barrier':'wall','wall':'noise_barrier'}),
             way(104,[10,11],{'barrier':'wall'})]
        rows, summary = p.build(dict(elements=e,selection={'bbox':[]},receipts=[{'acquiredAt':'test'}]),'dummy')
        self.assertEqual(summary['mappedWays'],3)
        self.assertEqual(summary['selectedWays'],1)
        self.assertEqual(Counter(r[0] for r in rows),Counter({101:2}))
        for r in rows:
            self.assertTrue(max(r[2],r[4])<=-2.14 or min(r[2],r[4])>=2.14)
            self.assertEqual(r[6:10],[1.8,.24,'masonry',True])

    def test_interval_merging_and_units(self):
        self.assertEqual(list(p.subtract_openings(20,[(-3,2),(4,7),(6,11),(18,21)])),[(2,4),(11,18)])
        self.assertEqual(p.metres('2.3 m',1,4),2.3)
        self.assertIsNone(p.metres('2.3 ft',1,4))


if __name__ == '__main__':
    unittest.main()

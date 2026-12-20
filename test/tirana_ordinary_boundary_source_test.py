import importlib.util
import math
import pathlib
import unittest

spec=importlib.util.spec_from_file_location('compiler',pathlib.Path(__file__).resolve().parents[1]/'webapp/scripts/build-tirana-mapped-boundaries.py')
C=importlib.util.module_from_spec(spec)
spec.loader.exec_module(C)

def node(i,x,z,t=None):
    return dict(id=i,type='node',lon=C.W.ORIGIN[1]+x/(111320*math.cos(math.radians(C.W.ORIGIN[0]))),lat=C.W.ORIGIN[0]-z/111320,tags=t or {})
def way(i,n,t):
    return dict(id=i,type='way',nodes=n,tags=t)
def fixture(*e):
    return dict(elements=list(e),selection={'bbox':[1,2,3,4]},receipts=[{'acquiredAt':'fixture'}])

class OrdinarySourceTests(unittest.TestCase):
    def test_requires_positive_context_and_preserves_tagged_opening(self):
        source=fixture(
            node(1,-7,0),node(2,0,0,{'barrier':'gate','width':'3 m'}),node(3,7,0),
            node(4,0,-3),node(5,3,-3),node(6,3,-5),node(11,0,200),node(12,6,200),
            way(100,[1,2,3],{'barrier':'fence','fence_type':'metal_bars'}),
            way(101,[4,5,6,4],{'building':'house'}),
            way(105,[11,12],{'barrier':'fence','fence_type':'wood'}))
        p=C.prepare(source,C.PIN)
        self.assertEqual(p['provenance']['sourceWays'],{'fence':2})
        self.assertEqual(p['provenance']['eligibleWays'],{'wall':0,'fence':1})
        self.assertEqual({r[0] for r in p['rows']},{100})
        self.assertTrue(all(r[8]=='metal-rail' and (r[4]<=-1.68 or r[2]>=1.68) for r in p['rows']))

    def test_accepts_positive_public_park_edge_without_dwellings(self):
        source=fixture(
            node(1,0,0),node(2,8,0),node(3,8,8),node(4,0,8),
            way(100,[1,2,3,4,1],{'leisure':'park','access':'yes'}),
            way(101,[1,2],{'barrier':'fence','fence_type':'wood','height':'1.1 m'}))
        out=C.prepare(source,C.PIN)
        self.assertEqual(out['provenance']['eligibleWays']['fence'],1)
        self.assertTrue(all(r[8:] == ['wood-rail',True] and r[6]==1.1 for r in out['rows']))

    def test_buffers_restricted_sites_and_suppresses_unsafe_fence_type(self):
        ordinary=[node(1,0,0),node(2,7,0),node(4,0,2),node(5,7,2),node(6,7,5),
                  way(100,[1,2],{'barrier':'fence'}),way(101,[4,5,6,4],{'building':'house'}),
                  way(102,[1,2],{'barrier':'fence','fence_type':'electric'})]
        self.assertEqual({r[0] for r in C.prepare(fixture(*ordinary),C.PIN)['rows']},{100})
        self.assertFalse(C.prepare(fixture(*ordinary,node(3,0,65,{'amenity':'police'})),C.PIN)['rows'])

    def test_yard_hedges_preserve_gate_intervals_and_require_residential_context(self):
        source=fixture(
            node(1,-7,0),node(2,0,0,{'barrier':'gate','width':'3 m'}),node(3,7,0),
            node(4,0,-3),node(5,3,-3),node(6,3,-5),node(11,0,200),node(12,6,200),
            way(100,[1,2,3],{'barrier':'hedge','height':'1.5','width':'0.64 m'}),
            way(101,[4,5,6,4],{'building':'house'}),
            way(102,[11,12],{'barrier':'hedge'}),
            way(103,[1,3],{'barrier':'hedge','width':'6'}),
            way(104,[1,3],{'barrier':'hedge','access':'private'}))
        self.assertFalse(C.prepare(source,C.PIN)['rows'])
        rows=C.prepare(source,C.PIN,yard_enclosures=True)['rows']
        self.assertEqual([r[0] for r in rows],[100,100])
        self.assertTrue(all(r[6:]==[1.5,.64,'hedge',True] and (r[4]<=-1.68 or r[2]>=1.68) for r in rows))

    def test_does_not_reemit_existing_ways_and_is_deterministic(self):
        a=fixture(node(1,0,0),node(2,8,0),node(3,8,8),node(4,0,8),
            way(12,[1,2,3,4,1],{'leisure':'park'}),way(15,[1,2],{'barrier':'wall','wall':'stone'}),
            way(14,[3,4],{'barrier':'wall','wall':'concrete'}))
        b=fixture(*reversed(a['elements']))
        x=C.prepare(a,C.PIN,{15})
        self.assertEqual(x,C.prepare(b,C.PIN,{15}))
        self.assertEqual({r[0] for r in x['rows']},{14})

if __name__=='__main__':
    unittest.main()

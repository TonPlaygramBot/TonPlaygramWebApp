import importlib.util
import pathlib
import unittest

path=pathlib.Path(__file__).resolve().parents[1]/'webapp/scripts/audit-tirana-private-perimeter-walls.py'
spec=importlib.util.spec_from_file_location('wall_review',path)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def node(i, x, z, tags=None):
    return dict(id=i,type='node',tags=tags or {},
                lon=19.8188+x/83540,lat=41.3275+z/111320)


def way(i, ids, **tags):
    return dict(id=i,type='way',nodes=ids,tags=tags)


class PrivateWallReview(unittest.TestCase):
    def test_exact_gate_and_private_home_kept_as_unreviewed_only(self):
        g={'barrier':'gate'}
        e=[node(1,0,0,g),node(2,10,0),
           node(3,0,8),node(4,10,8),node(5,10,13),node(6,0,13),
           way(100,[1,2],barrier='wall'),
           way(101,[3,4,5,6,3],building='house'),
           way(102,[1,3],highway='service',service='driveway',access='private')]
        d=m.review(e)
        self.assertEqual(d['counts']['verifiedHouseProperties'],0)
        self.assertEqual(d['counts']['candidates'],1)
        self.assertEqual(d['candidates'][0]['connectedDrivewayWays'],[102])
        self.assertEqual(d['candidates'][0]['state'],'unreviewed-public-street-view')

    def test_nonhouse_parking_aisle_or_no_exact_gate_never_promoted(self):
        g={'barrier':'gate'}
        e=[node(1,0,0,g),node(2,10,0),node(3,0,8),node(4,10,8),node(5,10,13),node(6,0,13),
           node(7,2,0,g),node(8,3,1,g),node(9,4,1),node(10,2,0),node(11,5,0),
           way(100,[1,2],barrier='wall'),
           way(101,[3,4,5,6,3],building='detached'),
           way(102,[1,3],highway='service',service='parking_aisle'),
           way(103,[8,9],barrier='wall',amenity='school'),
           way(104,[10,11],barrier='wall')]
        d=m.review(e)
        self.assertEqual(d['counts']['gateLinkedWays'],2)
        self.assertEqual(d['counts']['explicitNonHomeWays'],1)
        self.assertFalse(d['candidates'])

if __name__=='__main__':
    unittest.main()

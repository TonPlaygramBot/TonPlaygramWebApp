import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewedRetailSites} from '../webapp/src/games/tirana-street-life/reviewedRetailSites.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../webapp/src/games/tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
const id='node/5991023762',host='576628689';

test('one labelled café record moves; unrelated storefront identities and source remain intact',()=>{
 const rows=NEIGHBOURHOOD.storefronts,sites=rows.map(withVerifiedNeighbourhoodStorefront);
 const originals=rows.filter(s=>String(s.buildingId)===host&&/^lé bon$/i.test(s.name));
 assert.equal(originals.length,1);
 const old=originals[0],site=sites.find(s=>s.id===id);
 assert.equal(sites.length,rows.length);
 assert.equal(sites.filter(s=>s.id===id).length,1);
 assert.equal(site.source,old.source);
 assert.equal(site.model,old.model);
 assert.equal(site.kind,'cafe');
 assert.ok(Math.hypot(site.x-old.x,site.z-old.z)>15);
 assert.equal(site.frontageSource,'https://www.openstreetmap.org/node/5538162801');
 assert.ok(rows.every((s,i)=>s.id===id||s===sites[i]));
 const differentHost={...old,buildingId:'449527787'};
 assert.equal(withVerifiedNeighbourhoodStorefront(differentHost),differentHost);
});

test('mount follows the hashed map’s Dritan Hoxha-side wall with pedestrian/road clearance',()=>{
 const site=withVerifiedNeighbourhoodStorefront(NEIGHBOURHOOD.storefronts.find(s=>s.id===id));
 const b=WORLD.buildings.find(b=>String(b.id)===host);
 const [lonScale,latScale]=[111320*Math.cos(WORLD.origin[0]*Math.PI/180),111320];
 const [px,pz]=[(19.8027833-WORLD.origin[1])*lonScale,(WORLD.origin[0]-41.3333357)*latScale];
 assert.ok(Math.hypot(site.point[0]-px,site.point[1]-pz)<1e-5);
 assert.ok(inside(px,pz,b.p,b.holes));
 const edge=facadeEdges(b.p).find(e=>Math.abs(e.yaw-site.yaw)<1e-5);
 assert.deepEqual([edge.a,edge.b],[[-1327.91,-647.97],[-1383.57,-673.81]]);
 assert.ok(Math.abs(segmentDistance(site.x,site.z,edge.a,edge.b)-.13)<1e-5);
 assert.ok(pointInUrbanBounds(site,4));
 const x=site.x,z=site.z;
 const foot=WORLD.roads.find(r=>r.id==='1184563578:2');
 const approach=segmentDistance(x,z,foot.a,foot.b);
 assert.ok(foot.walk&&approach>3.5&&approach<3.7);
 assert.ok(segmentDistance(x+2*edge.nx,z+2*edge.nz,foot.a,foot.b)<approach-1.9);
 for(const f of [-.46,0,.46]){
  const X=x+edge.ux*site.width*f,Z=z+edge.uz*site.width*f;
  assert.ok(!WORLD.roads.some(r=>!r.walk&&!r.bridge&&!r.tunnel&&segmentDistance(X,Z,r.a,r.b)<=r.w/2+.53));
  assert.ok(!WORLD.buildings.some(other=>other!==b&&other.p?.length>=3&&inside(X+edge.nx*.35,Z+edge.nz*.35,other.p,other.holes||[])));
 }
});

test('label/kit and trade-detail owners apply the same adapter before their normal clearance',async()=>{
 const original=NEIGHBOURHOOD.storefronts.find(s=>s.id===id);
 const visible=reviewedRetailSites(NEIGHBOURHOOD.storefronts).map(withVerifiedNeighbourhoodStorefront);
 assert.deepEqual(visible.filter(s=>s.id===id),[withVerifiedNeighbourhoodStorefront(original)]);
 for(const path of ['tirana-neighbourhood/NeighbourhoodLayer.ts','tirana-expansion/WorldEnhancements.ts']){
  const src=await readFile(new URL('../webapp/src/games/'+path,import.meta.url),'utf8');
  // NeighbourhoodLayer drops storefronts owned by special models first.
  // The verified coordinates must still be in place before track clearance.
  const chain=src.split(';').find(s=>s.includes('reviewedRetailSites(NEIGHBOURHOOD.storefronts)'));
  assert.match(chain,/reviewedRetailSites\(NEIGHBOURHOOD\.storefronts\)(?:\.filter\([^;]*?\))?\.map\(withVerifiedNeighbourhoodStorefront\)\.filter\(/,path);
 }
});

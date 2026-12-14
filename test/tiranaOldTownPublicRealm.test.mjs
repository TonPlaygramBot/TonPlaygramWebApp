import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {MARKET_ID,NINE_STOREY_IDS} from '../webapp/src/games/tirana-city-source/oldTownExterior.mjs';
import {URBAN_MONUMENTS} from '../webapp/src/games/tirana-landmarks/urbanMonuments.mjs';
import {roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';
import {oldTownRacks,marketSettPolygons,MARKET_SETT_ID,MARKET_ACTIVE_APPROACH_LIMIT} from '../webapp/src/games/tirana-neighbourhood/oldTownPublicRealm.mjs';
const clipping=createRequire(new URL('../webapp/package.json',import.meta.url))('polygon-clipping');
const area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-p[1]*q[0];},0))*.5;
const total=polygons=>polygons.reduce((s,p)=>s+area(p[0])-p.slice(1).reduce((s,h)=>s+area(h),0),0);

test('maps the existing street capacity without moving it or guessing a wall rack',()=>{
 const racks=oldTownRacks(WORLD,NEIGHBOURHOOD.places);
 assert.equal(racks.length,1);const [r]=racks;
 assert.equal(r.id,'node/6847572247');assert.equal(r.capacity,8);assert.equal(r.count,4);
 const source=NEIGHBOURHOOD.places.find(p=>p.id===r.id);
 assert.deepEqual([r.x,r.z],source.point);
 assert.equal(oldTownRacks(WORLD,NEIGHBOURHOOD.places,()=>true).length,0);
});

test('adds only the mapped sett portion north of construction, not street or canopy floor',()=>{
 const beds=marketSettPolygons(WORLD,NEIGHBOURHOOD.polygonFeatures);
 const p=NEIGHBOURHOOD.polygonFeatures.find(p=>p.id===MARKET_SETT_ID);
 assert.equal(p.tags.surface,'sett');
 assert.ok(beds.length&&total(beds)>4850&&total(beds)<5000);
 assert.ok(total(clipping.difference(beds,[p.p,...p.holes??[]]))<.15,'must stay on the mapped market parcel');
 const canopy=WORLD.buildings.find(b=>b.id===MARKET_ID);
 assert.ok(total(clipping.intersection(beds,[canopy.p]))<.01,'existing canopy surface stays unique');
 assert.ok(beds.flat(2).every(v=>v[1]<=MARKET_ACTIVE_APPROACH_LIMIT+.001));
 const local=WORLD.roads.filter(r=>!r.walk&&!r.tunnel&&[r.a,r.b].some(p=>p[0]>385&&p[0]<582&&p[1]>-405&&p[1]<-230));
 for(const r of local){const ring=roadRing(r);if(ring)assert.ok(total(clipping.intersection(beds,[ring]))<.01);}
 assert.deepEqual(marketSettPolygons(WORLD,[{...p,tags:{...p.tags,surface:'asphalt'}}]),[]);
});

test('market paving is clipped away from the live racing corridor mask',()=>{
 const a=[430,-350],b=[558,-350],track={width:7,points:[a,b]};
 const road=[roadRing({a,b,w:7})],dry=marketSettPolygons(WORLD,NEIGHBOURHOOD.polygonFeatures);
 const routed=marketSettPolygons(WORLD,NEIGHBOURHOOD.polygonFeatures,track);
 assert.ok(total(clipping.intersection(dry,road))>5);
 assert.ok(total(routed)>100&&total(routed)<total(dry));
 assert.ok(total(clipping.intersection(routed,road))<.01);
});

test('shared scoped visuals do not replace heritage areas or existing mapped buildings',()=>{
 assert.equal(NINE_STOREY_IDS.length,4);
 assert.ok(URBAN_MONUMENTS.some(o=>o.id==='unknown-partisan'&&o.mapSource.endsWith('3006044550')));
 const paths='../webapp/src/games/';
 const read=p=>readFileSync(new URL(paths+p,import.meta.url),'utf8');
 assert.match(read('tirana-neighbourhood/NeighbourhoodLayer.ts'),/new OldTownPublicRealmLayer\(options\)/);
 assert.match(read('tirana-expansion/WorldEnhancements.ts'),/new NeighbourhoodLayer\(\{\.\.\.options/);
});

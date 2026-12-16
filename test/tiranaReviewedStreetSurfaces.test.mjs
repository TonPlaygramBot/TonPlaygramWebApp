import test from 'node:test';
import assert from 'node:assert/strict';
import {compareSegment,orientedSurface,finishSignature} from '../webapp/scripts/tirana/checkStreetSegments.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {reviewedSurface,streetSurfaceStyle,streetProjection} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {isKalajaPromenade,KALAJA_PAVING_ID} from '../webapp/src/games/tirana-neighbourhood/kalajaPromenade.mjs';
import {edges} from '../webapp/src/games/tirana-environment/streetSurfaceEvidence.mjs';

test('centreline evidence needs both endpoints, an unambiguous way, grade, use and archive identity',()=>{
 const item={way:'5',a:[5,0,'a'],b:[0,0,'b'],tags:{highway:'residential'}};
 const road={a:[0,0],b:[5,0],way:'5',nodeA:'b',nodeB:'a',highway:'residential'};
 assert.equal(compareSegment(road,[item]),'matched');
 assert.equal(compareSegment(road,[item,item]),'ambiguous');
 assert.equal(compareSegment({...road,layer:1},[{...item,tags:{...item.tags,layer:'2'}}]),'grade');
 assert.equal(compareSegment(road,[]),'geometry');
 for(const [change,expected] of [[{a:[0,.01]},'geometry'],[{b:[4,0]},'geometry'],[{way:'3'},'identity'],
   [{nodeB:'z'},'identity'],[{bridge:true},'grade'],[{layer:1},'grade'],[{highway:'service'},'class']])
  assert.equal(compareSegment({...road,...change},[item]),expected);
 assert.equal(compareSegment({a:road.a,b:road.b,walk:true},[item]),'use');
});

test('reverse direction swaps both side fields and incline without copying route rules',()=>{
 const tags={sidewalk:'right','sidewalk:left:surface':'concrete','sidewalk:right':'separate',
  'sidewalk:both:surface':'sett',incline:'up',surface:'asphalt',access:'no',oneway:'yes'};
 const opposite=orientedSurface(tags,true);
 assert.deepEqual(opposite,{sidewalk:'left','sidewalk:right:surface':'concrete','sidewalk:left':'separate',
  'sidewalk:both:surface':'sett',incline:'down',surface:'asphalt'});
 assert.deepEqual(orientedSurface(opposite,true),orientedSurface(tags,false));
});

test('one visual-only overlay on the same original edges in both games, including the photographed boulevard',()=>{
 assert.equal(edges.length,6489);
 let count=0,bonds=0,changes=0;
 const promenade={};
 assert.equal(WORLD.roads.length,november.roads.length);
 for(const [i,road] of WORLD.roads.entries()){
  const result=reviewedSurface(road),other=reviewedSurface(november.roads[i]);
  assert.equal(result===road,other===november.roads[i]);
  if(result===road)continue;
  count++;
  assert.deepEqual(result.tags,other.tags);
  const before=finishSignature(road),after=finishSignature(result);
  assert.deepEqual(after,finishSignature(other));
  if(after.some((value,i)=>value!==before[i]))changes++;
  if(isKalajaPromenade(road)){
   assert.equal(result.tags.highway,'pedestrian');
   assert.equal(result.tags.surface,'paving_stones');
   assert.equal(streetSurfaceStyle(result),KALAJA_PAVING_ID);
   assert.deepEqual(after,before);
   const name=road.name??'';
   promenade[name]=(promenade[name]??0)+1;
  }
  assert.equal(result,reviewedSurface(road));
  assert.equal(result.a,road.a);
  assert.equal(result.b,road.b);
  assert.equal(result.w,road.w);
  assert.notEqual(result.tags,road.tags);
  assert.ok(!road.reviewedSurface&&!road.bridge&&!road.tunnel&&!road.cycle);
  assert.equal(Number(road.layer??0),0);
  if(result.tags.bond!=='herringbone')continue;
  bonds++;
  assert.ok(!road.walk);
  assert.equal(result.tags.surface,'paving_stones');
  assert.equal(streetSurfaceStyle(result),22);
  assert.deepEqual(streetProjection(result,22),streetProjection(road,0));
  assert.notEqual(streetSurfaceStyle(result,true),22);
  for(const change of [{bridge:true},{cycle:true},{tunnel:true},{walk:true},{layer:-1},{access:'private'},
    {tags:{...road.tags,surface:'gravel'}},{b:[road.b[0],road.b[1]+.01]}]){
   const stale={...road,...change};
   assert.equal(reviewedSurface(stale),stale);
  }
 }
 assert.equal(count,edges.length);
 assert.equal(bonds,11);
 // The original 5,911 changes in docs/tirana-current-street-surfaces.md
 // predate the 38 additional authored edges in docs/tirana-kalaja-promenade.md.
 assert.deepEqual(promenade,{'Shëtitorja Murat Toptani':16,'Rruga Murat Toptani':1,
  'Kalaja e Tiranës':18,'':20});
 assert.equal(changes,5911-promenade['Kalaja e Tiranës']-promenade['']);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {mappedApartmentWindowRows} from '../webapp/src/games/tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {wallWindowProjection,regionalWindowBayDimensions,regionalWindowHeight} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';
import {cityFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../webapp/src/games/tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from '../webapp/src/games/tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../webapp/src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {COMPLETION_MESHES} from '../webapp/src/games/tirana-city-completion/meshData.mjs';
import {buildingGround} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {indexPartyWalls} from '../webapp/src/games/tirana-neighbourhood/partyWalls.mjs';

const apt={id:'apt',h:14.4,roofHeight:2.4,tags:{building:'apartments','building:levels':'5'},p:[[0,0],[12,0],[12,3.1],[0,3.1]]};
const close=b=>facadeModules(b,{allowEstimatedHeight:true}).filter(p=>p.model==='window_bay');
const checkGrid=(b)=>{
 const rows=mappedApartmentWindowRows(b),style=cityFacadeCharacter(b),meshes=close(b);
 assert(rows&&meshes.length);
 for(const e of facadeEdges(b.p)){
  const grid=wallWindowProjection(b,rows,e.length,style,true);
  if(!grid)continue;
  // Every near bay covers the same cell as the distant wall and merged pane.
  for(const row of rows.filter(r=>r.ornament))for(let j=0;j<grid.columns;j++){
   const s=(j+.5)*e.length/grid.columns;
   const x=e.a[0]+e.ux*s+e.nx*.065,z=e.a[1]+e.uz*s+e.nz*.065;
   const m=meshes.find(m=>Math.abs(m.x-x)<1e-7&&Math.abs(m.z-z)<1e-7&&Math.abs(m.y-buildingGround(b)-row.y)<1e-7);
   assert(m,'missing close bay at the shared wall grid');
   const planeWidth=regionalWindowBayDimensions(e.length,style).glassWidth;
   if(planeWidth)assert(Math.abs(m.scaleX*1.34-planeWidth)<1e-8);
   assert(Math.abs(m.scaleY*1.51-regionalWindowHeight(row.height,style))<1e-8);
  }
 }
 return rows;
};
test('upper apartment bays use one wall grid and preserve ground-level retail space',()=>{
 const rows=checkGrid(apt);
 assert.deepEqual(rows.filter(r=>r.ornament).map(r=>+r.y.toFixed(3)),[3.648,6.048,8.448,10.848]);
 assert.ok(close(apt).some(m=>Math.abs(Math.sin(m.yaw))>.99));
 assert(!close(apt).some(m=>m.y<3));
});
test('aligned glazing follows real terrain and leaves unsupported source tags unchanged',()=>{
 const elevated={...apt,p:apt.p.map(([x,z])=>[x+6040,z+1000])};
 assert(buildingGround(elevated)>0);checkGrid(elevated);
 assert.equal(mappedApartmentWindowRows({...apt,tags:{building:'house'}}),null);
 assert.equal(mappedApartmentWindowRows({...apt,tags:{...apt.tags,construction:'apartments'}}),null);
 assert.equal(mappedApartmentWindowRows({...apt,h:3.2}),null);
});
test('mapped apartment census has hundreds of eligible existing building shells',()=>{
 const eligible=NEIGHBOURHOOD.buildings.filter(b=>
  !HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&!AGED_HOUSING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&
  mappedApartmentWindowRows(b)&&close(b).length);
 assert(eligible.length>=350);
 console.log('Existing eligible apartment facades:',eligible.length);
});

test('the authored glass covers the merged pane in front without a shared depth plane',()=>{
 const model=COMPLETION_MESHES.models.window_bay.find(p=>p.material==='glass');
 const axes=[0,1,2].map(k=>model.position.filter((_,i)=>i%3===k));
 const extent=axes.map(v=>Math.max(...v)-Math.min(...v));
 assert(Math.abs(extent[0]-1.34)<1e-8);
 assert(Math.abs(extent[1]-1.51)<1e-8);
 assert(Math.min(...axes[2])+.065>.055+.01);
});

test('apartment fittings skip shared walls and retain the exposed floor numbers',()=>{
 const pair=NEIGHBOURHOOD.buildings.filter(b=>['410005597','410005600'].includes(b.id));
 const building=pair.find(b=>b.id==='410005597');
 const edge=facadeEdges(building.p)[0],partyWalls=indexPartyWalls(pair);
 assert.equal(partyWalls.get(edge.a)?.id,'410005600');
 const wall=walls=>facadeModules(building,{allowEstimatedHeight:true,partyWalls:walls}).filter(m=>
  m.model!=='entrance_bay'&&Math.abs(m.yaw-edge.yaw)<1e-6&&
  Math.abs((m.x-edge.x)*edge.nx+(m.z-edge.z)*edge.nz)<.1&&
  Math.abs((m.x-edge.x)*edge.ux+(m.z-edge.z)*edge.uz)<edge.length/2);
 const original=wall();
 for(const model of ['window_bay','air_conditioner','balcony_bay'])assert(original.some(m=>m.model===model));
 assert.deepEqual(wall(partyWalls),[]);
 const lower=new WeakMap([[edge.a,{...building,h:9.6}]]);
 const exposed=wall(lower);
 assert(exposed.some(p=>p.flat?.row===3));
 assert.deepEqual(exposed,original.filter(p=>p.y-buildingGround(building)>9.6));
});

test('the apartment condenser fits the scaled Blender surround and mounts flush on an oblique wall',()=>{
 const axis=(model,k)=>COMPLETION_MESHES.models[model].flatMap(part=>part.position.filter((_,i)=>i%3===k));
 const radius=Math.max(...axis('air_conditioner',0)),back=Math.min(...axis('air_conditioner',2));
 const frame=Math.max(...axis('window_bay',0));
 const b=NEIGHBOURHOOD.buildings.find(b=>b.id==='449528320'),edge=facadeEdges(b.p)[0];
 const parts=facadeModules(b,{allowEstimatedHeight:true});
 const along=p=>(p.x-edge.x)*edge.ux+(p.z-edge.z)*edge.uz;
 const depth=p=>(p.x-edge.x)*edge.nx+(p.z-edge.z)*edge.nz;
 let checked=0;
 for(const [i,m] of parts.entries()){
  if(m.model!=='air_conditioner'||Math.abs(m.yaw-edge.yaw)>1e-6||Math.abs(depth(m))>.2)continue;
  const win=parts[i-1];
  assert(win.flat&&win.scaleX>1);
  assert(Math.abs(depth(m)+back)<1e-6);
  assert(along(m)-radius>=along(win)+frame*win.scaleX+.059);
  assert(along(m)+radius<=edge.length/2-.039);
  checked++;
 }
 assert(checked>0);
 const narrow=NEIGHBOURHOOD.buildings.find(b=>b.id==='316664968');
 const corner=facadeEdges(narrow.p)[4];
 const onCorner=facadeModules(narrow,{allowEstimatedHeight:true}).filter(m=>Math.abs(m.yaw-corner.yaw)<1e-6&&
  Math.hypot(m.x-corner.x,m.z-corner.z)<2);
 assert(onCorner.some(m=>m.model==='window_bay'));
 assert(!onCorner.some(m=>m.model==='air_conditioner'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {YARD_ENCLOSURES} from '../webapp/src/games/tirana-environment/mappedYardEnclosures.mjs';
import {PITCH_FENCES} from '../webapp/src/games/tirana-environment/mappedPitchFences.mjs';
import {BOUNDARY_INFILL} from '../webapp/src/games/tirana-environment/mappedBoundaryInfill.mjs';
import {BOUNDARY_EXTENSIONS} from '../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs';

const rows=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
  ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,...PITCH_FENCES,...YARD_ENCLOSURES];
const key=(x,z)=>x+','+z;
const entry=new URL('../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href && ['./fenceVisualArt','./perimeterFinishes','./yardGateArt'].includes(id))id+='.ts';
  return next(id,context);
}});
const {MappedPerimeterWalls}=await import(entry.href).finally(()=>hooks.deregister());
const fixture=()=>new MappedPerimeterWalls({roads:[],buildings:[],water:[]});

test('Dritan Hoxha and Llazi Miho transfer only verified railing tags, preserving every mapped span',()=>{
  const layer=fixture();
  const source=new Map(rows.map(r=>[[r[0],r[1],...r.slice(2,6)].join(','),r]));
  const ids=new Set();
  let changed=0,length=0,bays=0;
  try{
    for(const panels of layer.cells.values())for(const p of panels){
      const k=[p.id,p.edgeIndex,...p.a,...p.b].join(','),r=source.get(k);
      assert.ok(source.delete(k));
      assert.deepEqual([p.height,p.depth,p.surveyedHeight],[r[6],r[7],r[9]]);
      if(r[8]===p.style)continue;
      assert.equal(r[8],'wire-mesh');
      assert.equal(p.style,'metal-rail');
      assert.equal(p.surveyedHeight,false);
      ids.add(p.id);changed++;length+=p.len;bays+=Math.ceil(p.len/1.85);
    }
    assert.equal(source.size,0);
    assert.deepEqual([...ids].sort(),[1184247133,1184320832,1184323879,1184323880,1184323881,1184323883,1184906110,
      1239504783,1239504784,1239504790,1239510957,1239510958,1239510959,1239510964,1239510967]);
    assert.deepEqual([changed,length.toFixed(2),bays],[58,'401.60',250]);
  }finally{layer.dispose();}
});

test('corner posts fill only exact two-way joins and fit inside the approved endpoint disk at either LOD',()=>{
  const layer=fixture();
  const ends=new Map(),seen=new Set();
  for(const [cell,panels] of layer.cells)for(const p of panels)for(const pt of [p.a,p.b]){
    const k=key(...pt);
    if(!ends.has(k))ends.set(k,[]);
    ends.get(k).push({cell,p});
  }
  const matrix=new T.Matrix4(),v=new T.Vector3();
  const yards=new Set(YARD_ENCLOSURES.map(r=>r.slice(0,6).join(','))),yardCorners=new Set();
  const additions=new Set(BOUNDARY_EXTENSIONS.map(r=>r.slice(0,6).join(',')));
  const infill=new Set(BOUNDARY_INFILL.map(r=>r.slice(0,6).join(',')));
  const pitches=new Set(PITCH_FENCES.map(r=>r[0]));
  let crossCell=0,added=0,filled=0,filledAcross=0,pitchCorners=0,pitchAcross=0,disposals=0;
  try{
    layer.cornerGeometry.addEventListener('dispose',()=>disposals++);
    for(const [cellKey,panels] of layer.cells){
      const cell=layer.load(cellKey,panels),{x,z}=cell.root.position;
      const mesh=cell.root.getObjectByName('Tirana:boundary-returns');
      if(!mesh)continue;
      for(const battery of [true,false]){
        layer.selectDetail(cell,x-40,z,battery);
        assert.equal(mesh.visible,true);
      }
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        const {elements:m}=matrix;
        const point=panels.flatMap(p=>[p.a,p.b]).find(([u,w])=>Math.hypot(x+m[12]-u,z+m[14]-w)<.00001);
        assert.ok(point);
        const k=key(...point);
        assert.ok(!seen.has(k));
        seen.add(k);
        const pair=ends.get(k);
        assert.equal(pair.length,2);
        if(pair.some(({p})=>yards.has([p.id,p.edgeIndex,...p.a,...p.b].join(',')))){
          yardCorners.add(k);
        }else if(pitches.has(pair[0].p.id)){
          pitchCorners++;
          if(pair[0].cell!==pair[1].cell)pitchAcross++;
        }else if(pair.some(({p})=>infill.has([p.id,p.edgeIndex,...p.a,...p.b].join(',')))){
          filled++;
          if(pair[0].cell!==pair[1].cell)filledAcross++;
        }else if(pair.some(({p})=>additions.has([p.id,p.edgeIndex,...p.a,...p.b].join(','))))added++;
        const [{p},{p:q}]=pair;
        assert.equal(p.id,q.id);
        assert.equal(p.style,q.style);
        if(pair[0].cell!==pair[1].cell)crossCell++;
        const radius=p.depth/2+(p.style==='wire-mesh'||p.style==='metal-rail'?0:.0275);
        for(let j=0;j<pos.count;j++){
          v.fromBufferAttribute(pos,j).applyMatrix4(matrix);
          assert.ok(Math.hypot(v.x-m[12],v.z-m[14])<=radius);
          assert.ok(v.y<=p.height+.0525);
        }
      }
    }
    // A pre-existing fence terminates at the fourth corner. Do not
    // duplicate a pier where three panels already share an endpoint.
    const shared=key(1429.6661,16.7871);
    assert.equal(ends.get(shared).length,3);
    assert.equal(seen.has(shared),false);
    assert.deepEqual([pitchCorners,pitchAcross],[3,1]);
    assert.deepEqual(yardCorners,new Set([key(457.3507,2515.4758),key(-2392.0086,-3490.895)]));
    assert.deepEqual([seen.size-added-filled-pitchCorners-yardCorners.size,crossCell-filledAcross-pitchAcross,added,filled,filledAcross],[142,11,22,12,2]);
    layer.update({x:50000,z:50000});
    assert.equal(layer.group.children.length,0);
    assert.equal(disposals,0);
  }finally{layer.dispose();layer.dispose();}
  assert.equal(disposals,1);
  assert.equal(layer.corners.size,0);
});

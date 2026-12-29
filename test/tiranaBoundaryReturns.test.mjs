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
  const ends=new Map(),seen=new Set(),shallow=new Set(),ways=new Set();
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
        // Measure the exposed gap independently in world space. Only exact
        // matching ends qualify, regardless of which end each way uses.
        const tangents=pair.map(({p})=>{
          const [a,b]=key(...p.a)===k?[p.a,p.b]:[p.b,p.a];
          return new T.Vector2(b[0]-a[0],b[1]-a[1]).normalize();
        });
        const [first,second]=tangents;
        if(first.dot(second)<-.9){
          const p=pair[0].p;
          const width=['metal-rail','wire-mesh','wood-rail'].includes(p.style)?Math.min(.2,p.depth):p.depth+.055;
          assert.ok(first.add(second).length()*width/2>=.01);
          shallow.add(k);
          ways.add(p.id);
        }else if(pair.some(({p})=>yards.has([p.id,p.edgeIndex,...p.a,...p.b].join(',')))){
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
        if(!shallow.has(k)&&pair[0].cell!==pair[1].cell)crossCell++;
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
    assert.deepEqual(yardCorners,new Set([key(457.3507,2515.4758),key(-2392.0086,-3490.895),
      key(-247.9357,-986.696),key(-85.1169,-181.5407),key(-59.9045,-279.48),key(81.6059,-2593.2217)]));
    assert.equal(shallow.size,107);
    assert.equal(ways.size,36);
    assert.ok(shallow.has(key(-144.5198,-78.3359)),'one continuous railing across the cell boundary at way 1292681654');
    assert.ok(shallow.has(key(152.2357,1568.0424)), 'preserve the 19° stone return at way 249187589');
    assert.ok(shallow.has(key(3318.2879,1887.4529)), 'preserve the 24° concrete return at way 980528372');
    assert.deepEqual([seen.size-shallow.size-added-filled-pitchCorners-yardCorners.size,crossCell-filledAcross-pitchAcross,added,filled,filledAcross],[142,11,22,12,2]);
    layer.update({x:50000,z:50000});
    assert.equal(layer.group.children.length,0);
    assert.equal(disposals,0);
  }finally{layer.dispose();layer.dispose();}
  assert.equal(disposals,1);
  assert.equal(layer.corners.size,0);
});

test('reviewed plaster and stone plinths carry open ironwork inside the existing panel envelope at both distances',()=>{
  const layer=fixture(),resources=new Set();
  const vector=new T.Vector3(),m=new T.Matrix4();
  try{
    for(const [id,site,count,sill] of [[1233009531,'qemal-stafa',17,.745],[1181516497,'zhan-dark',11,.255]]){
      const [key,panels]=[...layer.cells].find(([,ps])=>ps.some(p=>p.id===id));
      const cell=layer.load(key,panels),origin=cell.root.position;
      const runs=panels.filter(p=>p.id===id);
      for(const detail of ['near','far']){
        const mesh=cell.root.getObjectByName('Tirana:railed-wall:'+site+':'+detail);
        assert.equal(mesh.count,count);
        const g=mesh.geometry,pos=g.attributes.position;
        resources.add(g);
        g.addEventListener('dispose',()=>assert.ok(resources.delete(g)));
        assert.ok(g.index.count/3<=(detail==='near'?360:132));
        const unit=new T.Mesh(g,mesh.material);
        for(const face of [1,-1]){
          const hits=y=>new T.Raycaster(new T.Vector3(0,y,face),new T.Vector3(0,0,-face)).intersectObject(unit,false);
          assert.ok(hits(sill-.06).length>0);
          assert.equal(hits((sill+.995)/2).length,0);
        }
        let i=0;
        for(const p of runs){
          const dx=(p.b[0]-p.a[0])/p.len,dz=(p.b[1]-p.a[1])/p.len;
          const fence=site==='zhan-dark';
          for(let j=0;j<Math.ceil(p.len/1.85);j++){
            mesh.getMatrixAt(i++,m);
            for(let v=0;v<pos.count;v++){
              vector.fromBufferAttribute(pos,v).applyMatrix4(m).add(origin);
              const x=vector.x-p.a[0],z=vector.z-p.a[1],u=x*dx+z*dz;
              assert.ok(u>=-1e-5&&u<=p.len+1e-5,'do not bridge an entrance');
              assert.ok(Math.abs(z*dx-x*dz)<=(p.depth+(fence?0:.055))/2+1e-5);
              assert.ok(vector.y>=-.03001&&vector.y<=(fence?p.height*.991-.025:p.height+.0225)+1e-5);
            }
          }
        }
      }
      assert.ok(!cell.root.children.some(m=>m.name==='wire-mesh:near'),'replace the old mesh');
    }
    assert.equal(resources.size,4);
  }finally{layer.dispose();}
  assert.equal(resources.size,0);
});

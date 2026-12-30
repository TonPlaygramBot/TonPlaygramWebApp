import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {boundaryTint,fenceCloseUp,stoneTones,wallFinish,wallUnit} from '../webapp/src/games/tirana-environment/perimeterFinishes.ts';
import {FENCE_STYLES,fenceUnitGeometry} from '../webapp/src/games/tirana-environment/fenceVisualArt.ts';
import {WALL_CELL} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

// Resolve the extensionless imports exactly as the Vite client does.
const entry=new URL('../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href && ['./fenceVisualArt','./perimeterFinishes','./yardGateArt'].includes(id))id+='.ts';
  return next(id,context);
}});
const {MappedPerimeterWalls}=await import(entry.href).finally(()=>hooks.deregister());

test('every detailed wall and fence stays inside the clipped bay and uses a bounded indexed mesh',()=>{
  for(const style of [...Object.keys(stoneTones),...FENCE_STYLES]){
    const fence=FENCE_STYLES.includes(style);
    const g=fence?fenceCloseUp(style):wallUnit(style);
    const {min,max}=g.boundingBox;
    assert.ok(min.x>=-.5 && max.x<=.5 && min.z>=-.5 && max.z<=.5,style);
    assert.ok(min.y>=-1e-6 && max.y<=1,style);
    const {position,normal,uv,color}=g.attributes;
    assert.ok(new Set(color.array).size>10);
    for(const attr of [position,normal,uv,color]){
      assert.equal(attr.count,position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(g.index.count/3 <= (fence ? 252 : 132));
    if(fence){
      const far=fenceUnitGeometry(style,false);
      assert.ok(far.index.count<g.index.count);
      far.dispose();
    }else{
      // A coping on both ends, with a recessed middle below the cap.
      assert.ok(position.array.some((v,i)=>i%3===1 && v>.99));
      for(let i=0;i<position.count;i++)if(position.getY(i)>.99)
        assert.ok(Math.abs(position.getX(i))>.4);
    }
    g.dispose();
  }
});

test('masonry, concrete and stone use repeatable relief, one small map each and consistent way tones',()=>{
  const marks=new Set();
  for(const style of Object.keys(stoneTones)){
    const a=wallFinish(style),b=wallFinish(style);
    assert.equal(a.map,a.bumpMap);
    assert.ok(a.bumpScale>0 && a.map.generateMipmaps && a.vertexColors);
    const pixels=a.map.image.data;
    assert.ok(pixels.byteLength<=128*1024);
    assert.deepEqual(pixels,b.map.image.data);
    marks.add(new Set(pixels).size);
    assert.equal(boundaryTint(style,457537886).getHex(),boundaryTint(style,457537886).getHex());
    assert.ok(new Set(Array.from({length:20},(_,i)=>boundaryTint(style,i).getHex())).size>=3);
    for(const material of [a,b]){material.map.dispose();material.dispose();}
  }
  assert.equal(marks.size,3);
});

test('streamed near piers preserve every mapped endpoint, the far shell and the existing clearance',()=>{
  // The existing release tests check road and ribbon masking in both game
  // worlds. An empty mask here checks every candidate, including short ends.
  const layer=new MappedPerimeterWalls({roads:[],buildings:[],water:[]});
  const position=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion();
  const matrix=new T.Matrix4();
  const checked=new Set();
  for(const [key,panels] of layer.cells){
    const masonry=panels.filter(p=>Object.hasOwn(stoneTones,p.style));
    if(!masonry.length)continue;
    const cell=layer.load(key,panels);
    const {x,z}=cell.root.position;
    const finish=p=>p.id===1233009531?'qemal-stafa':p.id===1181516496?'stone':p.style;
    for(const style of new Set(masonry.map(finish))){
      const near=cell.near.find(m=>style==='qemal-stafa'?m.name==='Tirana:railed-wall:qemal-stafa:near':
        m.material.map?.name==='Tirana · '+style+' relief');
      let index=0;
      for(const p of masonry.filter(p=>finish(p)===style)){
        let start=p.a;
        do{
          assert.ok(index<near.count);
          near.getMatrixAt(index++,matrix);
          matrix.decompose(position,rotation,scale);
          assert.ok(scale.z<=p.depth+.055001 && scale.x<=3.25001);
          assert.ok(Math.abs(scale.y-(p.height+.0525))<1e-5);
          const endX=matrix.elements[0]/2,endZ=matrix.elements[2]/2;
          const centerX=x+position.x,centerZ=z+position.z;
          assert.ok(Math.hypot(centerX-endX-start[0],centerZ-endZ-start[1])<1e-4);
          start=[centerX+endX,centerZ+endZ];
        }while(Math.hypot(start[0]-p.b[0],start[1]-p.b[1])>1e-4);
      }
      assert.equal(index,near.count);
      checked.add(style);
    }
    layer.selectDetail(cell,x+WALL_CELL+35,z,true);
    assert.ok(cell.far.every(m=>m.visible) && cell.near.every(m=>!m.visible));
    layer.selectDetail(cell,x+WALL_CELL+35,z,false);
    assert.ok(cell.near.every(m=>m.visible) && cell.far.every(m=>!m.visible));
    // A viewer moving briefly back and forth across the threshold sees
    // the same surface until they leave the small transition band.
    for (const [distance,detailed] of [[64,true],[68,false],[64,false],[60,true]]){
      layer.selectDetail(cell,x+WALL_CELL+distance,z,false);
      assert.ok(cell.near.every(m=>m.visible===detailed));
      assert.ok(cell.far.every(m=>m.visible!==detailed));
    }
  }
  assert.deepEqual(checked,new Set([...Object.keys(stoneTones),'qemal-stafa']));
  const shared=new Set(),instances=new Set();
  layer.group.traverse(o=>{
    if(!o.isInstancedMesh)return;
    instances.add(o);
    shared.add(o.material);shared.add(o.geometry);
    if(o.material.map)shared.add(o.material.map);
  });
  for(const pool of [shared,instances])for(const r of pool)
    r.addEventListener('dispose',()=>assert.ok(pool.delete(r)));
  layer.update({x:50000,z:50000},true);
  assert.equal(instances.size,0);
  assert.ok(shared.size>0);
  layer.dispose();layer.dispose();
  assert.equal(shared.size,0);
});

test('fence half-posts join at the clipped edge and retain both rails through a detail switch',()=>{
  const material=new T.MeshBasicMaterial();
  for(const style of FENCE_STYLES){
    const near=fenceCloseUp(style),far=fenceUnitGeometry(style,false);
    try{
      const corners=g=>{
        const p=g.attributes.position,result=new Set();
        for(let i=0;i<p.count;i++){
          if(Math.abs(Math.abs(p.getX(i))-.46)>1e-6)continue;
          result.add([p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(5)).join(','));
        }
        return result;
      };
      const rails=corners(near);
      assert.equal(rails.size,16,style);
      // Both structural rails must survive every detail switch.
      const farCorners=corners(far);
      for(const point of rails)assert.ok(farCorners.has(point),style+' rail corner '+point);
      assert.equal(near.boundingBox.max.y,far.boundingBox.max.y);
      for(const g of [near,far]){
        const mesh=new T.Mesh(g,material);
        for(const sign of [-1,1]){
          const line=new T.Raycaster(new T.Vector3(sign,.5,0),new T.Vector3(-sign,0,0));
          const hit=line.intersectObject(mesh,false)[0];
          assert.equal(hit.point.x,sign*.5,style+' post meets the bay endpoint');
        }
      }
    }finally{near.dispose();far.dispose();}
  }
  material.dispose();
});

test('every mapped fence bay stays on its original segment in both streamed meshes',t=>{
  const layer=new MappedPerimeterWalls({roads:[],buildings:[],water:[]});
  const matrix=new T.Matrix4();
  let runs=0,bays=0,seams=0;
  try{
    for(const [key,panels] of layer.cells){
      const finish=p=>p.id===1181516497?'Tirana:railed-wall:zhan-dark':p.style;
      const styles=new Set(panels.filter(p=>FENCE_STYLES.includes(p.style)).map(finish));
      if(!styles.size)continue;
      const cell=layer.load(key,panels);
      const {x,z}=cell.root.position;
      for(const style of styles){
        const near=cell.near.find(m=>m.name===style+':near');
        const far=cell.far.find(m=>m.name===style+':far');
        let index=0;
        for(const p of panels.filter(p=>finish(p)===style)){
          const count=Math.ceil(p.len/1.85);
          runs++;bays+=count;seams+=count-1;
          for(let i=0;i<count;i++,index++){
            for(const mesh of [near,far]){
              mesh.getMatrixAt(index,matrix);
              const m=matrix.elements;
              for(const end of [0,1]){
                const fraction=(i+end)/count;
                const dx=x+m[12]+m[0]*(end-.5)-p.a[0]-(p.b[0]-p.a[0])*fraction;
                const dz=z+m[14]+m[2]*(end-.5)-p.a[1]-(p.b[1]-p.a[1])*fraction;
                assert.ok(Math.hypot(dx,dz)<.0001,style+' segment '+p.id);
              }
            }
          }
        }
        assert.equal(index,near.count);
        assert.equal(index,far.count);
      }
    }
    assert.ok(runs>0&&seams>0);
    t.diagnostic(JSON.stringify({runs,bays,seams}));
  }finally{layer.dispose();}
});

test('distant chain-link bays preserve alternate diagonal strands from both directions',()=>{
  const near=fenceCloseUp('wire-mesh'),far=fenceUnitGeometry('wire-mesh',false);
  function strands(mesh){
    const p=mesh.attributes.position,found=new Set();
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      if(Math.abs(Math.abs(z)-.049)>1e-6)continue;
      // Reconstruct each strand centreline from its pair of strip vertices.
      const y=(p.getY(i)+p.getY(i+1))/2;
      const slope=Math.sign(z)*1.22;
      found.add(slope+':'+(y-slope*p.getX(i)).toFixed(4));
      i++;
    }
    return found;
  }
  try{
    const full=strands(near),coarse=strands(far);
    assert.ok(full.size>coarse.size&&coarse.size>=10);
    for(const slope of [-1.22,1.22])assert.ok([...coarse].some(s=>s.startsWith(slope+':')));
    for(const strand of coarse)assert.ok(full.has(strand),strand);
    assert.ok(far.index.count/3<=112);
  }finally{near.dispose();far.dispose();}
});

test('masonry has staggered mortar joints in every course including the repeat seam',()=>{
  const material=wallFinish('masonry');
  try{
    const {data,width}=material.map.image;
    const value=(x,y)=>data[4*(y*width+x)];
    for(let row=0;row<8;row++){
      const y=row*12+6;
      for(let x=(row%2)*16;x<width;x+=32)
        assert.ok(value(x,y)+15<value(x+1,y),'missing relief in row '+row+' at '+x);
    }
  }finally{material.map.dispose();material.dispose();}
});

test('dry-stone courses use independent dressed edges with a continuous horizontal repeat',()=>{
  const material=wallFinish('stone');
  try{
    const {data,width,height}=material.map.image;
    assert.equal(data.byteLength,256*128*4);
    assert.equal(material.map,material.bumpMap);
    const value=(x,y)=>data[4*(y*width+x)];
    let varied=0;
    for(let row=1;row<6;row++){
      const seam=new Set();
      for(let x=2;x<width;x+=4){
        let joint=row*16-3;
        for(let y=row*16-2;y<=row*16+3;y++)if(value(x,y)<value(x,joint))joint=y;
        seam.add(joint);
      }
      if(seam.size>=3)varied++;
    }
    assert.ok(varied>=4,'dry-stone courses should not read as a straight brick grid');
    let edgeDelta=0,interiorDelta=0,total=0;
    for(let y=0;y<height;y++){
      edgeDelta+=Math.abs(value(0,y)-value(width-1,y));
      for(let x=0;x<width;x++){
        assert.equal(data[4*(y*width+x)+3],255);
        total+=value(x,y);
        if(x)interiorDelta+=Math.abs(value(x,y)-value(x-1,y));
      }
    }
    assert.ok(edgeDelta/height<=interiorDelta/(height*(width-1)), 'atlas seam should not add a visible edge');
    assert.ok(total/(width*height)>195 && total/(width*height)<225,'retain matte stone brightness');
  } finally {material.map.dispose();material.dispose();}
});

test('render and brick have localized splashback without a 64-pixel damp wave',()=>{
  for(const style of ['masonry','concrete']){
    const material=wallFinish(style);
    try{
      const {data,width}=material.map.image;
      const meanRow=y=>Array.from({length:width},(_,x)=>{
        let sum=0;
        for(let i=0;i<9;i++)sum+=data[4*((y+i)*width+x)];
        return sum/9;
      });
      const foot=meanRow(3),body=meanRow(27);
      // A 64-pixel sine produces much larger contrast at its half period
      // than at its full period. Compare whole brick widths to cancel joints.
      const contrast=step=>Math.sqrt(foot.reduce((s,v,i)=>s+(v-foot[(i+step)%width])**2,0)/width);
      assert.ok(contrast(32)<1.4*contrast(64),style);
      assert.ok(foot.reduce((s,v,i)=>s+body[i]-v,0)/width>25,style+' damp plinth');
    }finally{material.map.dispose();material.dispose();}
  }
});

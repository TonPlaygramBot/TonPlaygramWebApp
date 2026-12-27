import {expect,test} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {pavementFrame} from '../tirana-environment/pavementFinish.mjs';
import {generatedPavingRing,roadBendCaps,roadSurfaceIndex} from '../tirana-environment/roadSurfaceCore.mjs';
import {surfaceGeometry} from '../tirana-environment/riverGeometry';
import {attachedSide,CrossingSlopes,CurbBatch,CURB_STYLE,LIP_LEVEL,ROAD_LEVEL} from './sidewalkLevels';
import {UrbanRoadCells} from './UrbanRoadCells';
import {samplePaving} from './streetSampling';

const street={a:[-10,0],b:[10,0],highway:'residential',w:6,tags:{surface:'asphalt'}};
const projection={x:0,z:1/3,bias:0};
const bounds=[-10,-10,10,10];
const finish=(batch:CurbBatch)=>{
  const stream=batch.geometry();
  for(let result=stream.next();;result=stream.next())if(result.done){
    if(!result.value)throw Error('Missing curb faces');
    return result.value;
  }
};
function apron(){
  const base=surfaceGeometry([[[-10,3.02],[-10,4.9],[10,4.9],[10,3.02]]],SIDEWALK_HEIGHT);
  const g=base.toNonIndexed();base.dispose();samplePaving(g,3);return g;
}
function heightAt(geometry:T.BufferGeometry,x:number,z:number){
  const material=new T.MeshBasicMaterial();
  const mesh=new T.Mesh(geometry,material);
  const hit=new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0)).intersectObject(mesh)[0];
  material.dispose();return hit?.point.y;
}

test('respect the mapped side and retain path, separated footway and bridge owners',()=>{
  expect(attachedSide(pavementFrame(street),true)).toBe(true);
  const right=pavementFrame({...street,tags:{...street.tags,sidewalk:'right'}});
  expect(attachedSide(right,true)).toBe(true);expect(attachedSide(right,false)).toBe(false);
  for(const change of [{bridge:true},{walk:true},{cycle:true},{tunnel:true},{layer:1},
    {tags:{...street.tags,sidewalk:'no'}},{tags:{...street.tags,sidewalk:'separate'}},
    {tags:{surface:'dirt'}},{highway:'service'}]){
    const frame=pavementFrame({...street,...change});
    expect(attachedSide(frame,true)||attachedSide(frame,false)).toBe(false);
  }
});

test('the bevel joins the measured edge without entering asphalt or closing a cell seam',()=>{
  const top=apron(),batch=new CurbBatch(bounds,3,new CrossingSlopes([],[]));
  batch.add(top,6,projection);
  const sides=finish(batch),p=sides.getAttribute('position'),n=sides.getAttribute('normal');
  expect(heightAt(top,0,3.1)).toBeCloseTo(.23);
  const mat=new T.MeshBasicMaterial(),wall=new T.Mesh(sides,mat);
  const hit=new T.Raycaster(new T.Vector3(2,.13,0),new T.Vector3(0,0,1)).intersectObject(wall)[0];
  expect(hit?.point.z).toBeCloseTo(3,4);
  expect(heightAt(sides,2,3.01)).toBeCloseTo(.221,3);
  for(let i=0;i<p.count;i++){
    expect(p.getZ(i)).toBeGreaterThanOrEqual(3-1e-5);
    expect(Math.abs(n.getX(i))).toBeLessThan(.001);
    expect(sides.getAttribute('corridorMaterial').getX(i)).toBe(CURB_STYLE);
  }
  mat.dispose();sides.dispose();top.dispose();
});

test('opposite sidewalks share tile bevels and the curb cut continues down the vertical face',()=>{
  const layer=new UrbanRoadCells(false);
  const shaderFor=(material:T.MeshStandardMaterial)=>{
    const shader={...T.ShaderLib.standard,uniforms:{}};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    return shader;
  };
  try{
    const road=shaderFor(layer['asphalt']),paving=shaderFor(layer['pavement']);
    expect(road.fragmentShader).not.toContain('tiranaStone');
    expect(paving.fragmentShader).toContain('tiranaStoneJoint(uv,tile,metresAA,jointTilt)');
    expect(paving.fragmentShader).toContain('jointTilt*vec2(1.,orientation)');
    expect(paving.fragmentShader).toContain('tiranaCurbJoint(cut,spread)');
    expect(paving.fragmentShader).toContain('tiranaCurbJoint(cut,delta.x)');
    expect(paving.fragmentShader).toContain('tiranaStoneFinish(vPaving.xy');
    expect(Object.keys(paving.uniforms)).toEqual(['urbanWear']);
    const samplers=(source:string)=>source.match(/uniform sampler[^;]+;/g);
    expect(samplers(paving.fragmentShader)).toEqual(samplers(T.ShaderLib.standard.fragmentShader));
  }finally{layer.dispose();}
},30000);

test('a side street cuts the raised pavement and lip before any curbs are made',()=>{
  const crossing={...street,a:[0,-7],b:[0,7],w:4};
  const clear=roadSurfaceIndex([street,crossing]);
  const b=new CurbBatch(bounds,3,new CrossingSlopes([],[]));
  for(const polygon of clear([[[-10,3],[-10,4.9],[10,4.9],[10,3]]])){
    const g=surfaceGeometry(polygon,SIDEWALK_HEIGHT),t=g.toNonIndexed();g.dispose();
    samplePaving(t,3);b.add(t,6,projection);t.dispose();
  }
  const sides=finish(b),p=sides.getAttribute('position');
  for(let i=0;i<p.count;i+=3){
    const xs=[p.getX(i),p.getX(i+1),p.getX(i+2)];
    expect(xs.every(x=>x>=2)||xs.every(x=>x<=-2)).toBe(true);
  }
  expect(heightAt(sides,0,3.01)).toBeUndefined();sides.dispose();
});

test('walk crossings and signal beds drop to a smooth lip, retaining draped ground on a slope',()=>{
  const crossings=[
    new CrossingSlopes([{a:[0,1],b:[0,5],walk:true,w:2.4,tags:{footway:'crossing'}}],[]),
    new CrossingSlopes([],[{kind:'crossing-bed',x:0,z:0,w:7,d:2.4,yaw:Math.PI/2}])
  ];
  for(const crossing of crossings){
    const top=apron(),p=top.getAttribute('position');
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+.8+.04*p.getX(i));
    const batch=new CurbBatch(bounds,3,crossing);batch.add(top,6,projection);
    expect(heightAt(top,0,3.23)).toBeCloseTo(.8+LIP_LEVEL,3);
    expect(heightAt(top,1.68,3.23)).toBeCloseTo(.8+.04*1.68+.173,2);
    expect(heightAt(top,3,3.23)).toBeCloseTo(.8+.12+SIDEWALK_HEIGHT,3);
    expect(top.getAttribute('normal').count).toBe(top.getAttribute('position').count);
    top.dispose();
  }
});

test('contact on the face follows the dropped lip independently of world elevation',()=>{
  const crossing=new CrossingSlopes([{a:[0,1],b:[0,5],walk:true,w:2.4,tags:{footway:'crossing'}}],[]);
  const top=apron(),p=top.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+28+.052*p.getX(i));
  const batch=new CurbBatch(bounds,3,crossing);
  batch.add(top,6,projection);
  const side=finish(batch),pos=side.getAttribute('position'),uv=side.getAttribute('uv');
  const material=side.getAttribute('corridorMaterial'),heights=new Set<number>();
  expect(material.array).toBeInstanceOf(Uint8Array);
  expect(material.itemSize).toBe(2);
  let error=0;
  for(let i=0;i<pos.count;i++){
    const ground=28+.052*pos.getX(i);
    const height=pos.getY(i)-ground+uv.getY(i)*3-ROAD_LEVEL;
    error=Math.max(error,Math.abs(height-material.getY(i)/1000));
    heights.add(material.getY(i));
  }
  expect(error).toBeLessThan(.00051);
  expect(Math.min(...heights)).toBe(25);
  expect(Math.max(...heights)).toBe(140);
  expect(heights.size).toBeGreaterThan(2);
  side.dispose();top.dispose();
});

test('source eligibility is counted per side before terrain and junction cuts',()=>{
  const caps=roadBendCaps(WORLD.roads),cells=new Set();
  let donors=0,sides=0;
  for(const r of WORLD.roads){
    const frame=pavementFrame(r);
    if(frame?.profile!==1||!generatedPavingRing(r,caps))continue;
    donors++;sides+=Number(frame.left)+Number(frame.right);
    cells.add(Math.floor((r.a[0]+r.b[0])/1920)+':'+Math.floor((r.a[1]+r.b[1])/1920));
  }
  console.log('Eligible sidewalk segments',{donors,sides,cells:cells.size});
  expect(donors).toBeGreaterThan(32000);expect(sides).toBeGreaterThan(62000);
  expect(cells.size).toBeGreaterThan(70);
},30000);

test('streamed boulevard pavement, curbs and crossings share one drawable and retire together',()=>{
  const layer=new UrbanRoadCells(false),cell=layer['cells'].get('0:1');
  if(!cell)throw Error('Expected central boulevard cell');
  try{
    expect(layer.raisedPavingAt(101,322)).toBeUndefined();
    layer['visible'].add(cell);[...layer['buildRoad'](cell)];[...layer['buildPaving'](cell)];
    const geo=layer.raisedPavingAt(101,322);
    if(!geo||!cell.root)throw Error('Missing merged paving');
    expect(cell.root.children).toHaveLength(1);
    expect(geo.index).toBeNull();
    const p=geo.getAttribute('position'),codes=geo.getAttribute('corridorMaterial');
    const uv=geo.getAttribute('uv'),topJoints=new Set<string>();
    const joint=(i:number)=>[p.getX(i),p.getZ(i),uv.getX(i)].join('/');
    let lips=0,curbs=0,raised=0,bad=0,seams=0,fronts=0,shifted=0;
    for(let i=0;i<p.count;i++){
      const s=codes.getX(i),y=p.getY(i);
      if(s>=32&&s<64){
        topJoints.add(joint(i));
        if(y<LIP_LEVEL-.0001||y>SIDEWALK_HEIGHT+.0001)bad++;
        if(y<.116)lips++;
        if(y>.229)raised++;
      }
      if(i%3===0&&s===CURB_STYLE){
        curbs++;
        // The first triangle spans the two upper corners of the bevel.
        // The next strip continues both signed coordinates down the face.
        if(uv.getY(i)===0&&uv.getY(i+2)===0&&uv.getY(i+1)*3<.02){
          fronts++;
          for(const j of [i,i+2]){
            if(!topJoints.has(joint(j))||uv.getX(j)!==uv.getX(j+6))shifted++;
          }
        }
        if(cell.bounds.some((limit,k)=>[0,1,2].every(j=>Math.abs((k%2?p.getZ(i+j):p.getX(i+j))-limit)<.001)))seams++;
      }
    }
    expect(lips).toBeGreaterThan(0);expect(curbs).toBeGreaterThan(100);
    expect(fronts).toBeGreaterThan(0);expect(shifted).toBe(0);
    expect(raised).toBeGreaterThan(100);expect(bad+seams).toBe(0);
    cell.root.visible=false;expect(layer.raisedPavingAt(101,322)).toBeUndefined();
    let disposed=0;geo.addEventListener('dispose',()=>disposed++);
    layer.dispose();expect(disposed).toBe(1);expect(layer.raisedPavingAt(101,322)).toBeUndefined();
  }finally{layer.dispose();}
},60000);

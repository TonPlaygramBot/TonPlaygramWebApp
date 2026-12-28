import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {clearRoadSegment} from '../tiranastreets/shared/streetSafety.mjs';
import {segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {WATER_PATHS} from './riverGeometry';
import {bridgeRailSections,lanaBridgeDeck} from './infrastructureCore.mjs';
import {InfrastructureLayer} from './InfrastructureLayer';
import {EnvironmentMaterials} from './EnvironmentMaterials';

const bridges=WORLD.roads.filter(r=>lanaBridgeDeck(r));
const wood={x:-645.965,z:563.01};
const marker='Lana · recessed bridge markers';

test('Lana curb and slab edges follow the relief beneath the visible parapet feet',()=>{
  const layer=new InfrastructureLayer(false);
  const lana=WATER_PATHS.filter(p=>p.lana);
  const crossings=WORLD.roads.filter(r=>{
    if (!r.bridge || r.tunnel) return false;
    const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
    return lana.some(p=>p.line.some((v,i)=>i>0&&segmentDistance(x,z,p.line[i-1],v)<p.width/2+8));
  });
  const seen=new WeakSet<T.InstancedMesh>();
  const faces:{matrix:T.Matrix4;geometry:T.BufferGeometry}[]=[];
  const shared=new Set<T.BufferGeometry>();
  let seconds=0,checked=0,worst=0,original=0,shoulders=0;
  for(const r of crossings) {
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
    const x=r.a[0]+dx/2,z=r.a[1]+dz/2;
    layer.update({x,z},seconds++);
    layer.group.traverseVisible(mesh=>{
      if(!(mesh instanceof T.InstancedMesh)||seen.has(mesh)||!mesh.material.userData.bridgeRepeat)return;
      seen.add(mesh);
      for(let i=0;i<mesh.count;i++){
        const matrix=new T.Matrix4();
        mesh.getMatrixAt(i,matrix);
        const y=matrix.elements[13];
        if(Math.abs(y+.16)<.001||Math.abs(y-.19)<.001||Math.abs(y-.148)<.001)faces.push({matrix,geometry:mesh.geometry});
      }
    });
    const posts=new Set(bridgeRailSections(r,clearRoadSegment).flatMap(s=>[s.a.join(','),s.b.join(',')]));
    if(!posts.size)continue;
    for(const side of [-1,1]){
      // Highway shoulder posts rest on asphalt where OSM explicitly excludes a sidewalk.
      const shoulder=!r.walk&&'tags' in r&&(r.tags as {sidewalk?:string}|undefined)?.sidewalk==='no';
      const offset=r.walk ? 0 : side*(r.w/2+.64);
      const face=faces.find(({matrix:{elements:m}})=>
        Math.abs(m[13]-(r.walk?-.16:shoulder?.148:.19))<.001 &&
        Math.hypot(m[12]-x-offset*dz/length,m[14]-z+offset*dx/length)<.002);
      if(!face)throw Error('Missing deck at '+[x,z]);
      const {matrix,geometry}=face;
      if(shoulder){
        expect(matrix.elements[5]).toBeCloseTo(.016,5);
        shoulders++;
      }
      shared.add(geometry);
      const {position,normal}=geometry.attributes;
      const edge:T.Vector3[]=[];
      // Apply the same per-vertex lift as CityRelief to the actual box
      // instances, then interpolate along the edge as the GPU does.
      for(let i=0;i<position.count;i++){
        if(normal.getY(i)<.99||position.getX(i)*side<.4999)continue;
        const q=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix);
        q.y+=cityAltitude(q.x,q.z);
        edge.push(q);
      }
      edge.sort((a,b)=>(a.x-b.x)*dx+(a.z-b.z)*dz);
      const first=edge[0],last=edge[edge.length-1];
      const at=(x:number,z:number,a:T.Vector3,b:T.Vector3)=>{
        const t=((x-a.x)*dx+(z-a.z)*dz)/((b.x-a.x)*dx+(b.z-a.z)*dz);
        return a.y+(b.y-a.y)*t;
      };
      for(const post of posts){
        const [px,pz]=post.split(',').map(Number);
        if(((px-x)*dz-(pz-z)*dx)*side<=0)continue;
        const base=cityAltitude(px,pz)+(r.walk?.14:shoulder?.156:.24);
        const j=edge.findIndex(q=>(q.x-px)*dx+(q.z-pz)*dz>=0);
        const i=j<0?edge.length-1:Math.max(1,j);
        original=Math.max(original,Math.abs(base-at(px,pz,first,last)));
        worst=Math.max(worst,Math.abs(base-at(px,pz,edge[i-1],edge[i])));
        checked++;
      }
    }
  }
  console.log('Lana bridge edge lift',{crossings:crossings.length,checked,original,worst});
  expect(shoulders).toBeGreaterThan(0);
  expect(checked).toBeGreaterThan(2200);
  expect(original).toBeGreaterThan(.08);
  expect(worst).toBeLessThan(.009);
  expect(shared.size).toBe(1);
  const dispose=vi.fn();
  for(const geometry of shared)geometry.addEventListener('dispose',dispose);
  layer.dispose();layer.dispose();
  expect(dispose).toHaveBeenCalledOnce();
},30000);

test('20 exact maps, including distinct pedestrian and cycleway finishes on the same crossing',()=>{
  expect(bridges).toHaveLength(20);
  const byWay=new Map(bridges.map(r=>[lanaBridgeDeck(r)?.way,r]));
  expect(byWay.size).toBe(20);
  expect(bridges.filter(r=>lanaBridgeDeck(r)?.lit)).toHaveLength(15);
  for(const [way,finish] of [[459034652,'wood'],[176211265,'paving_stones'],[733085213,'asphalt'],[733085215,'paving_stones'],[1225086425,'paving_stones'],[1225086410,'concrete']] as const){
    const r=byWay.get(way);
    if(!r)throw Error(String(way));
    const profile=lanaBridgeDeck(r);
    expect(profile?.surface).toBe(finish);
    expect(lanaBridgeDeck({...r,a:r.b,b:r.a})).toBe(profile);
    expect(lanaBridgeDeck({...r,a:[r.a[0]+.04,r.a[1]]})).toBeUndefined();
    expect(lanaBridgeDeck({...r,walk:false})).toBeUndefined();
    expect(lanaBridgeDeck({...r,tunnel:true})).toBeUndefined();
  }
  expect(lanaBridgeDeck({bridge:true,walk:true,a:[615.54,113.98],b:[596.53,125.52]})).toBeUndefined();
});

test('all retained decks use authored lengths and heights, metric PBR and shared landscape texture ownership',()=>{
  const textures=new EnvironmentMaterials(false);
  const layer=new InfrastructureLayer(false).useLandscapeMaterials(textures);
  const matrix=new T.Matrix4(),size=new T.Vector3(),p=new T.Vector3();
  const seen=new Set<T.MeshStandardMaterial>();
  let metres=0,seconds=0;
  for(const r of bridges){
    const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
    const length=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
    layer.update({x,z},seconds++);
    const profiles:string[]=[];
    layer.group.traverseVisible(mesh=>{
      if(!(mesh instanceof T.InstancedMesh)||!mesh.material.userData.bridgeRepeat)return;
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        p.setFromMatrixPosition(matrix);
        if(Math.hypot(p.x-x,p.z-z)>.002||Math.abs(p.y-.155)>.001)continue;
        size.setFromMatrixScale(matrix);
        expect(size.x).toBeCloseTo(r.w,3);
        expect(size.z).toBeCloseTo(length,3);
        expect(size.y/2+p.y).toBeCloseTo(.17,4);
        seen.add(mesh.material);
        profiles.push(mesh.material.name);
      }
    });
    const surface=lanaBridgeDeck(r)?.surface;
    const asset=surface==='concrete'?'rough_concrete':surface==='wood'?'weathered_brown_planks':surface==='asphalt'?'asphalt_02':'concrete_pavement';
    expect(profiles).toEqual(['Tirana PBR:'+asset]);
    metres+=length;
  }
  expect(seen.size).toBe(4);
  const dispose=vi.fn();
  for(const material of seen){
    const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.uniforms.bridgeRepeat.value).toEqual(material.userData.bridgeRepeat);
    for(const channel of ['Map','NormalMap','RoughnessMap'])expect(shader.vertexShader).toContain('v'+channel+'Uv=bridgeUV');
    material.addEventListener('dispose',dispose);
  }
  console.log('Lana pedestrian deck metres',metres.toFixed(1));
  layer.dispose();
  expect(dispose).not.toHaveBeenCalled();
  textures.dispose();
  expect(dispose).toHaveBeenCalledTimes(4);
});

test('the timber span has one grounded post per endpoint and marker lights only in accepted bays',()=>{
  const path=bridges.find(r=>lanaBridgeDeck(r)?.way===459034652);
  if(!path)throw Error('Missing timber path');
  const sections=bridgeRailSections(path,clearRoadSegment);
  const layer=new InfrastructureLayer(false);
  layer.update(wood,0);
  const lens=layer.group.getObjectByName(marker) as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
  expect(lens?.count).toBe(sections.filter(r=>r.index%3===1).length);
  expect(lens.castShadow).toBe(false);
  expect(lens.material.emissiveIntensity).toBe(0);
  const expected=new Set(sections.flatMap(r=>[r.a.join(','),r.b.join(',')]));
  const matrix=new T.Matrix4(),size=new T.Vector3(),p=new T.Vector3();
  let posts=0;
  lens.parent?.traverse(mesh=>{
    if(!(mesh instanceof T.InstancedMesh))return;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      size.setFromMatrixScale(matrix);
      if(Math.abs(size.x-.075)>.001||size.y<1)continue;
      p.setFromMatrixPosition(matrix);
      expect(p.y-size.y/2).toBeCloseTo(.14,4);
      posts++;
    }
  });
  expect(posts).toBe(expected.size);
  layer.update(wood,1,false,1);
  expect(lens.material.emissiveIntensity).toBeGreaterThan(1);
  layer.update({x:-218,z:563},2,true,1);
  expect(lens.visible).toBe(false);
  const retire=vi.fn();lens.material.addEventListener('dispose',retire);
  layer.dispose();layer.dispose();expect(retire).toHaveBeenCalledTimes(1);
  const restricted=new InfrastructureLayer(false,()=>true);
  restricted.update(wood,0);
  expect(restricted.group.getObjectByName(marker)).toBeUndefined();
  restricted.dispose();
});

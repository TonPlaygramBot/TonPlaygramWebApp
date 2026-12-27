import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {NorthernTransitLayer} from './NorthernTransitLayer';
import {StreetLifeLayer} from './StreetLifeLayer';
import {STREET_LIFE} from './registry.mjs';
import {TRANSIT_SITES} from './transitSites';
import {PLATFORMS} from './transitBoards.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {buildStreetModel} from './streetModels.mjs';

function canvas(){
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(
    new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:90}):()=>{}}) as CanvasRenderingContext2D);
}
afterEach(()=>vi.restoreAllMocks());

function inspectGlass(glass:T.InstancedMesh){
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  (glass.material as T.MeshStandardMaterial).onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('(uv-.5)*extent');
  expect(shader.fragmentShader).toContain('if(vShelterPane.w>1.5)');
  return shader;
}

it('isolates all central shelter panes from store lighting when stores reuse the same slots',()=>{
  canvas();
  const stops=STREET_LIFE.stops.filter(s=>s.shelter);
  expect(stops).toHaveLength(29);
  const shop=STREET_LIFE.storefronts.find(s=>buildStreetModel(s,'storefront').parts.some(p=>p.shape==='glass'))!;
  const layer=new StreetLifeLayer({stops,storefronts:[shop],fuel:[],advertising:[]});
  try{
    const glass=layer.group.children.find(m=>m instanceof T.InstancedMesh&&m.geometry.hasAttribute('shelterGlass')) as T.InstancedMesh;
    const tags=glass.geometry.getAttribute('shelterGlass') as T.InstancedBufferAttribute;
    expect(inspectGlass(glass).fragmentShader).toContain('if(vShelterPane.w!=0.)totalEmissiveRadiance=vec3(0.)');
    let tick=0;
    for(const battery of [false,true]){
      for(const stop of stops){
        layer.update(++tick,stop,battery,true);
        expect(glass.count).toBeGreaterThanOrEqual(3);
        expect(Array.from(tags.array.slice(0,3))).toEqual([1,1,1]);
        expect(tags.updateRanges[0].count).toBe(glass.count);
      }
      layer.update(++tick,shop,battery,true);
      expect(glass.count).toBeGreaterThan(0);
      expect(tags.getX(0)).toBe(0);
    }
  }finally{layer.dispose();}
});

it('keeps post collars below the print case and folds rain lips clear of both prints across the city',()=>{
  canvas();
  const layer=new NorthernTransitLayer();
  const batch=(name:string)=>layer.group.getObjectByName(name) as T.InstancedMesh;
  const glass=batch('Shelter glazing');
  const boxes=batch('Frames, seats and posts');
  const rods=batch('Cycle stands and frames');
  const matrix=new T.Matrix4();
  let posts=0,cases=0,shelters=0,tick=0;
  try{
    expect(inspectGlass(glass).vertexShader).not.toContain('attribute float shelterGlass');
    for(const [id,x,z,yaw,kind,,refs,,,,height] of TRANSIT_SITES){
      if(kind==='rack')continue;
      layer.update(++tick,{x,z});
      if(kind==='shelter'){
        shelters++;
        expect(glass.count).toBeGreaterThanOrEqual(4);
        continue;
      }
      posts++;
      const inverse=new T.Matrix4().makeRotationY(yaw).setPosition(x,groundHeight(x,z)+height,z).invert();
      const card=Boolean(PLATFORMS[id]?.[0].length);
      if(card)cases++;
      let bands=0,lips=0;
      for(let i=0;i<boxes.count;i++){
        boxes.getMatrixAt(i,matrix);
        const e=matrix.premultiply(inverse).elements;
        if(Math.abs(e[12])>.001||Math.abs(e[14])>.11)continue;
        if(Math.abs(e[0]-.106)<1e-4){
          bands++;
          expect(e[13]+e[5]/2).toBeLessThan(1.076);
          expect(e[13]-e[5]/2).toBeGreaterThan(.71);
        }
        if(Math.abs(e[0]-1.016)<1e-4&&Math.abs(e[14])>.09){
          lips++;
          expect(Math.abs(e[14])-e[10]/2).toBeGreaterThan(.069);
          expect(Math.abs(e[14])+e[10]/2).toBeLessThan(.13);
          expect(e[13]-e[5]/2).toBeGreaterThan(1.48+.612/2);
        }
      }
      expect(lips).toBe(card?2:0);
      expect(bands).toBe(String(refs).split(' ').filter(Boolean).length);
      expect(rods.count).toBeLessThanOrEqual(rods.instanceMatrix.count);
    }
    expect({posts,cases,shelters}).toEqual({posts:309,cases:272,shelters:58});
  }finally{layer.dispose();}
});

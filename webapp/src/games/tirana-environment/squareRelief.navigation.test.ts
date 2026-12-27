// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {GroundDetailLayer} from './GroundDetailLayer';
import {ParkGroundCover} from './ParkGroundCover';
import {groundCoverGeometry} from './groundCoverGeometry';
import {SQUARE_CONTACT_BASE_Y,SQUARE_CONTACT_STONE_Y,squareSlabAreas} from './squarePavingContact';
import {skenderbejStoneMask} from './squareGreenSurfaces';

vi.mock('./SquarePaving',async original=>({
  ...await original<typeof import('./SquarePaving')>(),squarePavingTexture:()=>new T.Texture()
}));

// Recreate the vertex shader's lifted triangles. A local-Y-only assertion
// passes even when the centre of a face sits 63 cm above the player's feet.
function inspect(g:T.BufferGeometry,level:number,repeat:number){
  const p=g.getAttribute('position'),uv=g.getAttribute('uv'),idx=g.index!;
  const profile=Array.from({length:p.count},(_,id)=>{
    const x=p.getX(id),z=p.getZ(id),y=p.getY(id);
    if(Math.abs(y-level)>.00001||Math.abs(uv.getX(id)-x/repeat)>.00002||Math.abs(uv.getY(id)-z/repeat)>.00002)
      throw Error('Paving changed local level or world texture coordinates');
    return {x,z,h:cityAltitude(x,z)};
  });
  const affected=[[-50,-60],[-69,-110],[39,30],[90,-46],[0,0]];
  const seen=new Set<number[]>();
  let error=0,area=0;
  for(let i=0;i<idx.count;i+=3){
    const a=profile[idx.getX(i)],b=profile[idx.getX(i+1)],c=profile[idx.getX(i+2)];
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,d=bx*cz-bz*cx;
    if(Math.abs(d)<1e-9)continue;
    area+=Math.abs(d)/2;
    const sample=(u:number,v:number)=>{
      const height=a.h+(b.h-a.h)*u+(c.h-a.h)*v;
      error=Math.max(error,Math.abs(height-cityAltitude(a.x+bx*u+cx*v,a.z+bz*u+cz*v)));
    };
    sample(1/3,1/3);sample(.5,.5);sample(.5,0);sample(0,.5);
    for(const point of affected){
      const x=point[0]-a.x,z=point[1]-a.z,u=(x*cz-z*cx)/d,v=(z*bx-x*bz)/d;
      if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001){seen.add(point);sample(u,v);}
    }
  }
  expect(seen.size).toBe(affected.length);
  expect(error).toBeLessThan(.00025);
  expect(area).toBeCloseTo(59351.745,1);
  expect(p.count).toBeLessThan(9000);
  expect(idx.count/3).toBeLessThan(12000);
}

it('keeps the mapped Skënderbej stone and fallback on the same relief as the soles, with no extra draw',()=>{
  const groundCover=vi.spyOn(ParkGroundCover.prototype,'update').mockImplementation(()=>{});
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  const [ring]=squareSlabAreas(WORLD);
  const base=groundCoverGeometry(ring,'plaza',SQUARE_CONTACT_BASE_Y,skenderbejStoneMask(WORLD))!;
  const layer=new GroundDetailLayer({...WORLD,areas:[ring],parks:[]},{squareStoneFinish:true,squarePavingContact:true});
  try{
    const meshes=layer.group.children.filter(o=>o.name==='Tirana:Skenderbej-square-stone') as T.Mesh[];
    expect(meshes).toHaveLength(1);
    inspect(meshes[0].geometry,SQUARE_CONTACT_STONE_Y,6);
    inspect(base,SQUARE_CONTACT_BASE_Y,3);
    const grainRequests=()=>load.mock.calls.filter(([url])=>url.includes('rough_concrete'));
    layer.update({x:0,z:0},true);
    layer.update({x:740,z:300},false);
    expect(grainRequests()).toHaveLength(0);
    layer.update({x:-50,z:-60},false);
    layer.update({x:0,z:0},false);
    expect(grainRequests()).toHaveLength(2);
  }finally{layer.dispose();base.dispose();load.mockRestore();groundCover.mockRestore();}
},30000);

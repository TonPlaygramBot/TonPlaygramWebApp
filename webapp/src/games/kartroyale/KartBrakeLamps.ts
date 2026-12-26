import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {FUTURE_KART_BY_ID} from './futureKartConcepts.mjs';
import type {VehicleFit} from './vehicleAssetConfig.mjs';

export type StopSignal = {halfSpan:number; z:number};

// A dark gasket surrounds two rows of LED reflectors. The matching diffuse
// and emission maps keep the individual cells visible even with ACES enabled.
function lensMap(){
  const w=96,h=32,pixels=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const edge=Math.min(x,w-1-x,y,h-1-y);
    const dx=((x-6+.5)%12)/6-1,dy=((y-6+.5)%10)/5-1;
    const hot=Math.max(0,1-dx*dx-dy*dy);
    const i=(y*w+x)*4;
    const lens=edge>=5&&Math.min(x,w-1-x)+Math.min(y,h-1-y)>=13;
    pixels[i]=lens?112+hot*143:12;
    pixels[i+1]=lens?24+hot*147:14;
    pixels[i+2]=lens?18+hot*86:18;
    pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,w,h);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.userData.ephemeral=true;
  map.needsUpdate=true;
  return map;
}

/** Fit in the same authored coordinate system as the rear protection tube,
 * before the vehicle's uniform scale. Leave factory stop lights in place. */
export function fitBrakeLamps(body:T.Object3D,id:string,fit:VehicleFit,lights:T.MeshStandardMaterial[]):StopSignal {
  if(lights.some(light=>light.name==='brake_light')){
    return {halfSpan:0,z:fit.offset[2]-1.19*fit.scale};
  }
  // The broad endurance belt wraps forward at the sides, the off-road
  // tube sits 10 cm higher, and the concept frame has a low narrow rail.
  const concept=FUTURE_KART_BY_ID.has(id),belt=id==='ooli';
  const x=concept ? .235 : belt ? .375 : .565;
  const y=concept ? .197 : belt ? .25 : id==='oopi' ? .38 : .28;
  const z=belt ? -1.35 : -1.31;

  // Both pods share one draw and the renderer's per-kart brake control.
  const shells=[-1,1].map(sign=>{
    const g=new RoundedBoxGeometry(concept ? .225 : .275,concept ? .081 : .10,.074,1,.016);
    const {normal,uv}=g.attributes;
    for(let i=0;i<normal.count;i++){
      if(normal.getZ(i)>-.55)uv.setXY(i,0,0);
    }
    return g.rotateX(.20).rotateY(-sign*(belt ? .15 : .08)).translate(sign*x,y,z);
  });
  const pair=mergeGeometries(shells);
  shells.forEach(g=>g.dispose());
  pair.userData.kartOwned=true;
  const map=lensMap();
  const material=new T.MeshStandardMaterial({
    name:'brake_light',map,emissiveMap:map,color:0xb09b93,roughness:.27,
    emissive:0xff572f,emissiveIntensity:.3
  });
  const lamps=new T.Mesh(pair,material);
  lamps.name='Rear LED stop lamps';
  body.add(lamps);
  lights.push(material);
  return {halfSpan:x*fit.scale,z:z*fit.scale+fit.offset[2]};
}

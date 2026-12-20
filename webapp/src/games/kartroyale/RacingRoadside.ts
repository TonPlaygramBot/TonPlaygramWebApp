import * as T from 'three';
import type {Track} from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {raceEdgeFixtures} from './raceEdgeFixtures.mjs';

// Cast grate slots and a reflector with an inset amber lens. The texture
// wraps onto a shallow box. Mip filtering keeps it stable in the distance.
function finish(drain:boolean,night:boolean){
  const w=64,h=128,texels=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=Math.min(i,w-1-i),y=Math.min(j,h-1-j);
    let rgb:number[];
    if(drain){
      const slot=x>6&&x<29&&y>5&&(j-6)%10<6;
      const stud=(x-4)**2+(y-4)**2<5;
      rgb=slot?[16,21,24]:stud?[157,157,150]:x<2||y<2?[55,60,62]:
        (j-6)%10===6?[130,134,136]:[93,99,105];
    }else{
      rgb=x<4||y<4?[55,59,58]:x>8&&y>10&&y<45?[255,187,62]:[246,237,207];
    }
    const k=(j*w+i)*4;
    texels[k]=rgb[0];texels[k+1]=rgb[1];texels[k+2]=rgb[2];texels[k+3]=255;
  }
  const map=new T.DataTexture(texels,w,h);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.userData.ephemeral=true;
  map.needsUpdate=true;
  const material=new T.MeshStandardMaterial({map,roughness:drain?.74:.43,metalness:drain?.42:.12});
  if(night&&!drain){
    material.emissive.set('#ffedcd');
    material.emissiveMap=map;
  }
  return material;
}

/** Flush fittings use separate sites on the joined asphalt, inside the kerb. */
export function createRacingRoadside(track:Track,night=false){
  const group=new T.Group();
  group.name='Racing road edge reflectors and drainage';
  const fixtures=raceEdgeFixtures(track),matrix=new T.Object3D();
  for(const drain of [false,true]){
    const batch=fixtures.filter(p=>p.drain===drain);
    if(!batch.length)continue;
    const height=drain?.014:.018;
    const shape=new T.BoxGeometry(drain?.25:.09,height,drain?.55:.22);
    const mesh=new T.InstancedMesh(shape,finish(drain,night),batch.length);
    mesh.name=drain?'Drain grates':'Road studs';
    mesh.receiveShadow=true;
    batch.forEach(({x,z,yaw},i)=>{
      matrix.position.set(x,surfaceHeight(track,x,z)+ROAD_SURFACE_Y+height/2,z);
      matrix.rotation.set(0,yaw,0);
      matrix.updateMatrix();
      mesh.setMatrixAt(i,matrix.matrix);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

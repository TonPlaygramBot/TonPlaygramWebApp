import * as T from 'three';
import type {Track} from './simulation.mjs';
import {narrowMedian,trackSurface} from './tyreBarrierCore.mjs';
import {surfaceHeight} from './racingSurface.mjs';

// Five faces per block. A pair of sloping shoulders catch the sun and
// darker feet seat the paint against the asphalt without extra shadow maps.
function paintedKerb(){
  const profile=[
    [-.275,-.07,.28],[-.275,.019,.72],[-.22,.07,.94],
    [.22,.07,.94],[.275,.019,.72],[.275,-.07,.28]
  ];
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  for(let i=1;i<profile.length;i++){
    const k=positions.length/3;
    for(const [x,y,c] of [profile[i-1],profile[i]]){
      for(const z of [-.5,.5]){
        positions.push(x,y,z);
        colors.push(c,c,c);
      }
    }
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

/** Use the same asphalt union as the tyres: inside kerbs must not keep the
 * crossed spurs left behind by a folded centreline offset at an apex. */
export function createKerbLayer(track:Track) {
  const group=new T.Group();group.name='Joined circuit kerbs';
  const geometry=paintedKerb(),material=new T.MeshStandardMaterial({roughness:.83,vertexColors:true});
  const batches=new Map<string,{x:number;z:number;yaw:number;length:number;scale:number;stripe:number}[]>();
  for(const polygon of trackSurface(track).polygons)for(const ring of polygon){
    // With the centre 8 cm inside the ribbon, a 24 cm kerb keeps its
    // outer edge within 4 cm of the road on narrow traffic islands.
    const scale=narrowMedian(ring) ? .24/.55 : 1;
    let distance=0;
    for(let i=0;i<ring.length-1;i++){
      const a=ring[i],b=ring[i+1],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      if(length<.002)continue;
      const count=Math.ceil(length/1.5),piece=length/count;
      for(let j=0;j<count;j++){
        const t=(j+.5)/count,x=a[0]+dx*t-dz/length*.08,z=a[1]+dz*t+dx/length*.08;
        const key=`${Math.floor(x/64)},${Math.floor(z/64)}`;if(!batches.has(key))batches.set(key,[]);
        batches.get(key)!.push({x,z,yaw:Math.atan2(dx,dz),length:piece,scale,stripe:Math.floor((distance+(j+.5)*piece)/3)%2});
      }
      distance+=length;
    }
  }
  const dummy=new T.Object3D(),colors=[new T.Color(track.accent??'#c33731'),new T.Color('#e7e6d9')];
  for(const batch of batches.values()){
    const mesh=new T.InstancedMesh(geometry,material,batch.length);
    batch.forEach((p,i)=>{dummy.position.set(p.x,.15+surfaceHeight(track,p.x,p.z),p.z);dummy.rotation.y=p.yaw;dummy.scale.set(p.scale,1,p.length+.018);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,colors[p.stripe]);});
    mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
  }
  return group;
}

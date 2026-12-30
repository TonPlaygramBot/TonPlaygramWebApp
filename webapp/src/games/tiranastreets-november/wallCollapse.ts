import type { Object3D } from 'three';

type Point={x:number;y:number;z:number};
export type WallFace={nx:number;nz:number;left:number;right:number;bottom:number;top:number};
export type WallPiece={
  width:number;height:number;depth:number;yaw:number;turn:number;twist:number;wait:number;shade:number;dust:boolean;
};

// Chunk only the struck disk. Adjacent rectangular clusters share a release
// wave; each row is clipped against both the hit segment and the existing
// spherical breach. No scene subdivision or new collision representation.
export function wallCourses(point:Point,face:WallFace,radius:number,floor:number,seed:number,
  emit:(p:Point,v:Point,piece:WallPiece)=>void){
  const {nx,nz,left,right,bottom,top}=face;
  if(!(radius>.1 && radius<=4) || !(top>bottom && right>left))return;
  const yaw=Math.atan2(nx,nz);
  // Local random sequence, independent of frame rate and game randomness.
  let state=seed|0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)|0)>>>0)/4294967296;
  const step=radius/4,usable=radius*.985;
  for(let row=-4;row<=4;row++){
    const low=Math.max((row-.5)*step,bottom-point.y,floor-point.y,-usable);
    const high=Math.min((row+.5)*step,top-point.y,usable);
    if(high-low<.09)continue;
    const half=Math.sqrt(Math.max(0,usable*usable-Math.max(low*low,high*high)));
    const start=Math.max(-half,left),end=Math.min(half,right);
    const y=(high+low)/2;
    for(let i=-4;i<=4;i++){
      const center=(i+(row%2)*.5)*step*1.4;
      const from=Math.max(center-step*.7,start),to=Math.min(center+step*.7,end);
      if(to-from<.13)continue;
      const u=(from+to)/2;
      const edge=Math.min(1,Math.hypot(u,y)/radius);
      const depth=.105+random()*.105;
      const shift=.018-depth*.5;
      const p={x:point.x+nz*u+nx*shift,y:point.y+y,z:point.z-nx*u+nz*shift};
      const kick=.55+(1-edge)*2.4+random()*.5;
      const side=u/radius*1.36+(random()-.5)*.38;
      const v={x:nx*kick+nz*side,y:(1-edge)*1.2+.26*random(),z:nz*kick-nx*side};
      emit(p,v,{
        width:to-from-.009,height:high-low-.01,depth,yaw,
        turn:(random()>.7?3:1)*Math.PI*.5,twist:(random()-.5)*1.45,
        wait:.19*edge+.18*Math.max(0,y/radius)+.035*random(),
        shade:.62+.43*random(),dust:(row+i)%4===0
      });
    }
  }
}

// Reuse the contact solver's exact time to impact. Broad faces settle flush
// regardless of tick rate. Pitch follows the final low-energy rebound.
export function placeMasonry(transform:Object3D,piece:WallPiece,age:number,phase:string|undefined,
  remaining:number,floor:number){
  const t=Math.max(0,age-piece.wait);
  const f=phase==='bounce' ? 1 : t===0?0:t/(t+Math.max(0,remaining));
  const turn=f*f*(3-2*f);
  const lift=phase==='bounce'?Math.min(.24,Math.max(0,transform.position.y-floor-piece.depth*.5)):0;
  const order=transform.rotation.order;
  transform.rotation.set(-piece.turn*turn+lift,piece.yaw+piece.twist*turn,.18*piece.twist*Math.sin(f*Math.PI),'YXZ');
  transform.scale.set(piece.width,piece.height,piece.depth);
  transform.updateMatrix();
  transform.rotation.order=order;
  // Support the lowest rotating corner, not just the centre of the chunk.
  const m=transform.matrix.elements;
  m[13]=Math.max(m[13],floor+.5*(Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9])));
}

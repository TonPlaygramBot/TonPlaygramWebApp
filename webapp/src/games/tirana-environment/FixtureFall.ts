import {Matrix4,Vector3,type InstancedMesh} from 'three';

export type Fall = {at:number;dx:number;dz:number;closing:number;panel?:number;kind:string};
export type Falls = ReadonlyMap<string,Fall>;
type Binding = {mesh:InstancedMesh;slot:number;rest:Matrix4;foot:Vector3;fall:Fall};

// Compose around the foot, never the centre of a lens or sign. A crumpled
// base keeps the casing just above the pavement. No additional mesh or pass.
const axis=new Vector3(),pivot=new Matrix4(),offset=new Matrix4(),result=new Matrix4();
export function fallenMatrix(out:Matrix4,rest:Matrix4,foot:Vector3,fall:Fall,now:number) {
  const t=Math.min(1,Math.max(0,(now-fall.at)*Math.min(3.8,1.65+fall.closing*.065)));
  const bounce=t>.82?Math.sin((t-.82)*Math.PI/.18)*.054:0;
  const angle=1.527*Math.pow(Math.min(1,t/.82),1.32)-bounce;
  axis.set(fall.dz,0,-fall.dx).normalize();
  pivot.makeRotationAxis(axis,angle).setPosition(foot.x,foot.y+.085*t,foot.z);
  offset.makeTranslation(-foot.x,-foot.y,-foot.z);
  out.multiplyMatrices(pivot,offset).multiply(rest);
  return t===1;
}

// The normal quarter-second stream owns slot assignment. Between refreshes
// only active falling instances change, including the matching atlas face.
export class FallingPosts {
  private pending:Binding[]=[];
  private entries?:Falls;
  private count=0;
  refresh(entries?:Falls) {
    const count=entries?.size??0;
    if(this.entries===entries && count===this.count)return false;
    this.entries=entries;this.count=count;
    return true;
  }
  clear(){this.pending.length=0;}
  bind(mesh:InstancedMesh,slot:number,rest:Matrix4,foot:{x:number;z:number},y:number,fall:Fall,now:number){
    const origin=new Vector3(foot.x,y,foot.z);
    if(!fallenMatrix(result,rest,origin,fall,now))this.pending.push({mesh,slot,rest:rest.clone(),foot:origin,fall});
    mesh.setMatrixAt(slot,result);
  }
  tick(now:number){
    for(let i=this.pending.length-1;i>=0;i--){
      const b=this.pending[i];
      if(fallenMatrix(result,b.rest,b.foot,b.fall,now))this.pending.splice(i,1);
      b.mesh.setMatrixAt(b.slot,result);
      b.mesh.instanceMatrix.needsUpdate=true;
    }
  }
}

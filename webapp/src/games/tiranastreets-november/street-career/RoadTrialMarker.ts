import * as T from 'three';
import type {RoadTrials,TrialGate} from './roadTrials.mjs';

function chevron(y:number){
  const shape=new T.Shape();
  shape.moveTo(-1,y+.55);
  shape.lineTo(0,y);
  shape.lineTo(1,y+.55);
  shape.lineTo(1,y+.95);
  shape.lineTo(0,y+.4);
  shape.lineTo(-1,y+.95);
  shape.closePath();
  return shape;
}

// The ring follows the slope of the road and matches the scoring radius.
// Refit it only on gate changes. No canvas, textures or per-frame geometry.
export class RoadTrialMarker {
  readonly group=new T.Group();
  private readonly color=new T.MeshBasicMaterial({toneMapped:false});
  private readonly arrows=new T.Mesh(new T.ShapeGeometry([chevron(0),chevron(.65)]),this.color);
  private readonly ring=new T.Mesh(new T.RingGeometry(.97,1,48).rotateX(-Math.PI/2),this.color);
  private gate?:TrialGate;

  constructor(private height:(x:number,z:number)=>number){
    this.group.name='Road time trial';
    this.group.add(this.ring,this.arrows);
    this.group.visible=false;
    this.arrows.position.y=2.8;
  }
  update(trials:RoadTrials|null|undefined,camera:T.Camera){
    const target=trials?.target, run=trials?.active;
    this.group.visible=false;
    if(!target||!run)return;
    const {x,z,radius}=target;
    const distance=Math.hypot(x-camera.position.x,z-camera.position.z);
    if(distance>150)return;
    if(this.gate!==target){
      this.gate=target;
      const y=this.height(x,z);
      this.group.position.set(x,y,z);
      const vertices=this.ring.geometry.getAttribute('position');
      for(let i=0;i<vertices.count;i++){
        const dx=vertices.getX(i)*radius,dz=vertices.getZ(i)*radius;
        vertices.setY(i,(this.height(x+dx,z+dz)-y+.14)/radius);
      }
      vertices.needsUpdate=true;
      this.ring.geometry.computeBoundingSphere();
      this.ring.scale.setScalar(radius);
    }
    this.color.color.setHex(run.stage===run.course.gates.length?0xffc05c:run.stage?0x66f5e5:0xbdff79);
    this.arrows.quaternion.copy(camera.quaternion);
    this.arrows.scale.setScalar(T.MathUtils.clamp(distance*.029,.65,2.3));
    this.group.visible=true;
  }
  dispose(){
    this.group.removeFromParent();
    this.ring.geometry.dispose();
    this.arrows.geometry.dispose();
    this.color.dispose();
  }
}

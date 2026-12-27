import {Group, MathUtils, type Object3D} from 'three';

// The original car pack exports each axle as a sibling of the paint, glass,
// equipment and interior. Move only the sprung mass. The steering pivots keep
// their authored vehicle-space transforms and the wheels stay on the road.
export function mountPatrolBody(root:Group, radius:number) {
  let axle:Object3D|undefined;
  root.traverse(node=>{if(node.name==='Axle_RL')axle=node;});
  const chassis=axle?.parent;
  if(!chassis||!chassis.children.some(o=>o.name==='Steer_FL'))return;
  const sprung=chassis.children.filter(o=>!/^(Axle|Steer|Wheel)_/.test(o.name));
  if(!sprung.length)return;
  const body=new Group();
  body.name='Patrol body suspension';
  body.position.y=radius;
  root.add(body);
  for(const child of sprung)body.attach(child);
  return new PatrolSuspension(body);
}

class PatrolSuspension {
  private speed=0;
  private compression=0;
  private lean=0;
  constructor(readonly body:Group){}

  advance(speed:number,turnRate:number,braking:boolean,dt:number,reset:boolean) {
    if(reset){
      this.speed=speed;
      this.compression=this.lean=0;
      this.body.rotation.set(0,0,0);
      return;
    }
    if(!(dt>0))return;
    const acceleration=(speed-this.speed)/dt;
    this.speed=speed;
    // Only weight transfer is visual. Wheel contact, ground alignment, turn
    // radius and collision bounds remain controlled by the simulation.
    const deceleration=braking&&speed>1?Math.max(3,-acceleration):-acceleration;
    const pitch=MathUtils.clamp(deceleration*.0023,-.016,.023);
    const roll=MathUtils.clamp(speed*turnRate*.003,-.032,.032);
    this.compression+=(pitch-this.compression)*(1-Math.exp(-dt*10));
    this.lean+=(roll-this.lean)*(1-Math.exp(-dt*7.5));
    this.body.rotation.set(this.compression,0,this.lean);
  }
}

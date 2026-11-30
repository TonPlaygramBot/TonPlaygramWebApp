import {describe,it,expect} from 'vitest';
import {BoxGeometry,Group,Matrix4,Mesh,MeshBasicMaterial,Scene,Vector3} from 'three';
import {SurfaceImpactMarks} from './SurfaceImpactMarks';
import {collisionPanelScuff} from './street-career/collisionPanelScuffs.mjs';
import type {Effect} from './shared/engine.mjs';

const body=(name='body paint')=>new Mesh(new BoxGeometry(1.9,1.34,4.5),new MeshBasicMaterial({name}));
const car={id:'a',x:0,z:0,heading:0};
const dimensions={width:1.9,length:4.5};
const front=()=>collisionPanelScuff(car,dimensions,{x:0,z:1},{x:.2,z:-1},12,0)!;
const event=(cue=front(),id=1):Effect=>({kind:'crash',x:0,y:.65,z:0,id,at:0,toX:0,toZ:0,owner:'local',weapon:'',panelScuffs:[cue]});
const dispose=(marks:SurfaceImpactMarks,mesh:ReturnType<typeof body>)=>{marks.dispose();mesh.geometry.dispose();mesh.material.dispose();};
function scene(name?:string){
  const env=new Scene(),anchor=new Group(),mesh=body(name),marks=new SurfaceImpactMarks(12);
  let feedback=0;
  mesh.position.y=.67;anchor.add(mesh);env.add(anchor,marks.mesh);
  marks.bindEnvironment(env,()=>feedback++);
  return {anchor,mesh,marks,feedback:()=>feedback};
}
const position=(marks:SurfaceImpactMarks)=>{marks.mesh.getMatrixAt(0,matrix);return new Vector3().setFromMatrixPosition(matrix);};
const matrix=new Matrix4();

describe('ordinary collision paint scuffs',()=>{
  it('chooses the struck face and retains contact tangent',()=>{
    expect(front()).toEqual({x:.2,y:.67,z:-2.25,nx:0,ny:0,nz:-1,objectId:'a',size:.346});
    const other=collisionPanelScuff({...car,id:'b',heading:Math.PI/2},dimensions,{x:0,z:-1},car,19,3)!;
    expect(other.nz).toBeCloseTo(1);expect(other.y).toBeCloseTo(3.67);expect(other.z).toBeCloseTo(.95);
  });
  it('rejects small impulses, two-wheel footprints, and invalid metadata',()=>{
    expect(collisionPanelScuff(car,dimensions,{x:0,z:1},car,1,0)).toBeNull();
    expect(collisionPanelScuff(car,{width:.8,length:2.2},{x:0,z:1},car,12,0)).toBeNull();
    expect(collisionPanelScuff(car,dimensions,{x:0,z:Infinity},car,12,0)).toBeNull();
    expect(collisionPanelScuff(car,dimensions,{x:0,z:0},car,12,0)).toBeNull();
  });
  it('projects onto a real Three panel, follows it, stays cosmetic, and expires',()=>{
    const {marks,anchor,mesh,feedback}=scene();
    const geometry=mesh.geometry, original=geometry.attributes.position.array.slice();
    marks.update([event()],0,()=>anchor);
    expect(marks.mesh.count).toBe(1);
    expect(marks.mesh.geometry.getAttribute('markStyle').getX(0)).toBe(4);
    const initial=position(marks);
    expect(initial.z).toBeCloseTo(-2.262,3);
    anchor.position.x=3;mesh.position.z=.3;
    marks.update([event()],1,()=>anchor);
    const moved=position(marks);
    expect(moved.x-initial.x).toBeCloseTo(3);expect(moved.z-initial.z).toBeCloseTo(.3);
    expect(mesh.geometry).toBe(geometry);
    expect(geometry.attributes.position.array).toEqual(original);
    expect(feedback()).toBe(0);
    marks.update([],2,()=>anchor,'a');expect(marks.mesh.count).toBe(0);
    marks.update([],91,()=>anchor);expect(marks.mesh.count).toBe(0);
    dispose(marks,mesh);
  });
  it('does not leave floating marks on misses, glass, wheels or distant vehicles',()=>{
    for(const name of ['windscreen glass','tyre rubber','paint']){
      const {marks,anchor,mesh}=scene(name);
      const cue=front();
      if(name==='paint') cue.x=16;
      marks.update([event(cue)],0,()=>anchor);expect(marks.mesh.count).toBe(0);
      marks.update([event(front(),2)],0,()=>anchor,undefined,{x:40,z:0},true);expect(marks.mesh.count).toBe(0);
      dispose(marks,mesh);
    }
  });
  it('caps battery projection attempts and consolidates repeated contact',()=>{
    const {marks,anchor,mesh}=scene();
    let looks=0;
    marks.update(Array.from({length:8},(_,i)=>event(front(),i+1)),0,()=>{looks++;return anchor;},undefined,undefined,true);
    expect(marks.mesh.count).toBe(1);
    expect(looks).toBeLessThanOrEqual(2);
    dispose(marks,mesh);
  });
});

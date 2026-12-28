import * as T from 'three';
import {createLudoMissileFx} from '../../utils/ludoMissilePresentation';

export type VisualMissile = {x:number;y:number;z:number;age?:number;direction:{x:number;y:number;z:number}};

/** Ludo's same mesh/materials and attached fire/smoke. Seven bounded draw calls. */
export class MissileVisuals {
  private parts:{mesh:T.InstancedMesh;local:T.Matrix4;trail:boolean}[]=[];
  private dummy=new T.Object3D();
  private direction=new T.Vector3();
  private nose=new T.Vector3(1,0,0);
  private matrix=new T.Matrix4();
  private scale=new T.Vector3();

  constructor(private scene:T.Object3D,readonly capacity=8){}

  // Career and air mobility can both exist without a single launch. Create
  // buffers synchronously on first use so the first visible frame still lands.
  private prepare(){
    const fx=createLudoMissileFx();
    fx.root.updateMatrixWorld(true);
    fx.root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const mesh=new T.InstancedMesh(o.geometry,o.material,this.capacity);
      mesh.name='Tirana:Ludo-missile-'+o.name;
      mesh.count=0;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.scene.add(mesh);
      this.parts.push({mesh,local:o.matrixWorld.clone(),trail:fx.trail.includes(o)});
    });
  }

  get mesh(){
    if(!this.parts.length)this.prepare();
    return this.parts[0].mesh;
  }

  update(missiles:readonly VisualMissile[]){
    if(!missiles.length&&!this.parts[0]?.mesh.count)return;
    let count=0;
    const end=Math.min(missiles.length,this.capacity);
    for(let i=0;i<end;i++){
      const m=missiles[i];
      if(![m.x,m.y,m.z,m.direction.x,m.direction.y,m.direction.z].every(Number.isFinite))continue;
      this.direction.set(m.direction.x,m.direction.y,m.direction.z);
      if(this.direction.lengthSq()<1e-8)continue;
      if(!this.parts.length)this.prepare();
      this.dummy.position.set(m.x,m.y,m.z);
      this.dummy.quaternion.setFromUnitVectors(this.nose,this.direction.normalize());
      this.dummy.updateMatrix();
      this.scale.setScalar(1+Math.sin((m.age??0)*47+count)*.12);
      for(const part of this.parts){
        this.matrix.multiplyMatrices(this.dummy.matrix,part.local);
        if(part.trail)this.matrix.scale(this.scale);
        part.mesh.setMatrixAt(count,this.matrix);
      }
      count++;
    }
    for(const {mesh} of this.parts){
      mesh.count=count;
      mesh.visible=count>0;
      if(count)mesh.instanceMatrix.needsUpdate=true;
    }
  }

  dispose(){
    for(const {mesh} of this.parts){
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as T.Material).dispose();
    }
    this.parts.length=0;
  }
}

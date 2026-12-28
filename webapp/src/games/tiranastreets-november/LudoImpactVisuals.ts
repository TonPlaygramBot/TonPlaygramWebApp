import * as T from 'three';
import {createLudoExplosionFx,updateLudoExplosionFx,LUDO_IMPACT_DURATION} from '../../utils/ludoMissilePresentation';
type Point={x:number;y:number;z:number};
/** Same Ludo impact timeline; instances bound a busy aircraft fight to 13 draws. */
export class LudoImpactVisuals {
 private template?:ReturnType<typeof createLudoExplosionFx>;
 private parts:{source:T.Mesh<T.SphereGeometry,T.MeshStandardMaterial>;mesh:T.InstancedMesh;alpha:T.InstancedBufferAttribute}[]=[];
 private impacts:{point:Point;radius:number;age:number;rendered:boolean}[]=[];
 private pose=new T.Object3D();private matrix=new T.Matrix4();
 constructor(private scene:T.Object3D,private capacity=4){}
 private prepare(){
  const {scene,capacity}=this;
  this.template=createLudoExplosionFx();
  for(const source of [this.template.flash,...this.template.fire,...this.template.smoke]){
   const material=source.material.clone();material.opacity=1;material.depthWrite=false;
   material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float impactAlpha;varying float vImpactAlpha;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvImpactAlpha=impactAlpha;');
    shader.fragmentShader='varying float vImpactAlpha;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vImpactAlpha;');
   };
   material.customProgramCacheKey=()=> 'tirana-ludo-impact';
   const alpha=new T.InstancedBufferAttribute(new Float32Array(capacity),1);source.geometry.setAttribute('impactAlpha',alpha);
   const mesh=new T.InstancedMesh(source.geometry,material,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   scene.add(mesh);this.parts.push({source,mesh,alpha});
  }
 }
 spawn(point:Point,radius:number){if(this.impacts.length>=this.capacity)this.impacts.shift();this.impacts.push({point:{...point},radius,age:0,rendered:false});}
 update(dt:number){
  if(!this.impacts.length)return;
  for(const impact of this.impacts)if(impact.rendered)impact.age+=dt;
  this.impacts=this.impacts.filter(i=>i.age<=LUDO_IMPACT_DURATION);
  if(!this.impacts.length){this.reset();return;}
  if(!this.template)this.prepare();
  const template=this.template!;
  this.impacts.forEach((impact,i)=>{
   updateLudoExplosionFx(template,impact.age);template.root.updateMatrixWorld(true);
   this.pose.position.set(impact.point.x,impact.point.y,impact.point.z);this.pose.scale.setScalar(impact.radius*.3/.27);this.pose.updateMatrix();
   for(const part of this.parts){this.matrix.multiplyMatrices(this.pose.matrix,part.source.matrixWorld);part.mesh.setMatrixAt(i,this.matrix);part.alpha.setX(i,part.source.material.opacity);}
   impact.rendered=true;
  });
  for(const part of this.parts){part.mesh.visible=true;part.mesh.count=this.impacts.length;part.mesh.instanceMatrix.needsUpdate=true;part.alpha.needsUpdate=true;}
 }
 reset(){
  this.impacts.length=0;
  for(const {mesh} of this.parts){mesh.count=0;mesh.visible=false;}
 }
 dispose(){
  this.reset();
  for(const {mesh,source} of this.parts){
   mesh.removeFromParent();
   mesh.dispose();
   mesh.geometry.dispose();
   (mesh.material as T.Material).dispose();
   source.material.dispose();
  }
  this.parts.length=0;
  this.template=undefined;
 }
}

import * as T from 'three';
import {shadeFor,type Shade,type ShadeBay} from './upperShadeMounts';

type V=[number,number,number];
const capacities=[30,24],economy=[9,7];

// Coordinates in the native Blender window frame. UV.x distinguishes the
// enamel or timber finish from neutral trim. UV.y marks the moving fabric.
function shadeGeometry(timber:boolean,capacity:number){
  const positions:number[]=[],rgb:number[]=[],uv:number[]=[],cloth:number[]=[];
  const tint=new T.Color();
  function tri(a:V,b:V,c:V,paint:number,dyed=false,fold=false,fabric=false){
    tint.setHex(paint);
    for(const p of [a,b,c]){
      positions.push(...p);
      rgb.push(tint.r,tint.g,tint.b);
      uv.push(Number(dyed),Number(fold));cloth.push(Number(fabric));
    }
  }
  function quad(a:V,b:V,c:V,d:V,paint:number,dyed=false,fold=false,fabric=false){
    tri(a,b,c,paint,dyed,fold,fabric);
    tri(c,d,a,paint,dyed,fold,fabric);
  }
  // A folded cross section running left to right across the opening.
  function strip(x:number,right:number,y:number,z:number,endY:number,endZ:number,
    paint:number,dyed=false,fold=false,fabric=false){
    quad([x,y,z],[right,y,z],[right,endY,endZ],[x,endY,endZ],paint,dyed,fold,fabric);
  }
  // Aluminium headbox and return flanges. The window origin is 65 mm
  // forward of the plaster. Leave the pane and upper slab untouched.
  strip(-.982,.982,.978,-.064,.977,.235,0xe5decd);
  strip(-.982,.982,.977,.235,.861,.235,0xccc4b8);
  strip(-.982,.982,.861,.235,.86,-.064,0x59574f);
  for(const s of [-1,1]){
    const x=s*.982;
    quad([x,.978,-.064],[x,.977,.235],[x,.861,.235],[x,.86,-.064],0x998f7e);
  }
  if(timber){
    // A timber brise-soleil. Each projecting louvre has an angled top,
    // narrow fascia and shaded underside, carried on two steel outriggers.
    for(let i=0;i<7;i++){
      const z=.224+i*.122,y=.915-i*.025;
      const wood=i%3===0?0xf6e6da:0xfffdf4;
      strip(-1,1,y,z,y-.062,z+.108,wood,true);
      strip(-1,1,y-.062,z+.108,y-.092,z+.108,0xd1b9a2,true);
      strip(-1,1,y-.092,z+.108,y-.029,z,0xb8997f,true);
      for(const x of [-1,1]){
        quad([x,y,z],[x,y-.062,z+.108],[x,y-.092,z+.108],[x,y-.029,z],wood,true);
      }
    }
    for(const x of [-.847,.847]){
      quad([x,.865,.014],[x,.636,1.087],[x,.565,1.087],[x,.769,.014],0x424744);
      strip(x-.026,x+.026,.769,.014,.565,1.087,0x292f31);
      quad([x,.241,.012],[x,.293,.012],[x,.669,.83],[x,.61,.83],0x494e50);
      strip(x-.025,x+.025,.241,.012,.61,.83,0x2f3637);
      strip(x-.047,x+.047,.41,.042,.175,.042,0x3c3e3e);
    }
  }else{
    // Sewn canvas panels, a folded lower seam and scalloped valance.
    for(let i=0;i<11;i++){
      const x=(i/11-.5)*1.924,r=((i+1)/11-.5)*1.924,m=(x+r)*.5;
      const dye=i%2===0,colour=dye?0xfffcf7:0xf9ebcb;
      strip(x,r,.86,.2,.668,.553,colour,dye,true,true);
      strip(x,r,.668,.553,.407,1.054,colour,dye,true,true);
      strip(x,r,.407,1.054,.366,1.051,0xe2d4b6,dye,true,true);
      strip(x,r,.366,1.051,.282,1.051,colour,dye,true,true);
      const left:V=[x,.282,1.051],right:V=[r,.282,1.051];
      const a:V=[m-.059,.237,1.049],b:V=[m,.214,1.048],c:V=[m+.059,.237,1.049];
      quad(left,a,c,right,colour,dye,true,true);
      tri(a,b,c,colour,dye,true,true);
    }
    for(const x of [-.849,.849]){
      strip(x-.021,x+.021,.841,.195,.361,1.031,0xd3cbbd,false,true);
      quad([x,.841,.195],[x,.361,1.031],[x,.319,1.031],[x,.782,.195],0x6a655e,false,true);
      strip(x-.031,x+.031,.819,.19,.682,.19,0xb9b3a7);
    }
    strip(-.961,.961,.365,1.041,.337,1.041,0x756f66,false,true);
  }
  const geometry=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    .setAttribute('shadeCloth',new T.Uint8BufferAttribute(cloth,1))
    .setAttribute('extension',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
  geometry.computeVertexNormals();
  return geometry;
}

/** Uses the same weakly held candidates and admitted matrices as the existing
 * near window pass. No new building index, timers, textures or light sources. */
export class UpperShades {
  private readonly mounts=new WeakMap<ShadeBay,Shade>();
  private readonly finish=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.74});
  private readonly tint=new T.Color();
  private readonly batches:T.InstancedMesh[];
  constructor(group:T.Group){
    this.finish.customProgramCacheKey=()=> 'Tirana:upper-shades-v2-cloth';
    this.finish.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float extension;\nattribute float shadeCloth;\nvarying vec4 vShadeFabric;')
        .replace('#include <color_vertex>','#include <color_vertex>\nif(uv.x<.5)vColor.xyz=color.xyz;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvShadeFabric=vec4(position,shadeCloth);\nif(uv.y>.5)transformed.yz=mix(vec2(.86,.2),transformed.yz,extension);');
      // Local cloth coordinates follow the original folding fabric. No new
      // texture samples; the weave disappears below a pixel in the distance.
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec4 vShadeFabric;')
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          float clothMask=step(.5,vShadeFabric.w);
          vec2 threads=vec2(vShadeFabric.x,vShadeFabric.y+vShadeFabric.z)*vec2(180.,160.);
          float threadPixel=max(fwidth(threads.x),fwidth(threads.y));
          float threadDetail=1.-smoothstep(.22,.75,threadPixel);
          float warp=sin(threads.x*6.2831853),weft=sin(threads.y*6.2831853);
          diffuseColor.rgb*=1.+clothMask*threadDetail*(.028*warp*weft+.012*weft);
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.91,clothMask);
        `);
    };
    this.batches=capacities.map((limit,i)=>{
      const mesh=new T.InstancedMesh(shadeGeometry(i===1,limit),this.finish,limit);
      mesh.name=i?'Tirana:shade-timber':'Tirana:shade-canvas';
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0,this.tint);
      mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
      mesh.visible=mesh.frustumCulled=false;
      mesh.receiveShadow=true;
      mesh.count=0;
      group.add(mesh);
      return mesh;
    });
  }
  readonly register=(p:ShadeBay)=>{
    const shade=shadeFor(p);
    if(shade)this.mounts.set(p,shade);
  };
  reset(){for(const mesh of this.batches)mesh.count=0;}
  include(p:ShadeBay,matrix:T.Matrix4,eye:{x:number;z:number},battery:boolean){
    const shade=this.mounts.get(p);
    if(!shade)return;
    const mesh=this.batches[shade.kind];
    if(mesh.count>=(battery?economy:capacities)[shade.kind])return;
    const x=eye.x-p.x,z=eye.z-p.z;
    if(x*x+z*z+p.y*p.y>(battery?36**2:66**2)||x*Math.sin(p.yaw)+z*Math.cos(p.yaw)<=0)return;
    mesh.geometry.getAttribute('extension').setX(mesh.count,shade.depth);
    mesh.setColorAt(mesh.count,this.tint.setHex(shade.tint));
    mesh.setMatrixAt(mesh.count++,matrix);
  }
  flush(){
    for(const mesh of this.batches){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      const extension=mesh.geometry.getAttribute('extension') as T.InstancedBufferAttribute;
      for(const a of [mesh.instanceMatrix,mesh.instanceColor,extension])if(a){
        a.clearUpdateRanges();
        a.addUpdateRange(0,mesh.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  }
  dispose(){
    for(const mesh of this.batches){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();}
    this.finish.dispose();
  }
}

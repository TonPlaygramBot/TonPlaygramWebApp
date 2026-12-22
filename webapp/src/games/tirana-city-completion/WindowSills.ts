import * as T from 'three';
import type {RoofEdge,Sill} from './rooflineLayout';

type V=[x:number,y:number,z:number];

// Local X,Y follow the dimensions of the existing glass plane. Local Z is
// a distance from the actual wall in metres, with the glass at +.055.
function windowGeometry(planter:boolean) {
  const vertices:number[]=[],colours:number[]=[],paint:number[]=[],surface:number[]=[];
  const tint=new T.Color();
  function triangle(a:V,b:V,c:V,colour:number,stained=false) {
    tint.setHex(colour);
    // Authored palette classes, not claims about any surveyed exterior.
    const finish=planter?([0xb56043,0xda8060,0xefb080].includes(colour)?4:colour===0x473425?5:
      colour===0x799546||colour===0x476b37?6:stained?7:1):stained?2:colour===0xb68a43?3:1;
    for(const v of [a,b,c]){
      vertices.push(...v);
      colours.push(tint.r,tint.g,tint.b);
      paint.push(Number(stained));
      surface.push(finish);
    }
  }
  function face(a:V,b:V,c:V,d:V,colour:number,stained=false) {
    triangle(a,b,c,colour,stained);
    triangle(c,d,a,colour,stained);
  }
  // Four walls, with different front/back width and depth for the
  // sloping limestone sill, flower box and folded metal rail profiles.
  function band(x:number,y:number,h:number,z:number,d:number,colour:number,stained=false,
    inset=0,back=.002){
    const a:V=[-x,y,z],b:V=[x,y,z],c:V=[x-inset,y-h,z-d],e:V=[-x+inset,y-h,z-d];
    face(e,c,b,a,colour,stained);
    face(a,b,[x,y,back],[-x,y,back],colour,stained);
    for(const s of [-1,1]){
      const u=x*s,v=(x-inset)*s;
      face([u,y,back],[u,y,z],[v,y-h,z-d],[v,y-h,back],colour,stained);
    }
    face(e,[-x+inset,y-h,back],[x-inset,y-h,back],c,colour,stained);
  }

  // Splayed reveals and a stepped lintel. Leave the sash and the
  // separate painted shutter panels clear.
  for(const s of [-1,1]){
    const a=.493*s,b=.515*s,c=.565*s;
    const jamb=(x:number,z:number,u:number,d:number,colour:number)=>
      face([x,-.495,z],[u,-.495,d],[u,.495,d],[x,.495,z],colour);
    jamb(a,.058,b,.11,0xaa9884);
    jamb(b,.11,c,.11,0xe3d7c4);
    jamb(c,.11,c,.001,0xb8a890);
  }
  band(.576,.538,.044,.113,0,0xe8dcca);
  band(.601,.569,.031,.16,.032,0xe9decc);
  band(.606,-.492,.041,.248,0,0xe7dcc7);
  band(.571,-.533,.029,.201,.082,0xac9883);

  if(!planter){
    // A slightly bowed, enamelled iron grille with five repeating lozenges.
    // The front and the slim return are separate for oblique street views.
    const bar=(a:number,b:number,x:number,y:number,z:number,d:number,r:number)=>{
      const k=r/Math.hypot(x-a,y-b),u=(y-b)*k,v=(a-x)*k;
      face([a-u,b-v,z],[x-u,y-v,d],[x+u,y+v,d],[a+u,b+v,z],0xffffff,true);
      face([a+u,b+v,z],[x+u,y+v,d],[x+u,y+v,d-.02],[a+u,b+v,z-.02],0xb8b6b3,true);
    };
    for(let i=0;i<=5;i++){
      const x=i*.21-.525;
      bar(x,-.47,x,-.24,.176,.219,.009);
      bar(x,-.24,x,-.105,.219,.176,.009);
      if(i===5)continue;
      const m=x+.105;
      for(const sign of [-1,1]){
        bar(m,-.451,m+sign*.105,-.24,.192,.221,.007);
        bar(m+sign*.105,-.24,m,-.11,.221,.192,.007);
      }
      // The brass drop hangs from the tip of the lozenge.
      face([m-.024,-.16,.192],[m,-.199,.192],[m+.024,-.16,.192],[m,-.109,.192],0xb68a43);
    }
    for(const y of [-.085,-.45])band(.55,y,.027,.191,.007,0xffffff,true,0,.152);
    for(const s of [-1,1]) {
      const x=s*.537;
      face([x,-.085,.1],[x,-.085,.168],[x,-.477,.168],[x,-.477,.1],0xb6b3b0,true);
    }
  } else {
    // Rolled terracotta rim, tapered pot and the dark earth inside.
    band(.462,-.349,.142,.279,.061,0xb56043,false,.041,.085);
    band(.479,-.328,.036,.295,0,0xda8060,false,0,.074);
    band(.456,-.381,.012,.269,.005,0xefb080,false,.004,.081);
    face([-.46,-.326,.092],[.46,-.326,.092],[.46,-.326,.278],[-.46,-.326,.278],0x473425);
    // Overlapping folded leaves and geranium heads. Share the same
    // geometry across all pots. Only the petals receive the blossom tint.
    for(let i=0;i<5;i++){
      const x=i*.187-.371,y=-.179-(i*7%5)*.018,z=.191+(i*5%3)*.029;
      const root:V=[x,-.331,z];
      for(let j=0;j<7;j++){
        const a=j*2.39+i*.81;
        const dx=Math.sin(a),dz=Math.cos(a);
        const tip:V=[x+dx*.143,-.239-(j%3)*.044,z+dz*.132];
        const centre:V=[x+dx*.069,-.201-(j%3)*.039,z+dz*.081];
        for(const sign of [-1,1]){
          const edge:V=[centre[0]+dz*sign*.043,centre[1]-.052,centre[2]-dx*sign*.037];
          const leaf=sign>0?0x799546:0x476b37;
          triangle(root,edge,centre,leaf);
          triangle(centre,edge,tip,leaf);
        }
      }
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3,dx=Math.sin(a),dy=Math.cos(a);
        const petal:V=[x+dx*.062,y+dy*.054,z+.019];
        const shade=j%2?0xfff6e6:0xe1cac5;
        for(const sign of [-1,1]){
          const side:V=[x+dx*.043+dy*sign*.028,y+dy*.038-dx*sign*.024,z+.047];
          triangle([x,y,z+.059],petal,side,shade,true);
          triangle([x,y-.092,z-.018],side,petal,0xb9a19d,true);
        }
      }
    }
  }
  const g=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    .setAttribute('color',new T.Float32BufferAttribute(colours,3))
    .setAttribute('paint',new T.Uint8BufferAttribute(paint,1))
    .setAttribute('sillSurface',new T.Uint8BufferAttribute(surface,1));
  g.computeVertexNormals();
  return g;
}

const normal=[24,13],economy=[8,4];

export class WindowSills {
  private readonly finish=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.8});
  private readonly batches:T.InstancedMesh[];
  private readonly pose=new T.Object3D();
  private readonly colour=new T.Color();
  private readonly visible:{sill:Sill;ordinary:boolean}[]=[];
  constructor(group:T.Group){
    this.finish.customProgramCacheKey=()=> 'Tirana:window-sill-ordinary-v2';
    this.finish.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float paint; attribute float sillSurface; attribute float sillOrdinary;\nvarying float vSillSurface; varying float vSillOrdinary; varying vec3 vSillLocal;')
        .replace('#include <color_vertex>','#include <color_vertex>\nif(paint<.5)vColor.xyz=color.xyz;')
        .replace('#include <begin_vertex>',`#include <begin_vertex>
         vSillSurface=sillSurface; vSillOrdinary=sillOrdinary;
         vSillLocal=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));`);
      shader.fragmentShader='varying float vSillSurface; varying float vSillOrdinary; varying vec3 vSillLocal;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          if(vSillOrdinary>.5 && (vSillSurface<1.5 || (vSillSurface>3.5&&vSillSurface<5.5))){
            // Original limestone/plaster, terracotta, soil: metric, filtered
            // small mineral granules. Reviewed/unknown surfaces stay exact.
            float scale=vSillSurface<1.5?98.:vSillSurface<4.5?120.:72.;
            vec3 cell=floor(vSillLocal*scale);
            float fleck=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453)-.5;
            float footprint=scale*max(length(dFdx(vSillLocal)),length(dFdy(vSillLocal)));
            diffuseColor.rgb*=1.+fleck*.17*(1.-smoothstep(.4,1.4,footprint));
          }
        `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          if(vSillOrdinary>.5){
            if(vSillSurface<1.5)roughnessFactor=.87;
            else if(vSillSurface<2.5)roughnessFactor=.48;
            else if(vSillSurface<3.5)roughnessFactor=.42;
            else if(vSillSurface<4.5)roughnessFactor=.81;
            else if(vSillSurface<5.5)roughnessFactor=.96;
            else if(vSillSurface<6.5)roughnessFactor=.67;
          }
        `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          if(vSillOrdinary>.5 && vSillSurface>1.5&&vSillSurface<2.5)metalnessFactor=.11;
          if(vSillOrdinary>.5 && vSillSurface>2.5&&vSillSurface<3.5)metalnessFactor=.65;
        `);
    };
    this.batches=normal.map((cap,i)=>{
      const g=windowGeometry(i===1);
      g.setAttribute('sillOrdinary',new T.InstancedBufferAttribute(new Uint8Array(cap),1).setUsage(T.DynamicDrawUsage));
      const mesh=new T.InstancedMesh(g,this.finish,cap);
      mesh.name=i?'Tirana:sill-geraniums':'Tirana:sill-ironwork';
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0,this.colour);
      mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
      mesh.visible=mesh.frustumCulled=false;
      mesh.receiveShadow=true;
      mesh.count=0;
      group.add(mesh);
      return mesh;
    });
  }
  update(edges:readonly RoofEdge[],eye:{x:number;z:number},battery:boolean){
    const distance=(p:Sill)=>(p.x-eye.x)**2+(p.z-eye.z)**2;
    const limit=battery?24**2:46**2;
    const caps=battery?economy:normal;
    for(const m of this.batches)m.count=0;
    for(const edge of edges){
      if((eye.x-edge.x)*Math.sin(edge.yaw)+(eye.z-edge.z)*Math.cos(edge.yaw)<=0)continue;
      for(const sill of edge.sills)if(distance(sill)<limit)this.visible.push({sill,ordinary:edge.ordinarySurface===true});
    }
    this.visible.sort((a,b)=>distance(a.sill)-distance(b.sill));
    for(const {sill:p,ordinary} of this.visible){
      const m=this.batches[p.design];
      if(m.count>=caps[p.design])continue;
      this.pose.position.set(p.x,p.y,p.z);
      this.pose.scale.set(p.width,p.height,1);
      this.pose.rotation.y=p.yaw;
      this.pose.updateMatrix();
      m.setColorAt(m.count,this.colour.setHex(p.tint));
      m.geometry.getAttribute('sillOrdinary').setX(m.count,Number(ordinary));
      m.setMatrixAt(m.count++,this.pose.matrix);
    }
    this.visible.length=0;
    for(const m of this.batches){
      m.visible=m.count>0;
      if(!m.visible)continue;
      for(const a of [m.instanceMatrix,m.instanceColor,m.geometry.getAttribute('sillOrdinary') as T.InstancedBufferAttribute])if(a){
        a.clearUpdateRanges();
        a.addUpdateRange(0,m.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  }
  dispose(){
    for(const m of this.batches){m.removeFromParent();m.dispose();m.geometry.dispose();}
    this.finish.dispose();
  }
}

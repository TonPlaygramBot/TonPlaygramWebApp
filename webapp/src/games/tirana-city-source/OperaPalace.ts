import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import glyphTable from './operaLettering.json';
import {facadeEdges,type FacadeEdge} from './sourceCore.mjs';
import {Exterior,face,type Face} from './CentralArchitecture';

export const OPERA_WAY='1249637844';
const portico=4.42,floor=1.05,soffit=14.72;
const pierStoneTag=256; // whole texture repeats; only exact pier front faces use this UV band
const glass=[0x637c86,0x486876,0x556e71,0x69818d,0x546f7a];
const pale=[0xe4dbcb,0xeae2d4,0xd8d1c3,0xddd5c7,0xe3daca];
const red=[0xb78d7c,0xb58f7e,0xaf8474,0xbc9582,0xb38a79];
const joints=0x7d7168, metal=0x5f5346, bronze=0xb78846;


// Original stone grain. Periodic noise across a small grayscale tile keeps
// the texture seam-free when projected onto the long horizontal fascia.
function stoneGrain(){
  const n=128,rgba=new Uint8Array(n*n*4);
  let seed=1249637844;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const noise=(period:number)=>{
    const lattice=Float32Array.from({length:period*period},random);
    const value=(i:number,j:number)=>lattice[(i%period)+(j%period)*period];
    return (x:number,y:number)=>{
      const a=x*period/n,b=y*period/n,i=Math.floor(a),j=Math.floor(b);
      const u=a-i,v=b-j;
      return (value(i,j)*(1-u)+value(i+1,j)*u)*(1-v)+(value(i,j+1)*(1-u)+value(i+1,j+1)*u)*v;
    };
  };
  const wash=noise(6),speckle=noise(29);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const offset=(j*n+i)*4;
    const g=202+20*wash(i,j)+15*speckle(i,j)+17*random();
    rgba[offset]=rgba[offset+1]=rgba[offset+2]=g;
    rgba[offset+3]=255;
  }
  const map=new T.DataTexture(rgba,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}
const title='TEATRI KOMBËTAR I OPERAS DHE BALETIT';

/** The west wall is one long straight edge on the shared in-game footprint.
 * Choose by orientation and length, independent of ring winding or start. */
export function operaFront(p:number[][]){
  return facadeEdges(p).find(e=>e.length>90&&e.length<101&&e.nx<-.94&&e.nz>.1);
}

// Local coordinates run north to south along the retained edge and out
// towards the square. The stone fascia and outer piers stay on that edge.
function frontFace(e:FacadeEdge):Face{
  const f=face(e);
  return (u,y,z)=>f(u-e.length/2,y,z);
}

// Indexed local contours are baked from the institution font by
// scripts/tirana/compileOperaLettering.mjs. Only the fascia has depth.
function lettering(e:FacadeEdge,name:keyof typeof glyphTable.labels,u:number,y:number,z:number,w:number,h:number,raised=false){
  const label=glyphTable.labels[name],f=frontFace(e);
  const sx=raised ? w/label.width : Math.min(w/label.width,h/label.height);
  const sy=Math.min(h/label.height,sx);
  const count=label.parts.reduce((sum,[index])=>sum+glyphTable.glyphs[index].indices.length,0);
  const positions=new Float32Array(count*3);
  let next=0;
  for(const [index,offset] of label.parts){
    const {vertices,indices}=glyphTable.glyphs[index];
    for(const vertex of indices){
      const i=vertex*3;
      const x=u+(offset+vertices[i]-label.x)*sx;
      const v=y+(vertices[i+1]-label.y)*sy;
      const d=raised ? z+(vertices[i+2]-.5)*.135 : z;
      positions.set(f(x,v,d),next);
      next+=3;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(positions,3));
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
  g.computeVertexNormals();
  return g;
}

function porticoStone(o:Exterior,detail:Exterior,e:FacadeEdge,height:number){
  const f=frontFace(e),width=e.length;
  const ledge=(c:number,u:number,y:number,w:number,h:number,out:number,back:number)=>
    o.ledge(f,c,u,y,w,h,out,back);
  const pane=(c:number,u:number,y:number,w:number,h:number,out:number)=>
    detail.pane(f,c,u,y,w,h,out);
  const mid=width/2;
  // Broad nosed steps end before the existing pedestrian crossing.
  const rise=(floor-.076)/7;
  for(let i=0;i<7;i++){
    const y=floor-i*rise,out=.97+i*.402;
    ledge(i%2===0?0xc4bbb0:0xc7bcae,mid,y-rise/2,width,rise,out,i===0?-portico:out-.405);
    pane(0x887e74,mid,y-.038,width,.033,out+.008);
    pane(0xd9d3c6,mid,y-.011,width,.022,out+.009);
  }
  for(let i=0;i<38;i++){
    const u=(i+.5)*width/38;
    detail.quad(joints,f(u-.009,floor+.005,.96),f(u+.009,floor+.005,.96),
      f(u+.009,floor+.005,-portico),f(u-.009,floor+.005,-portico));
  }

  const h=height-soffit;
  ledge(0xb8ab9d,mid,height-h/2,width,h,.125,-portico);
  // Buttresses close the ends, leaving a shaded colonnade in between.
  for(const side of [1.03,width-1.03])ledge(0xd5cbbd,side,(floor+soffit)/2,2.06,soffit-floor,0,-portico);
  const pitch=(width-4.12)/17;
  for(let i=1;i<17;i++){
    const u=2.06+i*pitch;
    // One square pier with shallow corner chamfers. Side faces are visible
    // from both ends of the arcade, unlike thin street-window strips.
    const points=[[.334,-.83],[.334,-.084],[.296,-.046],[-.296,-.046],[-.334,-.084],[-.334,-.83]];
    for(let k=0;k<points.length;k++){
      const [a,b]=points[k],[c,d]=points[(k+1)%points.length];
      o.quad(k===2?pale[i%5]:k%2===1?0xe6dac9:0xc7bcae,
        f(u+a,floor,b),f(u+a,soffit,b),f(u+c,soffit,d),f(u+c,floor,d));
    }
    ledge(0xb5a592,u,floor+.115,.767,.23,.016,-.905);
    ledge(0xd4cab9,u,soffit-.099,.738,.198,.012,-.88);
    for(let j=1;j<8;j++){
      const y=floor+(soffit-floor)*j/8;
      pane(0xaf9f90,u,y,.59,.018,-.036);
    }
  }
  // Split lime facing, continuous shadow line and roof coping.
  for(let i=0;i<44;i++)for(let j=0;j<2;j++){
    o.pane(f,pale[(7*i+3*j)%5],(i+.5)*width/44,soffit+(j+.5)*h/2,width/44-.018,h/2-.014,.137);
  }
  ledge(0x968878,mid,height-.09,width+.12,.13,.25,-portico);
  ledge(0xe1d7c5,mid,height+.034,width+.20,.11,.32,-portico);
  ledge(0xcbbeaf,mid,soffit+.075,width,.15,.16,-.16);
  for(let i=0;i<86;i++){
    const u=(i+.5)*width/86;
    detail.ledge(f,0xc9b9a6,u,soffit-.067,.073,.13,-.195,-portico);
  }
}

function foyer(o:Exterior,detail:Exterior,e:FacadeEdge){
  const f=frontFace(e),width=e.length,back=-portico;
  const panel=(c:number,u:number,y:number,w:number,h:number,d:number)=>o.pane(f,c,u,y,w,h,back+d);
  const main=width*.192,secondary=width*.716;
  const pitch=(width-4.12)/17;
  // Rose stone gallery, mullioned clerestory and dark recessed shop windows.
  panel(0x7d6154,width/2,7.64,width,14,.026);
  for(let i=0;i<17;i++){
    const u=2.06+(i+.5)*pitch;
    panel(glass[i%5],u,12.4,pitch-.14,3.44,.115);
    for(const side of [-1,0,1]){
      panel(metal,u+side*pitch*.28,12.4,.068,3.44,.135);
    }
    // Pale internal shades at a few high lights break the reflection.
    for(const j of [-1,1]){
      if((i+j+17)%3!==1){
        const drop=(i*3+5*j+17)%8*.18+.26;
        detail.pane(f,0x998e7b,u+j*pitch*.14,13.96-drop/2,pitch*.28-.075,drop,back+.126);
      }
    }
    panel(metal,u,13.34,pitch-.14,.08,.136);
    panel(0xa98d7c,u+pitch/2,12.46,.54,4.34,.18);
    panel(glass[(i+2)%5],u,2.65,pitch-.145,3.22,.12);
    for(let j=-2;j<=2;j++)panel(metal,u+j*pitch/5,2.65,.057,3.22,.172);
    panel(metal,u,3.65,pitch,.08,.171);
    panel(0xa99887,u+pitch/2,2.7,.32,3.29,.19);
    for(let j=0;j<3;j++)for(let k=0;k<4;k++){
      const x=u+(j-1)*pitch/3;
      panel(red[(i*11+j*2+k*3)%5],x,4.29+(k+.5)*1.585,pitch/3-.024,1.555,.144);
    }
  }
  for(const y of [4.27,10.64,14.07]){
    o.ledge(f,0x987e6d,width/2,y,width-.12,.115,back+.27,back);
  }
  // Two mapped step approaches. The main entrance is deliberately off-centre.
  function doors(u:number,w:number,h:number,n:number){
    const y=floor+h/2;
    panel(0x362e2b,u,y,w,h,.292);
    for(const s of [-1,1])o.ledge(f,0xb99e87,u+s*(w/2+.31),y,.62,h,back+.76,back+.04);
    o.ledge(f,0xb49480,u,floor+h+.41,w+1.24,.82,back+.76,back+.05);
    for(let i=0;i<n;i++){
      const x=u+(i-(n-1)/2)*w/n;
      panel(glass[(i+3)%5],x,y,w/n-.11,h-.24,.33);
      detail.pane(f,0x88704e,x,floor+.19,w/n-.11,.195,back+.367);
      detail.pane(f,0x314247,x,floor+2.95,w/n-.11,.74,back+.355);
      detail.pane(f,0xe5c793,x,floor+3.01,w/n*.63,.036,back+.36);
      o.ledge(f,0x96713d,x+w/(2*n)-.045,y,.074,h,back+.436,back+.285);
      detail.ledge(f,0xd7b169,x+(i%2===0?1:-1)*w/n*.344,floor+1.15,.046,.7,back+.52,back+.33);
    }
    for(const v of [2.52,3.38,h-.74]){
      o.ledge(f,0xb79561,u,floor+v,w,.098,back+.45,back+.31);
    }
  }
  doors(main,11.63,6.54,8);
  doors(secondary,5.34,6.42,4);
  o.ledge(f,0x453a31,main,8.02,11.85,.61,back+.801,back+.718);
  // Display cases below the lintel, each with an original geometric playbill.
  for(const [i,x] of [main-8.34,main+8.34,secondary+4.6].entries()){
    o.ledge(f,metal,x,3.08,1.9,3.62,back+.355,back);
    panel(i%2===0?0x672543:0x232635,x,3.08,1.75,3.47,.38);
    for(let k=0;k<23;k++){
      const a=k*.245,dx=Math.cos(a)*.62,dy=Math.sin(a)*.93;
      detail.triangle(0xe3c699,f(x+.03,3.17,back+.394),f(x+dx,3.45+dy,back+.394),
        f(x+dx-.10,3.51+dy,back+.394));
    }
    for(let k=0;k<4;k++)detail.pane(f,0xe8cdab,x,1.73+k*.144,k===3?1.34:.76,.046,back+.394);
  }
  // Pavement cafe awnings occupy the central bays only.
  for(let i=7;i<11;i++){
    const u=2.06+(i+.5)*pitch;
    const color=i<9?0x48645e:0xbc9c6a;
    const l=u-pitch*.46,r=u+pitch*.46;
    o.quad(color,f(l,3.92,back+1.38),f(r,3.92,back+1.38),f(r,4.43,back+.21),f(l,4.43,back+.21));
    panel(color,u,3.79,pitch*.92,.26,1.38);
    const stripe=pitch*.92/13;
    for(let j=0;j<13;j+=2){
      const x=l+j*stripe;
      const tint=i<9?0x57756a:0xcda976;
      detail.quad(tint,f(x,3.933,back+1.38),f(x+stripe,3.933,back+1.38),
        f(x+stripe,4.443,back+.21),f(x,4.443,back+.21));
    }
  }
}

/** Build the retained U-shaped wings behind the colonnade. No movement of
 * the building's footprint in WORLD or changes to its gameplay colliders. */
function palaceShell(footprint:number[][],e:FacadeEdge,height:number,o:Exterior){
  const p=footprint.map(q=>q===e.a||q===e.b?[q[0]-portico*e.nx,q[1]-portico*e.nz]:q);
  const shape=new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)));
  const shell=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-Math.PI/2);
  for(const edge of facadeEdges(p)){
    if(edge.nx<-.94&&edge.length>90)continue;
    const f=face(edge),w=edge.length;
    if(w<2.3)continue;
    o.ledge(f,0xd2c6b4,0,height-.39,w,.78,.23);
    o.pane(f,0x877568,0,.49,w,.98,.075);
    const n=Math.max(1,Math.round(w/4.1)),pitch=w/n;
    for(const y of [2.86,7.3,11.74,15.72]){
      for(let i=0;i<n;i++){
        const u=(i+.5)*pitch-w/2,ww=Math.min(pitch*.58,2.38);
        o.pane(f,0xd2bfa7,u,y,ww+.26,2.3,.086);
        o.pane(f,glass[(i+n)%5],u,y,ww,2.08,.099);
        o.pane(f,metal,u,y,.065,2.08,.132);
      }
    }
  }
  return shell;
}

/** Geometry batches use baked material variation. No per-bay objects, model
 * request, texture download or frame-time geometry creation. */
export function operaPalace(footprint:number[][],height:number,porticoFinish=false,careerDetail=false){
  const front=operaFront(footprint);
  if(!front||height<16)return;
  const e=front;
  const shell=new Exterior(),details=new Exterior();
  const wings=palaceShell(footprint,e,height,shell);
  porticoStone(shell,details,e,height);
  foyer(shell,details,e);
  const batches={stone:[] as T.BufferGeometry[],windows:[] as T.BufferGeometry[],letters:[] as T.BufferGeometry[],fine:[] as T.BufferGeometry[]};
  function add(batch:keyof typeof batches,color:number,g:T.BufferGeometry){
    const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv');
    const rgb=new Uint8Array(p.count*3),base=new T.Color(color);
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      // World-space projection gives the corner returns the same stone
      // scale as the front panels. Glass retains a separate PBR batch.
      if(batch==='stone'){
        const x=p.getX(i),z=p.getZ(i);
        const facing=pale.includes(color)&&n.getX(i)*e.nx+n.getZ(i)*e.nz>.999;
        const depth=(x-e.x)*e.nx+(z-e.z)*e.nz;
        // Narrow opt-in: the sixteen long pier-front quads and the existing
        // fascia panel faces, never the stairs, buttresses, returns or doors.
        const pier=porticoFinish&&facing&&Math.abs(depth+.046)<.001&&y>=floor-.001&&y<=soffit+.001;
        const fascia=porticoFinish&&facing&&Math.abs(depth-.137)<.001&&y>soffit&&y<height;
        uv.setXY(i,(Math.abs(n.getX(i))>.72?z:x)/3+(pier?pierStoneTag:0),
          (Math.abs(n.getY(i))>.72?z:y)/3);
        if(fascia){
          const shade=1+.024*Math.sin(x*2.7+z*.3+y);
          // Archival views show a continuous pale stone band. Soften the
          // alternating accent colours without hiding the real panel gaps.
          rgb[3*i]=T.MathUtils.lerp(base.r,.748,.68)*255*shade;
          rgb[3*i+1]=T.MathUtils.lerp(base.g,.727,.68)*255*shade;
          rgb[3*i+2]=T.MathUtils.lerp(base.b,.677,.68)*255*shade;
          continue;
        }
      }
      let shade=batch==='windows' ? .59+.72*((y+.25)%4.45)/4.45 :
        1+.024*Math.sin(p.getX(i)*2.7+p.getZ(i)*.3+y)+.033*n.getY(i);
      if(careerDetail && y<soffit+.001){
        // Continuous occlusion across the existing recessed portico. Use only
        // the front gallery and its own stonework, keeping the wings untouched.
        const dx=p.getX(i)-e.x,dz=p.getZ(i)-e.z;
        const depth=-(dx*e.nx+dz*e.nz);
        if(depth>0 && depth<=portico+.01 && Math.abs(dx*e.nz-dz*e.nx)<e.length/2+.01){
          const cover=T.MathUtils.smoothstep(depth,0,portico);
          const overhead=T.MathUtils.smoothstep(y,10.1,soffit);
          shade*=1-cover*(.24+.26*overhead);
        }
      }
      rgb[3*i]=base.r*255*shade;
      rgb[3*i+1]=base.g*255*shade;
      rgb[3*i+2]=base.b*255*shade;
    }
    g.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
    batches[batch].push(g);
  }
  add('stone',0xb19d8c,wings);
  shell.finish((c,g)=>add(glass.includes(c)?'windows':'stone',c,g));
  details.finish((c,g)=>add('fine',c,g));
  add('letters',bronze,lettering(e,'O P E R A',e.length*.192,16.27,.3,8.36,1.24,true));
  add('fine',0xf1d39b,lettering(e,title,e.length*.192,8.02,-portico+.823,11.38,.365));
  add('fine',0xefd5a6,lettering(e,'Opera Café',2.06+7.5*(e.length-4.12)/17,3.79,-portico+1.408,2.5,.205));
  const grain=stoneGrain();
  const meshes=(Object.keys(batches) as (keyof typeof batches)[]).map(key=>{
    const geometry=mergeGeometries(batches[key],false)!;
    for(const g of batches[key])g.dispose();
    const window=key==='windows',name=key==='letters';
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:window ? .27 : name ? .35 : .83,
      metalness:window ? .22 : name ? .59 : .025});
    if(key==='stone'){
      material.map=grain;
      if(careerDetail){material.bumpMap=grain;material.bumpScale=.016;}
      if(porticoFinish){
        material.customProgramCacheKey=()=> 'tirana27-opera-pier-stone-v1';
        material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
            // One subtle flush stone joint between each existing modelled
            // horizontal reveal. Distant fragments revert to the old surface.
            float operaCourse=(vMapUv.y*3.-${floor.toFixed(4)})/${((soffit-floor)/8).toFixed(5)};
            float operaWidth=max(fwidth(operaCourse),.0001);
            if(vMapUv.x>${(pierStoneTag/2).toFixed(1)}){
              float nearCourse=1.-smoothstep(.018,.17,operaWidth);
              float fineJoint=1.-smoothstep(.003,.012+operaWidth*.55,abs(fract(operaCourse)-.5));
              float courseTone=smoothstep(.49,.52,fract(operaCourse));
              diffuseColor.rgb*=mix(vec3(1.),vec3(.982,1.003,1.019)-vec3(.056*courseTone+.19*fineJoint),nearCourse);
            }`);
        };
      }
    }
    if(window)material.userData.environmentWindow=true;
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Tirana:Opera:'+key;
    mesh.castShadow=key==='stone'||name;
    mesh.receiveShadow=true;
    return mesh;
  });
  return {meshes,grain,centre:{x:e.x,z:e.z},fine:meshes.find(m=>m.name==='Tirana:Opera:fine')!};
}

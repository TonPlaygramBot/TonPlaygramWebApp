import * as T from 'three';

type V = [number, number, number];
export type ParkKit = 'brokenBench' | 'bench' | 'rocker' | 'lookout' | 'swings';

// One indexed, vertex-coloured buffer per kit. Parts are assembled once,
// independently of the number of playgrounds or park seats in view.
export class Parts {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private finishCodes: number[] = [];
  constructor(private ordinaryParkFinish=false){}
  private indices: number[] = [];
  private add(g:T.BufferGeometry, tint:number, verticalWood=false) {
    const p=g.getAttribute('position'), n=g.getAttribute('normal');
    const offset=this.positions.length/3, color=new T.Color(tint);
    for(let i=0;i<p.count;i++){
      this.positions.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normals.push(n.getX(i),n.getY(i),n.getZ(i));
      this.colors.push(color.r,color.g,color.b);
      if(this.ordinaryParkFinish)this.finishCodes.push(parkFinishCode(tint,verticalWood));
    }
    if(g.index)for(let i=0;i<g.index.count;i++)this.indices.push(offset+g.index.getX(i));
    else for(let i=0;i<p.count;i++)this.indices.push(offset+i);
    g.dispose();
  }
  box(center:V, size:V, tint:number, pitch=0, roll=0){
    this.add(new T.BoxGeometry(...size).rotateX(pitch).rotateZ(roll).translate(...center),tint,size[1]>size[0]);
  }
  rod(a:V,b:V,r:number,tint:number,sides=7) {
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,axis.length(),sides);
    const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    this.add(g.applyQuaternion(turn).translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),tint);
  }
  finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    if(this.ordinaryParkFinish)g.setAttribute('parkFinish',new T.Uint8BufferAttribute(this.finishCodes,1));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}

const iron=0x294649, bolt=0xc1bcb0, red=0xd54e37, honey=0xeab947, teal=0x157f85;
const timber=[0xa56840,0xb97a46,0xa3653b,0xc98752,0xb97039];
const floor=.128;

// Existing authored kit palette describes the surface; the code is not
// a claim about the material of any surveyed park. It never affects geometry.
function parkFinishCode(tint:number,verticalWood:boolean){
  if(tint===bolt)return 1; // exposed bolt or pivot
  if([iron,red,honey,teal,0xea8231,0xec7052].includes(tint))return 2; // coated metal/plastic
  if(timber.includes(tint)||tint===0xb27d4a)return verticalWood?6:3;
  if([0x554743,0x447888,0xb75e4a,0xffdd82,0xfce8bd,0x292b2f].includes(tint))return 4;
  if(tint===0xbab8ab||tint===0xb1aea2)return 5;
  return 0;
}

/** Keep one material and one draw per kit, but distinguish the existing
 * weathered hardware, painted frame, hardwood, rubber and stone.
 * Every triangle has one constant authored surface code. */
export function finishParkEquipmentMaterial(material:T.MeshStandardMaterial){
  material.customProgramCacheKey=()=> 'tirana-ordinary-park-material-v1';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float parkFinish;\nvarying float vParkFinish;\nvarying vec3 vParkLocal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvParkFinish = parkFinish;\nvParkLocal = position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vParkFinish;\nvarying vec3 vParkLocal;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 parkFootprint=max(abs(dFdx(vParkLocal)),abs(dFdy(vParkLocal)));
        if((vParkFinish>2.5&&vParkFinish<3.5)||vParkFinish>5.5) {
          // Fine grain follows the intended long dimension of the timber, with
          // a weaker irregular band at wider scale and derivative fade.
          float along=vParkFinish>5.5?vParkLocal.y:vParkLocal.x;
          float across=vParkFinish>5.5?vParkLocal.z+vParkLocal.x:vParkLocal.z+vParkLocal.y;
          float footprint=vParkFinish>5.5?parkFootprint.z+parkFootprint.x:parkFootprint.z+parkFootprint.y;
          float broad=sin(across*112.+sin(along*9.)*1.5+sin(along*21.6)*.65);
          float fine=sin(across*590.+sin(along*13.)*2.4+sin(across*47.)*2.);
          diffuseColor.rgb*=1.+.08*broad*(1.-smoothstep(.002,.025,footprint))
            +.045*fine*(1.-smoothstep(.001,.006,footprint));
        } else if(vParkFinish>3.5&&vParkFinish<5.5) {
          // Small, non-directional crumbs in the existing rubber or stone,
          // disappearing as the projection falls below one cell per pixel.
          float scale=vParkFinish<4.5?145.:85.;
          vec3 cell=floor(vParkLocal*scale);
          float fleck=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453)-.5;
          float footprint=scale*max(parkFootprint.x,max(parkFootprint.y,parkFootprint.z));
          diffuseColor.rgb*=1.+fleck*.17*(1.-smoothstep(.4,1.3,footprint));
        }
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(vParkFinish>0.5&&vParkFinish<1.5) roughnessFactor=.48;
        else if(vParkFinish>1.5&&vParkFinish<2.5) roughnessFactor=.46;
        else if(vParkFinish>2.5&&vParkFinish<3.5) roughnessFactor=.60;
        else if(vParkFinish>3.5&&vParkFinish<4.5) roughnessFactor=.96;
        else if(vParkFinish>4.5&&vParkFinish<5.5) roughnessFactor=.91;
        else if(vParkFinish>5.5) roughnessFactor=.60;`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if(vParkFinish>0.5&&vParkFinish<1.5) metalnessFactor=.65;
        else if(vParkFinish>1.5&&vParkFinish<2.5) metalnessFactor=.06;`);
  };
  return material;
}


function seat(p:Parts,broken:boolean){
  // A jointed stone pad, bowed iron armrests and separated hardwood slats.
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){
    p.box([-.75+.5*i,.063,j*.46-.23],[.494,.116,.454],(i+j)%2?0xbab8ab:0xb1aea2);
  }
  if(broken){
    // Retain the stone plinth and bolts. Stagger fracture ends so that
    // adjacent hardwood slats come apart rather than scaling a whole seat.
    for(let i=0;i<9;i++){
      const split=.19*Math.sin(i*13.6), z=.48-i*.119;
      for(const side of [-1,1]){
        const span=.85-split*side;
        p.box([split+side*(.043+span*.5),.175+.014*(i%3),z+side*.024],
          [span,.046,.094],timber[i%5],.13*Math.cos(i),side*.046);
      }
    }
    for(const x of [-.717,.717]){
      p.box([x,.144,.193],[.151,.052,.108],iron);
      p.rod([x,.167,.193],[x*.87,.235,-.54],.04,iron);
      p.rod([x*.87,.235,-.54],[x*.65,.202,-.63],.032,iron);
    }
    return;
  }
  for(let i=0;i<5;i++){
    p.box([0,.521+.006*(i-2)**2,.22-i*.11],[1.78,.047,.098],timber[i]);
    if(i<4)p.box([0,.636+i*.106,-.252-i*.019],[1.78,.092,.044],timber[i],-.177);
  }
  for(const x of [-.717,.717]){
    for(const sign of [-1,1]){
      p.box([x,.144,.193*sign],[.151,.052,.108],iron);
      p.rod([x,.145,.193*sign],[x,.477,.121*sign],.04,iron);
    }
    p.box([x,.481,0],[.078,.06,.544],iron);
    p.rod([x,.48,-.265],[x,.992,-.353],.035,iron);
    p.rod([x,.51,.212],[x,.69,.197],.023,iron);
    p.rod([x,.69,.197],[x,.742,.123],.023,iron);
    p.rod([x,.742,.123],[x,.742,-.302],.023,iron);
    for(let i=0;i<4;i++)p.rod([x,.636+i*.106,-.238-i*.019],[x,.636+i*.106,-.222-i*.019],.013,bolt);
  }
}

function rubber(p:Parts, radius:number, color:number){
  p.rod([0,.014,0],[0,floor-.01,0],radius,0x554743,32);
  p.rod([0,floor-.011,0],[0,floor,0],radius-.055,color,32);
  // Coloured stepping dots set into the safety surface.
  for(let i=0;i<9;i++){
    const a=(i-4)*.31, x=(radius-.27)*Math.sin(a),z=(radius-.27)*Math.cos(a);
    p.rod([x,floor-.001,z],[x,floor+.005,z],i%2?.088:.116,i%2?0xffdd82:0xfce8bd,10);
  }
}

function seesaw(p:Parts, x:number){
  for(const dx of [-.16,.16])p.box([x+dx,.344,0],[.07,.44,.24],teal);
  p.rod([x-.23,.532,0],[x+.23,.532,0],.068,bolt);
  p.box([x,.575,0],[.22,.106,2.46],honey,.127);
  for(const sign of [-1,1]){
    const y=.656-sign*.13;
    p.box([x,y,sign*1.02],[.36,.065,.389],red,.127);
    p.rod([x,y-.06,sign*.735],[x,y+.235,sign*.735],.03,iron);
    p.rod([x-.19,y+.235,sign*.735],[x+.19,y+.235,sign*.735],.033,teal);
    p.rod([x,y-.055,sign*1.08],[x,y-.217,sign*1.08],.084,0x292b2f);
  }
}

function tower(p:Parts) {
  // The slide follows a rounded crest, ramp and flat runout. Short rail
  // segments share the same stations as the bed, including both joints.
  const x=.626, z=-.51;
  for(const dx of [-.495,.495]){
    for(const dz of [-.5,.5]){
      p.rod([x+dx,floor,z+dz],[x+dx,2.178,z+dz],.062,teal,9);
      p.rod([x+dx,floor,z+dz],[x+dx,.313,z+dz],.081,iron,9);
    }
    for(let j=0;j<5;j++){
      p.box([x+dx,1.592,z+(j-2)*.165],[.056,.664,.148],timber[j]);
    }
    p.rod([x+dx,1.942,z-.47],[x+dx,1.942,z+.47],.042,honey);
    const sign=Math.sign(dx);
    p.box([x+dx*.72,2.335,z],[.82,.075,1.42],red,0,-sign*.441);
    for(let i=0;i<7;i++){
      p.rod([x,2.541,z+(i-3)*.209],[x+sign*.728,2.192,z+(i-3)*.209],.022,0xec7052);
    }
    p.rod([x+sign*.362,floor,-2],[x+sign*.362,1.27,-1.01],.047,teal);
  }
  for(let i=0;i<6;i++){
    p.box([x,.267+i*.185,-1.903+i*.16],[.71,.055,.197],timber[i%5]);
  }
  p.box([x,1.228,z],[1.098,.098,1.09],0xb27d4a);
  const stations=[[1.26,-.02],[1.244,.205],[1.185,.388],[.401,1.476],[.336,1.624],[.304,1.862],[.3,2.019]];
  for(let i=1;i<stations.length;i++){
    const [a,b]=stations[i-1],[c,d]=stations[i], angle=Math.atan2(a-c,d-b);
    p.box([x,(a+c)/2,(b+d)/2],[.62,.059,.012+Math.hypot(a-c,d-b)],honey,angle);
    for(const dx of [-.314,.314]){
      p.box([x+dx,(a+c)/2+.064,(b+d)/2],[.073,.173,.064+Math.hypot(a-c,d-b)],0xea8231,angle);
    }
  }
  p.rod([x,floor,1.812],[x,.295,1.812],.084,iron);
  seesaw(p,-1.225);
}

function swing(p:Parts){
  for(const x of [-1.92,1.92]){
    for(const z of [-1.04,1.04]){
      p.rod([x,floor,z],[x,2.355,0],.079,teal,9);
      p.rod([x,floor,z],[x,.303,z*.92],.102,iron);
    }
    p.rod([x,1.06,-.616],[x,1.06,.616],.047,red);
  }
  p.rod([-2.106,2.375,0],[2.106,2.375,0],.092,honey,10);
  for(const x of [-.786,.786]){
    for(const dx of [-.27,.27]){
      p.rod([x+dx,2.318,0],[x+dx,.586,0],.017,iron);
      p.rod([x+dx,2.318,0],[x+dx,2.391,0],.104,red);
      p.rod([x+dx,.57,0],[x+dx,.98,0],.027,honey);
    }
    p.box([x,.548,0],[.617,.075,.294],red);
    p.box([x,.505,0],[.534,.032,.245],iron);
  }
}

export function parkGeometry(kind:ParkKit) {
  const p=new Parts(true);
  if(kind==='bench'||kind==='brokenBench')seat(p,kind==='brokenBench');
  else {
    rubber(p,kind==='rocker'?1.70:2.91,kind==='swings'?0x447888:0xb75e4a);
    if(kind==='rocker')seesaw(p,0);
    else if(kind==='swings')swing(p);
    else tower(p);
  }
  return p.finish();
}

import * as T from 'three';
import type {LakeSite} from './parkLakeSites.mjs';

type Point=[number,number,number];
const up=new T.Vector3(0,1,0);
class Parts {
  private vertices:number[]=[];
  private colors:number[]=[];
  private indices:number[]=[];
  private rgb=new T.Color();

  private vertex(x:number,y:number,z:number,color:number,shade=1){
    this.vertices.push(x,y,z);
    this.rgb.setHex(color);
    this.colors.push(this.rgb.r*shade,this.rgb.g*shade,this.rgb.b*shade);
  }
  add(g:T.BufferGeometry,color:number){
    const p=g.getAttribute('position'), offset=this.vertices.length/3;
    for(let i=0;i<p.count;i++)this.vertex(p.getX(i),p.getY(i),p.getZ(i),color);
    if(g.index)for(let i=0;i<g.index.count;i++)this.indices.push(offset+g.index.getX(i));
    else for(let i=0;i<p.count;i++)this.indices.push(offset+i);
    g.dispose();
  }
  beam(a:Point,b:Point,w:number,h:number,color:number){
    const dx=b[0]-a[0],dz=b[2]-a[2];
    const bar=new T.BoxGeometry(w,h,Math.hypot(dx,dz)).rotateY(Math.atan2(dx,dz));
    this.add(bar.translate((a[0]+b[0])/2,a[1],(a[2]+b[2])/2),color);
  }
  rod(a:Point,b:Point,r:number,color:number){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a));
    const cylinder=new T.CylinderGeometry(r,r,dir.length(),6);
    cylinder.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
    this.add(cylinder.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),color);
  }
  leaf(x:number,z:number,a:number,s:number,h:number,tint:number){
    const i=this.vertices.length/3,dx=Math.sin(a),dz=Math.cos(a);
    for(const t of [0,.46,.8,1]){
      const width=(1-t*t)*.031;
      for(const side of [-width,width]){
        this.vertex(x+dx*s*t*t-dz*side,h*t-.024,z+dz*s*t*t+dx*side,tint,.31+t*.83);
      }
    }
    for(let j=i;j<i+4;j+=2)this.indices.push(j,j+1,j+2,j+1,j+3,j+2);
    this.indices.push(i+4,i+5,i+6);
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

// The long edges aren't parallel. Interpolate between the two ends of
// each course to preserve the surveyed skew instead of using a bounding box.
export function pierGeometry({ring,way}:LakeSite){
  const part=new Parts(),promenade=way===668630372;
  const [a,b,c,d]=promenade?[ring[1],ring[2],ring[4],ring[5]]:ring;
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const width=Math.hypot(d[0]-a[0],d[1]-a[1]);
  const span=(s:number,t:number,y:number):Point=>{
    const coord=(i:number)=>((1-s)*a[i]+s*b[i])*(1-t)+((1-s)*d[i]+s*c[i])*t;
    return [coord(0),y,coord(1)];
  };
  const metal=0x344348,cap=0x98a5a3,wood=0x8d6345;
  const planks=[0x9a795c,0xad8f6b,0x9f8064,0x8e7056,0xb59673];
  const top=promenade?.242:.36;
  const n=Math.ceil(length/.22);
  for(let j=0;j<n;j++){
    const u=(j+.5)/n;
    part.beam(span(u,.008,top-.047),span(u,.992,top-.047),length/n-.009,.092,planks[(j*7+(j%11))%5]);
  }
  const bays=Math.ceil(length/2);
  for(const v of [.011,.989]){
    part.beam(span(0,v,top-.08),span(1,v,top-.08),.16,.18,wood);
    for(let j=0;j<=bays;j+=2){
      const t=.01+.98*j/bays;
      part.rod(span(t,v,-.12),span(t,v,top-.05),.12,metal);
    }
  }
  // The land-facing side of the promenade stays open to the park.
  function rail(num:number,at:(t:number,y:number)=>Point){
    for(let j=0;j<=num;j++){
      const t=j/num;
      part.rod(at(t,top),at(t,top+.94),.043,metal);
      part.rod(at(t,top+.04),at(t,top+.1),.059,cap);
      if(j<num&&promenade){
        for(const k of [.2,.4,.6,.8]){
          const x=(j+k)/num;
          part.rod(at(x,top+.17),at(x,top+.88),.014,metal);
        }
      }
    }
    for(const level of [.17,.88])part.rod(at(0,top+level),at(1,top+level),.026,metal);
    part.beam(at(0,top+.946),at(1,top+.946),.102,.083,wood);
  }
  const inset=.14/width;
  if(promenade){
    rail(bays,(t,y)=>span(.006+.988*t,1-inset,y));
    for(const s of [.006,.994])rail(4,(t,y)=>span(s,inset+t*(1-2*inset),y));
  }else{
    for(const v of [inset,1-inset]){
      for(let j=0;j<5;j++){
        const t=.024+.238*j;
        part.rod(span(t,v,.04),span(t,v,top+.35),.092,metal);
        part.rod(span(t,v,top+.35),span(t,v,top+.398),.095,cap);
      }
    }
  }
  return part.geometry();
}

export function rushGeometry(){
  const part=new Parts();
  for(let i=0;i<8;i++){
    const a=i*2.4,x=.53*Math.sin(a),z=.44*Math.cos(a);
    for(let k=0;k<7;k++){
      const h=.43+((k*7+i*3)%13)*.04;
      part.leaf(x,z,a+k*.89,.2+.18*(1-h),h,[0x78863c,0x536b37,0x99a654,0xc1aa5c][(i+k)%4]);
    }
    if(i%2===0){
      const h=.87+i*.045;
      part.rod([x,0,z],[x+.05,h,z],.012,0x738339);
      part.rod([x+.05,h,z],[x+.06,h+.17,z],.031,0x734726);
    }
  }
  return part.geometry();
}

export function stoneGeometry(){
  const part=new Parts();
  for(let i=0;i<9;i++){
    const a=i*2.4,r=i===0?0:.28+.045*i;
    const g=new T.IcosahedronGeometry(1,0).scale(.17+.02*(i%4),.21-.014*i,.32-.014*i);
    g.rotateY(a*.7).rotateZ(.17*i).translate(r*Math.sin(a),.012,r*Math.cos(a));
    part.add(g,[0x857c67,0x625b50,0x958f7f,0x635f55][i%4]);
  }
  return part.geometry();
}

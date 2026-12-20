import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const {smoothstep} = T.MathUtils;
const {sin,cos,PI}=Math;
type Panel=(u:number,v:number)=>[number,number,number];

// A soft shell over the office jacket. The centre zip, welt pockets, ribbed
// hem and trouser pockets use the existing skeleton in one extra draw.
export function streetJacket(skeleton:T.Skeleton) {
  const pieces:T.BufferGeometry[]=[];
  const index=(name:string)=>skeleton.bones.findIndex(b=>b.name===name);
  const abdomen=index('Abdomen'),torso=index('Torso'),chest=index('Chest');
  const left=index('UpperLegL'),right=index('UpperLegR');
  function panel(columns:number,rows:number,colour:number,sample:Panel,leg?:number){
    const g=new T.PlaneGeometry(1,1,columns,rows);
    const {position,uv}=g.attributes;
    const rgb=new T.Color(colour);
    const colors:number[]=[],weights:number[]=[],joints:number[]=[];
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const [x,y,z]=sample(u,v);
      position.setXYZ(i,x,y,z);
      const a=1-smoothstep(y,1.035,1.194), c=smoothstep(y,1.255,1.437);
      joints.push(leg??abdomen,torso,chest,0);
      weights.push(leg!=null ? 1 : a,1-a-c,c,0);
      const shade=.95+.13*cos(45*y+17*x)+.12*sin(71*y-21*x);
      colors.push(shade*rgb.r,shade*rgb.g,shade*rgb.b);
    }
    g.deleteAttribute('uv');
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('skinIndex',new T.Uint8BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.computeVertexNormals();
    pieces.push(g);
  }
  function shell(turn:number,v:number,extra=0):[number,number,number] {
    const y=.965+.555*v;
    const shroud=smoothstep(v,.71,.96);
    const rib=1-smoothstep(v,.08,.13);
    const fold=(.0065*sin(8*turn+v*13)+.005*cos(31*v+3*sin(turn*3)))*(1-rib);
    const radius=.168+.02*smoothstep(v,.38,.8)-.061*shroud-.01*rib+fold+extra;
    const depth=.145-.069*shroud-.009*rib+fold+extra;
    return [radius*sin(turn),y+.009*sin(turn*3+.4)*(.7-v),.059+depth*cos(turn)];
  }
  panel(36,26,0x292c31,(u,v)=>shell((u-.5)*2*PI,v));
  panel(34,3,0x181b20,(u,v)=>shell((u-.5)*2*PI,.006+.078*v,.003));
  panel(34,1,0x36383d,(u,v)=>shell((u-.5)*2*PI,.084+.006*v,.004));
  panel(4,26,0x121418,(u,v)=>shell((u-.5)*.15,.83*v,.005));
  panel(2,26,0x62666b,(u,v)=>shell((u-.5)*.025,.83*v,.007));
  panel(3,3,0x91979c,(u,v)=>shell((u-.5)*.076,.716+.07*v,.012));
  for (const sign of [-1,1]){
    const welt=(u:number,v:number)=>sign*(.93-.48*v+.105*(u-.5));
    panel(3,10,0x12151a,(u,v)=>shell(welt(u,v),.174+.26*v,.009));
    panel(1,10,0x45494e,(u,v)=>shell(welt(u*.18,v),.174+.26*v,.011));
    panel(6,4,0x1a1d23,(u,v)=>shell(sign*(.086+1.45*u),.701+.045*u+.028*v,.009));
    // Wrap the bellows pocket around the thigh. The flap stands proud
    // over the fabric while the lower edge turns back into the seam.
    const pocket=(u:number,v:number,pad:number):[number,number,number]=>{
      const t=.19+1.54*u, r=.084+.011*sin(v*PI)+pad;
      return [sign*(.098+r*sin(t)),.61+.175*v-.016*u,.061+r*cos(t)];
    };
    const leg=sign>0?left:right;
    panel(10,6,0x23262c,(u,v)=>pocket(u,v,.002),leg);
    panel(10,2,0x33363d,(u,v)=>pocket(u,.73+.27*v,.007),leg);
    panel(10,1,0x121316,(u,v)=>pocket(u,.716+.041*v,.008),leg);
    panel(2,2,0x181a21,(u,v)=>pocket(.36+.26*u,.658+.236*v,.009),leg);
  }
  const geometry=mergeGeometries(pieces)!;
  for(const part of pieces)part.dispose();
  return geometry;
}

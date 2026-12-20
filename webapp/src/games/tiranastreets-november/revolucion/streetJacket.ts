import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const {smoothstep} = T.MathUtils;
const {sin,cos,PI}=Math;
type Panel=(u:number,v:number)=>[number,number,number];

// A soft shell over the office jacket. The centre zip, welt pockets, ribbed
// hem and trouser pockets use the existing skeleton in one extra draw.
export function streetJacket(skeleton:T.Skeleton, rain=false) {
  const pieces:T.BufferGeometry[]=[];
  const index=(name:string)=>skeleton.bones.findIndex(b=>b.name===name);
  const abdomen=index('Abdomen'),torso=index('Torso'),chest=index('Chest');
  const left=index('UpperLegL'),right=index('UpperLegR'),hips=index('Hips');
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
      // Blend the lower raincoat into the corresponding thigh. Preserve
      // the centre seam while the two sides separate during a long step.
      if(rain && y<1.02) {
        const lower=1-smoothstep(y,.877,1.02);
        const thigh=.91*(1-smoothstep(y,.708,.947));
        const side=smoothstep(x,-.054,.054);
        joints.push(abdomen,hips,left,right);
        weights.push(1-lower,lower*(1-thigh),lower*thigh*side,lower*thigh*(1-side));
      } else {
        joints.push(leg??abdomen,torso,chest,0);
        weights.push(leg!=null ? 1 : a,1-a-c,c,0);
      }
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
  function finish(){
    const geometry=mergeGeometries(pieces)!;
    for(const part of pieces)part.dispose();
    return geometry;
  }
  if(rain){
    // Cut the waterproof shell longer at the back. A split below the
    // zip opens around each leg, with a narrow bound edge at the hem.
    function shell(t:number,v:number,extra=0):[number,number,number] {
      const hem=1-smoothstep(v,0,.33);
      const yoke=smoothstep(v,.838,1);
      const pleat=.005*sin(11*t+6*v)+.004*cos(19*v+4*sin(3*t))+.009*hem*sin(13*t);
      const gather=.013*Math.exp(-((v-.495)**2)/.0024);
      const width=.187+.05*hem-.076*yoke+pleat-gather+extra;
      const depth=.153+.048*hem-.068*yoke+pleat-gather+extra;
      return [width*sin(t),.714+.792*v-.032*hem*(1-cos(t))+.006*sin(3*t+v*6),
        .054+depth*cos(t)];
    }
    function opening(v:number) {return .245*(1-smoothstep(v,0,.32));}
    // Two independent front corners share a continuous back panel.
    const wrap=(u:number,v:number,pad=0)=>shell(opening(v)+(2*PI-2*opening(v))*u,v,pad);
    panel(32,26,0x686c72,(u,v)=>wrap(u,v));
    panel(32,1,0x43464f,(u,v)=>wrap(u,.013+.011*v,.003));
    panel(32,4,0x575e68,(u,v)=>wrap(u,.727+.135*v+.033*cos(u*PI*2),.009));
    panel(32,1,0xc9cfd5,(u,v)=>wrap(u,.726+.009*v+.033*cos(u*PI*2),.012));
    // Raised storm flap with press studs, bonded slash pockets and
    // an overlapping collar. Their opening follows the exact shell cut.
    for(const sign of [-1,1]) {
      panel(2,25,sign<0?0x393e48:0x81828b,(u,v)=>shell(sign*(opening(v)+.089*u),v,.007));
      const slit=(u:number,v:number)=>sign*(.91-.412*v+.099*(u-.5));
      panel(3,8,0x31353a,(u,v)=>shell(slit(u,v),.276+.193*v,.012));
      panel(2,8,0x91969a,(u,v)=>shell(slit(u*.26,v),.276+.193*v,.013));
      panel(1,6,0x4c4d56,(u,v)=>shell(sign*(1.53+.035*u),v*.67,.005));
    }
    for(let i=0;i<5;i++)panel(2,2,0xd3d5d6,(u,v)=>shell(.02+.053*u,.341+.119*i+.013*v,.01));
    // A folded hood sits on the back so caps, hair and masks keep
    // their original head sockets when the wearer turns or calls out.
    function hood(u:number,v:number,pad=0):[number,number,number] {
      const t=(u-.5)*2*PI,back=Math.max(0,-cos(t)),front=Math.max(0,cos(t));
      const r=.112+.056*(1-v)+.011*sin(PI*v)+.007*sin(t*7+v*6)+pad;
      return [r*sin(t),1.442+.129*v-.175*back**2*(1-v)-.041*front+.01*cos(3*t+v*4),
        .06+cos(t)*(r+.055*back+.02*front)];
    }
    panel(26,12,0x646973,(u,v)=>hood(u,v));
    panel(26,1,0x383b42,(u,v)=>hood(u,.027+.033*v,.004));
    panel(26,1,0x959ba3,(u,v)=>hood(u,.94+.04*v,.004));
    return finish();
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
  return finish();
}

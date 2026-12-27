import * as T from 'three';
import { Batch } from './streetCoachwork';
import { quadCentre } from './supportKart.mjs';

// The FNSH units use the existing district anchors. Everything below is in
// metres along the centre of the saddle, facing local -Z.
const tyre=.324, axle=.727, track=.503;
const rubber=0x151a20, dark=0x202934, steel=0x5a6975, silver=0xb3c2cf;
const navy=0x102944, blue=0x1755a1, white=0xe5eff3;
export const handle={x:.313,y:1.114,z:-.577};
export const pilotSeat={y:.874,z:-.119,step:.315,footZ:-.253};
export const rearSeat={y:1.039,z:.421,step:.414,footZ:.229};

// A deep sidewall, staggered tread blocks, recessed spokes and a centre
// cap. This is the only tyre geometry built for all four wheel positions.
function tyreMesh() {
  const b=new Batch();
  function disc(colour:number,x:number,r:number,width:number) {
    b.part(colour,new T.CylinderGeometry(r,r,width,24).rotateZ(Math.PI/2),x,0,0);
  }
  disc(rubber,0,.299,.229);
  for (const side of [-1,1]) {
    b.part(0x1b2026,new T.TorusGeometry(.251,.045,6,24).rotateY(Math.PI/2),side*.096,0,0);
    for (let i=0;i<20;i++) {
      const a=(i+side*.17)*Math.PI/10;
      const lug=new T.BoxGeometry(.14,.035,.057).rotateY(side*.27).rotateX(a);
      b.part(0x252a2f,lug,.063*side,.307*Math.cos(a),.307*Math.sin(a));
    }
  }
  disc(0x0c1116,.114,.212,.048);
  disc(steel,.139,.168,.012);
  disc(0x12171c,.15,.151,.015);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    b.part(silver,new T.BoxGeometry(.022,.118,.028).rotateX(a+.21),
      .157,.089*Math.cos(a),.089*Math.sin(a));
    b.part(0x101820,new T.CylinderGeometry(.011,.011,.022,6).rotateZ(Math.PI/2),
      .177,.044*Math.cos(a),.044*Math.sin(a));
  }
  disc(steel,.164,.061,.035);
  disc(dark,.187,.032,.012);
  return b.build();
}

function body(stripe:number) {
  const b=new Batch();
  b.box(dark,0,.37,0,.505,.32,1.48,.07);
  b.box(steel,0,.267,0,.51,.068,1.61,.026);
  b.box(navy,0,.582,0,.566,.274,1.74,.08);
  b.box(blue,0,.714,-.475,.454,.256,.525,.079);
  // Stepped two-up saddle, rear backrest and cargo rack.
  b.box(rubber,0,.733,pilotSeat.z,.38,.12,.642,.049);
  b.box(dark,0,.815,rearSeat.z,.448,.253,.528,.077);
  b.box(0x343a43,0,.915,rearSeat.z,.46,.093,.508,.046);
  b.box(rubber,0,1.028,.724,.447,.354,.11,.052);
  b.box(navy,0,.818,.894,.72,.227,.342,.044);
  b.box(stripe,0,.856,1.064,.656,.031,.012);
  for (let i=-2;i<=2;i++) b.rod(dark,[i*.14,.955,.715],[i*.14,.955,1.06],.016);
  b.rod(steel,[-.39,.955,1.06],[.39,.955,1.06],.019);
  // Raised front fairing, radiator, brush guard and blue light strip.
  b.box(blue,0,.675,-.788,.742,.33,.474,.079);
  b.box(dark,0,.515,-1.006,.48,.314,.082,.027);
  for (let i=0;i<5;i++) b.box(steel,0,.402+i*.052,-1.05,.417,.019,.015);
  b.rod(dark,[-.46,.375,-1.109],[.46,.375,-1.109],.034);
  b.rod(dark,[-.516,.644,-1.106],[.516,.644,-1.106],.025);
  b.box(0x081523,0,.852,-.731,.444,.133,.295,.033);
  b.rod(steel,[0,.794,-.718],[0,1.047,-.632],.042);
  b.box(dark,0,1.033,-.645,.232,.13,.176,.04);
  b.box(0x64c5dc,0,1.061,-.553,.154,.05,.013);
  for (const side of [-1,1]) {
    const x=side*track;
    // Fender wings and angled mud flaps trace the wheels without joining
    // the axles. A raised footwell lets the pillion sit above the driver.
    for (const end of [-1,1]) {
      const z=axle*end;
      b.box(blue,x*.897,.732,z,.48,.119,.499,.043);
      b.box(white,x*1.365,.748,z,.013,.053,.425);
      b.box(stripe,x*1.37,.711,z,.014,.02,.439);
      for (const corner of [-1,1]) {
        const g=new T.BoxGeometry(.427,.088,.244).rotateX(corner*.83);
        b.part(navy,g,x*.923,.633,z+.302*corner);
      }
      // Exposed A-arms and coil-over dampers inside the wheel wells.
      b.rod(steel,[side*.16,.31,z-.138],[x,.313,z],.027);
      b.rod(steel,[side*.16,.31,z+.138],[x,.313,z],.027);
      b.rod(silver,[side*.24,.618,z],[side*.382,.317,z],.021);
      for(let j=0;j<5;j++) {
        const t=.15+j*.128;
        b.part(stripe,new T.TorusGeometry(.042,.009,4,9).rotateX(Math.PI/2).rotateZ(side*.44),
          side*(.24+.142*t),.618-.301*t,z);
      }
    }
    b.box(rubber,x*.724,pilotSeat.step-.025,0,.346,.054,.733,.018);
    b.box(dark,x*.724,rearSeat.step-.022,.223,.322,.045,.328,.014);
    for (let i=0;i<7;i++) b.box(steel,x*.724,i<4?pilotSeat.step:rearSeat.step,-.334+i*.104,.301,.012,.021);
    for (let i=0;i<5;i++) b.box(steel,side*.286,.476+i*.033,0,.039,.016,.425);
    b.box(white,side*.307,.754,-.991,.221,.079,.088,.035);
    b.box(0xb71527,side*.395,.712,1.003,.136,.062,.091,.025);
    b.rod(dark,[side*.37,.37,-1.109],[side*.48,.65,-1.106],.03);
    b.rod(dark,[side*.48,.65,-1.106],[side*.463,.7,-.837],.023);
    b.rod(steel,[0,1.038,-.632],[side*.213,handle.y,handle.z],.019);
    b.rod(rubber,[side*.204,handle.y,handle.z],[side*.394,handle.y,handle.z],.023,10);
    b.rod(silver,[side*.222,handle.y,handle.z],[side*.371,handle.y-.036,handle.z-.058],.009);
    b.rod(steel,[side*.248,.736,.481],[side*.322,.927,.616],.021);
    b.rod(steel,[side*.322,.927,.616],[side*.322,.927,.844],.021);
  }
  return b.build();
}

export function createResponseQuad(stripe:number) {
  const root=new T.Group(), frame=new T.Group();
  frame.name='FNSH · ATV';
  frame.position.x=quadCentre;
  root.add(frame);
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.23});
  const chassis=new T.Mesh(body(stripe),paint);
  chassis.castShadow=chassis.receiveShadow=true;
  const lamp=new T.Mesh(new T.BoxGeometry(.403,.047,.058),new T.MeshBasicMaterial({toneMapped:false}));
  lamp.position.set(0,.922,-.831);
  frame.add(chassis,lamp);
  const geometry=tyreMesh(), wheels:T.Mesh[]=[];
  for (const side of [-1,1]) for (const end of [-1,1]) {
    const wheel=new T.Mesh(geometry,paint);
    wheel.name='wheel_'+(end<0?'f':'r')+(side<0?'l':'r');
    wheel.rotation.order='XYZ';
    wheel.rotation.y=side<0?Math.PI:0;
    wheel.position.set(side*track,tyre,end*axle);
    wheel.castShadow=wheel.receiveShadow=true;
    frame.add(wheel);
    wheels.push(wheel);
  }
  function move(distance:number,calm:boolean,away:boolean,aim:number) {
    const spin=calm ? 0 : -distance/tyre;
    for(const wheel of wheels) wheel.rotation.x=spin;
    lamp.material.color.setHex(away?0x263a56:aim>0?stripe:0x4278df);
  }
  return {root,frame,move};
}

import * as T from 'three';

// Original street furniture and compact saloon. All trim, lettering and
// running gear share one vertex-colour batch per model. Local +X is the nose.
type Point = [number,number,number];
const amber=0xffbd15, paint=0xfcb815, gold=0xe49b09, glass=0x253949, black=0x17202b;
const chrome=0xc4d2d8, rubber=0x181e23, cream=0xf7efdb, steel=0x657888;

class Surface {
  private vertices:number[]=[];
  private colours:number[]=[];
  private tint=new T.Color();
  private cube=new T.BoxGeometry();
  private axis=new T.Vector3();
  private point=new T.Vector3();
  private turn=new T.Quaternion();
  private up=new T.Vector3(0,1,0);
  private matrix=new T.Matrix4();
  private scale=new T.Vector3();

  quad(c:number,a:Point,b:Point,d:Point,e:Point) {
    if (b!==d) this.vertices.push(...a,...b,...d);
    this.vertices.push(...a,...d,...e);
    const {r,g,b:blue}=this.tint.setHex(c);
    for(let i=0;i<(b===d?3:6);i++)this.colours.push(r,g,blue);
  }
  window(tint:number,a:Point,b:Point,c:Point,d:Point) {
    // The upper tint catches the sky. Keep the lower corners darker at
    // street height without adding a reflection cube or a separate pass.
    this.vertices.push(...a,...b,...c,...a,...c,...d);
    for (const color of [tint,0x658394,0x526e80,tint,0x526e80,tint]) {
      const {r,g,b}=this.tint.setHex(color);
      this.colours.push(r,g,b);
    }
  }
  private piece(c:number,g:T.BufferGeometry) {
    const p=g.getAttribute('position'),index=g.getIndex();
    const {r,g:green,b}=this.tint.setHex(c);
    for(let i=0;i<(index?.count??p.count);i++){
      this.point.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(this.matrix);
      this.vertices.push(this.point.x,this.point.y,this.point.z);
      this.colours.push(r,green,b);
    }
  }
  box(c:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    this.matrix.makeScale(w,h,d).setPosition(x,y,z);
    this.piece(c,this.cube);
  }
  bar(c:number,a:Point,b:Point,w:number,d=w) {
    this.axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    this.scale.set(w,this.axis.length(),d);
    this.turn.setFromUnitVectors(this.up,this.axis.normalize());
    this.matrix.compose(this.point.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),this.turn,this.scale);
    this.piece(c,this.cube);
  }
  disc(c:number,x:number,y:number,z:number,radius:number,thickness:number,steps=20) {
    const g=new T.CylinderGeometry(radius,radius,thickness,steps);
    this.matrix.makeRotationX(Math.PI/2).setPosition(x,y,z);
    this.piece(c,g);g.dispose();
  }
  tyre(x:number,z:number) {
    const g=new T.TorusGeometry(.264,.065,7,24);
    this.matrix.makeTranslation(x,.329,z);
    this.piece(rubber,g);g.dispose();
  }
  // Hand-drawn block lettering reads correctly on both sides at steep
  // viewing angles. No font, image download or transparent text planes.
  letters(x:number,y:number,z:number,width:number,side:number,c:number) {
    const stroke=(u:number,v:number,a:number,b:number,t:number)=>{
      const pt=(x0:number,y0:number):Point=>[x+(x0-8)*width/16*side,y+(y0-2.5)*width/16,z];
      const f=t*.5/Math.hypot(a-u,b-v),dx=(b-v)*f,dy=(u-a)*f;
      this.quad(c,pt(u+dx,v+dy),pt(u-dx,v-dy),pt(a-dx,b-dy),pt(a+dx,b+dy));
    };
    stroke(0,4.6,3.8,4.6,.8);stroke(1.9,0,1.9,4.4,.84);
    stroke(4,0,5.8,4.96,.85);stroke(7.8,0,6,4.96,.85);stroke(4.6,1.6,7.1,1.6,.71);
    stroke(9,0,12.65,5,.92);stroke(9,5,12.65,0,.92);stroke(15,0,15,5,.95);
  }
  finish() {
    this.cube.dispose();
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3));
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
}

export function taxiPole() {
  const m=new Surface();
  m.box(steel,0,1.39,0,.07,2.78,.07);
  m.box(black,0,.32,0,.134,.64,.134);
  for(const y of [.67,.83])m.box(amber,0,y,0,.082,.073,.082);
  m.box(steel,0,2.44,0,.85,.88,.09);
  for(const s of [-1,1]){
    m.box(cream,0,2.44,s*.047,.83,.86,.009);
    m.box(0x174979,0,2.44,s*.054,.774,.796,.009);
    m.box(amber,0,2.261,s*.061,.701,.285,.01);
    m.letters(0,2.26,s*.068,.597,s,black);
    const z=s*.065;
    m.box(cream,0,2.537,z,.556,.095,.01);
    m.box(cream,0,2.728,z,.207,.056,.01);
    for(const d of [-1,1]){
      m.bar(cream,[d*.225,2.55,z],[d*.134,2.701,z],.035,.012);
      m.box(cream,d*.176,2.49,z,.087,.081,.011);
      m.box(0x174979,d*.188,2.538,z+.008*s,.061,.035,.009);
    }
  }
  return m.finish();
}

function shell(m:Surface) {
  // Longitudinal sections include the changing tyre clearance under each
  // wing. The shoulder and bonnet taper continuously into the bumpers.
  const wheel=(x:number)=>[x-.381,x-.359,x-.333,x-.27,x-.18,x,x+.18,x+.27,x+.333,x+.359,x+.381];
  const stations=[-2.27,-2.24,-2.15,-2,-1.85,...wheel(-1.36),-.78,.02,.71,...wheel(1.36),1.86,2,2.14,2.225,2.27];
  let before:Point[]|undefined;
  for(const x of stations){
    const nose=Math.max(0,(Math.abs(x)-1.86)/.41);
    const z=.895-.165*nose*nose, top=.878-.101*(x/2.27)**2-(x>0?.07*nose:0);
    const arc=Math.abs(Math.abs(x)-1.36);
    const low=arc<.37?.329+Math.sqrt(.37*.37-arc*arc):.15+.03*nose;
    const ring:Point[]=[[x,low,-z+.061],[x,low,-z],[x,top-.052,-z],[x,top,-z+.024],
      [x,top+.041,-z+.104],[x,top+.058,0],[x,top+.041,z-.104],[x,top,z-.024],
      [x,top-.052,z],[x,low,z],[x,low,z-.061]];
    if(before){
      for(let i=1;i<ring.length;i++){
        const color=i===1||i===10?gold:i===2||i===9?paint:amber;
        m.quad(color,before[i-1],before[i],ring[i],ring[i-1]);
      }
      m.quad(black,before[0],ring[0],ring[10],before[10]);
    }
    if(Math.abs(x)===2.27){
      m.quad(paint,ring[1],ring[2],ring[8],ring[9]);
      for(let k=2;k<5;k++)m.quad(amber,ring[k],ring[k+1],ring[9-k],ring[10-k]);
    }
    before=ring;
  }
  // A continuous swept greenhouse with inclined A/C pillars and quarter lights.
  for(const s of [-1,1]){
    const a:Point=[-1.57,.851,s*.816],b:Point=[-.877,1.414,s*.628];
    const c:Point=[.467,1.416,s*.636],d:Point=[1.275,.865,s*.81];
    m.window(glass,a,b,c,d);
    m.bar(amber,a,b,.098,.115);m.bar(amber,c,d,.068,.082);
    m.bar(chrome,a,d,.024,.039);m.bar(gold,b,c,.06,.053);
    m.bar(black,[-.245,.875,s*.819],[-.295,1.389,s*.651],.077,.03);
    m.bar(black,[-1.015,.869,s*.83],[-.895,1.395,s*.65],.03,.026);
    m.bar(0x476374,[-.848,1.361,s*.677],[.45,1.363,s*.677],.03,.019);
    m.bar(black,[1.164,.952,s*.012],[1.145,.96,s*.58],.015,.021);
    m.bar(black,[.69,.934,s*.816],[.718,.956,s*.946],.055,.07);
    m.box(amber,.7,.969,s*.964,.156,.092,.154);
    m.box(black,.7,.932,s*.964,.164,.033,.16);
    m.box(0x58656c,.616,.97,s*.964,.008,.058,.124);
    for(const x of [-.86,.003]){
      m.box(black,x,.77,s*.899,.177,.028,.012);
      m.box(chrome,x,.784,s*.91,.148,.026,.017);
    }
    for(const x of [-.236,.793])m.box(0x966625,x,.516,s*.896,.009,.645,.003);
    m.bar(0x966625,[-1.174,.83,s*.898],[-.762,.195,s*.898],.011,.003);
    m.box(black,0,.179,s*.897,1.94,.045,.018);
    m.box(chrome,0,.203,s*.906,1.92,.012,.013);
    // Narrow checker band, clear of the door handles.
    for(let i=0;i<15;i++)m.box(black,(i-7)*.118,i%2?.572:.633,s*.9,.111,.058,.008);
    m.box(black,0,.673,s*.9,1.82,.012,.008);
    m.box(black,0,.531,s*.9,1.82,.012,.008);
  }
  m.window(0x263b42,[-1.57,.851,-.816],[-.877,1.414,-.628],[-.877,1.414,.628],[-1.57,.851,.816]);
  m.window(0x21323a,[1.275,.865,-.81],[.467,1.416,-.636],[.467,1.416,.636],[1.275,.865,.81]);
  m.quad(amber,[-.908,1.404,-.657],[-.908,1.404,.657],[.47,1.416,.652],[.47,1.416,-.652]);
  for(const s of [-1,1]){
    m.quad(amber,[-.91,1.41,s*.659],[-.75,1.478,s*.574],[.353,1.48,s*.57],[.484,1.418,s*.649]);
    m.quad(amber,[-.75,1.478,s*.574],[-.75,1.478,0],[.353,1.48,0],[.353,1.48,s*.57]);
    m.quad(amber,[-.75,1.478,s*.574],[-.91,1.41,s*.659],[-.91,1.41,0],[-.75,1.478,0]);
    m.quad(amber,[.353,1.48,s*.57],[.484,1.418,s*.649],[.484,1.418,0],[.353,1.48,0]);
  }
  m.box(black,-.132,1.493,0,.568,.032,.25);
  m.box(0xffdd56,-.132,1.586,0,.525,.162,.216);
  for(const s of [-1,1])m.letters(-.132,1.586,s*.11,.421,s,black);
}

function wheels(m:Surface) {
  for(const x of [-1.36,1.36])for(const s of [-1,1]){
    m.disc(black,x,.329,s*.718,.35,.135);
    m.tyre(x,s*.83);
    m.disc(steel,x,.329,s*.837,.228,.112);
    m.disc(black,x,.329,s*.895,.205,.012);
    for(let i=0;i<9;i++){
      const a=2*Math.PI*i/9;
      m.bar(chrome,[x,.329,s*.916],[x+Math.cos(a)*.21,.329+Math.sin(a)*.21,s*.905],.023,.017);
    }
    m.disc(chrome,x,.329,s*.917,.063,.025,12);
    m.disc(steel,x,.329,s*.933,.035,.008,10);
  }
}

function lights(m:Surface) {
  for(const s of [-1,1]){
    m.box(black,s*2.277,.286,0,.013,.164,1.379);
    m.box(chrome,s*2.285,.375,0,.014,.015,1.344);
    m.box(cream,s*2.286,.463,0,.016,.115,.469);
    for(const j of [-1,1])m.box(0x154c92,s*2.296,.463,.216*j,.008,.112,.037);
    m.box(black,2.278,.613,s*.564,.033,.112,.307);
    m.box(0xb8cad2,2.299,.619,s*.564,.014,.089,.261);
    for(const k of [-1,1])m.box(0xf5f5ed,2.308,.62,s*(.564+k*.064),.009,.05,.092);
    m.box(cream,2.308,.586,s*.564,.01,.019,.256);
    m.box(0xff8628,2.299,.608,s*.705,.012,.075,.025);
    m.box(cream,2.288,.291,s*.583,.015,.06,.123);
    m.box(0xa51e25,-2.277,.65,s*.502,.025,.145,.428);
    m.box(0xfc4132,-2.294,.682,s*.502,.01,.038,.388);
    m.box(cream,-2.294,.625,s*.451,.007,.036,.221);
    m.box(0x922634,-2.287,.277,s*.585,.026,.043,.183);
    m.bar(0xba2230,[-2.26,.658,s*.717],[-2.034,.688,s*.866],.097,.025);
    m.bar(cream,[2.27,.63,s*.721],[2.033,.705,s*.876],.048,.041);
  }
  m.box(black,2.272,.579,0,.04,.178,.745);
  for(const h of [.516,.566,.616,.666])m.box(chrome,2.296,h,0,.009,.012,.73);
}

export function taxiBay() {
  const m=new Surface();
  // One shared piece includes the parking surface and its markings, so
  // the yellow bay is removed with the car on an excluded racing ribbon.
  m.box(0x55595a,0,-.047,0,5.35,.094,2.31);
  for(const s of [-1,1]){
    m.box(amber,s*2.575,.003,0,.068,.005,2.155);
    for(const x of [-1.975,-.66,.66,1.975])m.box(amber,x,.003,s*1.066,1.12,.005,.068);
  }
  m.box(0x303637,0,.004,0,4.17,.006,1.665);
  shell(m);wheels(m);lights(m);
  return m.finish();
}

import { floorMap, ribbonMap } from './arenaGraphics.js';

const TAU = Math.PI * 2;
const polar = (r, a, y) => [Math.sin(a)*r,y,-Math.cos(a)*r];

// Batch the static architecture by sector. Seeing a table from above or
// orbiting outside its enclosing bowl must never put a wall in the way.
function batch(T) {
  const vertices=[], colours=[], uvs=[], indices=[];
  const palette=new Map();
  function colour(hex) {
    if(!palette.has(hex)) palette.set(hex,new T.Color(hex).toArray());
    return palette.get(hex);
  }
  function quad(a,b,c,d,bottom,top=bottom,strip=-1,start=0,stop=1,right=bottom,topRight=top) {
    const n=vertices.length/3;
    vertices.push(...a,...b,...c,...d);
    colours.push(...colour(bottom),...colour(right),...colour(topRight),...colour(top));
    indices.push(n,n+1,n+2,n,n+2,n+3);
    if(strip<0) {
      for(let i=0;i<4;i++) uvs.push(5/1024,1-5/512);
    } else {
      const y=1-strip*.25;
      // Leave a gutter around the white architecture texel at the top left.
      const u=.016+start*.968, v=.016+stop*.968;
      uvs.push(u,y-.245,v,y-.245,v,y-.006,u,y-.006);
    }
  }
  function band(radius,y,height,a,b,base,tip=base,strip=-1,out=radius,steps=12) {
    for(let i=0;i<steps;i++) {
      const u=i/steps,v=(i+1)/steps;
      const l=a+(b-a)*u,r=a+(b-a)*v;
      quad(polar(radius,l,y),polar(radius,r,y),polar(out,r,y+height),polar(out,l,y+height),base,tip,strip,u,v);
    }
  }
  function mesh(material,name){
    const g=new T.BufferGeometry();
    for(const [key,data,size] of [['position',vertices,3],['color',colours,3],['uv',uvs,2]]) {
      g.setAttribute(key,new T.Float32BufferAttribute(data,size));
    }
    g.setIndex(indices);
    const m=new T.Mesh(g,material);
    m.name=name;
    return m;
  }
  // Bake the falloff of a recessed downlight into the wall panels. Each
  // source has a bright neck and a wider, softer pool at the bottom.
  function wash(r, y, h, centre, width, warm) {
    const neck=warm?0xffdfae:0xbdefff, edge=0x112337;
    const spill=warm?0x744527:0x17536c;
    for (const sign of [-1,1]) {
      const mid=centre+sign*width*.53, end=centre+sign*width;
      quad(polar(r,centre,y),polar(r,mid,y),polar(r,centre+sign*.009,y+h),polar(r,centre,y+h),
        spill,neck,-1,0,1,warm?0x492f24:0x17445a,neck);
      quad(polar(r,mid,y),polar(r,end,y),polar(r,end,y+h),polar(r,centre+sign*.009,y+h),
        warm?0x492f24:0x17445a,neck,-1,0,1,edge,edge);
    }
  }
  return {quad,band,mesh,wash};
}

function tribune(T,material,angle,id,seats) {
  const {band,mesh,quad,wash}=batch(T);
  const half=TAU/16, a=angle-half,b=angle+half;
  // Perimeter fascia with a recessed toe kick and two fine LED edges.
  band(5.38,0,.13,a,b,0x081729,0x216065);
  band(5.38,.13,.025,a,b,0x50ffe4);
  band(5.38,.155,.52,a,b,0xffffff,0xffffff,id%2,5.38);
  band(5.38,.675,.036,a,b,0x76fbe7);
  band(5.38,.711,0,a,b,0x537888,0x162333,-1,5.56);
  // Visible aisle treads alternate with vertical risers. Each seat has its
  // own curved back, edge piping and a lit cushion over a dark mount.
  for(let row=0;row<4;row++){
    const r=6+.93*row, level=.42*row+.27;
    const count=[6,7,8,9][row];
    const arc=(2*half-1.02/r)/count;
    const edge=(2*half-count*arc)*.5;
    const height=level+.45;
    band(r-.46,level-.43,.43,a,b,0x070e1c,0x22364b);
    band(r-.46,level,0,a,b,0x405167,0x0d1422,-1,r+.47);
    for(const side of [a,b]) {
      const l=side-edge*.9, h=side+edge*.9;
      band(r-.46,level,.22,l,h,0x131f2d,0x715339,-1,r-.46,1);
      band(r-.46,level+.22,0,l,h,0x41556b,0x182537,-1,r,1);
      band(r-.47,level+.185,.022,l+.022,h-.022,0xffcf82,0xffebc4,-1,r-.47,1);
    }
    for(let j=0;j<count;j++){
      const theta=a+edge+arc*(j+.5);
      const l=theta-.26/r,h=theta+.26/r;
      const tint=(row+j+id)%5?0x185070:0x236577;
      band(r-.23,height-.105,.1,l,h,0x0b182a,tint,-1,r-.23,1);
      band(r-.23,height,0,l,h,tint,0x122c46,-1,r+.19,1);
      band(r+.205,height-.07,.64,l,h,0x0b172c,tint,-1,r+.30,1);
      band(r+.30,height+.57,.034,l+.007,h-.007,0x4b8795,0x245269,-1,r+.30,1);
      const [x,y,z]=polar(r,theta,height);
      seats.push({x,y,z,yaw:-theta,sectionAngle:angle});
    }
  }

  // The upper concourse and acoustic baffles catch the warm step lights.
  band(9.56,-.1,8.6,a,b,0x163755,0x070e1e);
  band(9.49,2.65,.8,a,b,0x0b1725,0x2e5369);
  for(let n=0;n<24;n++){
    const t=a+(b-a)*n/24;
    band(9.42,2.78,4.78,t,t+.014,0x0a1221,0x1a2e48,-1,9.42,1);
  }
  band(9.29,3.04,.115,a,b,0x146870,0x8fffee);
  band(9.22,3.16,1.04,a,b,0xffffff,0xffffff,id%2?3:2);
  band(9.22,4.2,.048,a,b,0xffbf6a,0xfff0c4);
  band(9.21,4.25,1.26,a,b,0x765236,0x0b1526);
  for(let j=0;j<9;j++){
    const t=a+(j+.5)*(b-a)/9;
    const warm=j%3===1;
    band(9.16,4.36,.93,t-.039,t+.039,0x122337,0x172b41,-1,9.16,2);
    wash(9.14,4.38,.82,t,.038,warm);
    band(9.11,5.20,.052,t-.016,t+.016,0xffffff,warm?0xffdaa0:0x9adcf2,-1,9.11,1);
    band(9.08,4.32,.06,t-.042,t+.042,0x142236,0x9ca7ad,-1,9.08,2);
    band(9.06,4.61,.027,t-.042,t+.042,0x26374b,0x697b8a,-1,9.06,2);
  }
  for(let j=0;j<4;j++){
    const t=a+(b-a)*j/4;
    quad(polar(9.31,t-.012,5.34),polar(9.31,t+.012,5.34),polar(8.98,t+.009,8.32),polar(8.98,t-.009,8.32),0x4ca8ab,0x163749);
    band(9.12,5.5,.033,t+.029,t+.163,0x70ffea,0xbffff9,-1,9.12,2);
  }
  return mesh(material,'Terrace '+(id+1));
}

export function buildBowl(T,game,root) {
  const art=ribbonMap(T,game), surface=floorMap(T,game);
  const basic={toneMapped:false,fog:false};
  const material=new T.MeshBasicMaterial({...basic,vertexColors:true,side:T.DoubleSide,map:art});
  const floor=new T.Mesh(new T.CircleGeometry(5.6,96),new T.MeshBasicMaterial({
    ...basic,map:surface,color:surface?0xffffff:0x172335
  }));
  floor.name='Competition floor';
  floor.rotation.x=-Math.PI/2;
  root.add(floor);

  const stands=[],seats=[];
  for(let i=0;i<8;i++){
    const angle=TAU*i/8;
    const section=tribune(T,material,angle,i,seats);
    stands.push({section,x:Math.sin(angle),z:-Math.cos(angle)});
    root.add(section);
  }
  const ceiling=batch(T);
  const {band,quad}=ceiling;
  band(.001,9,0,0,TAU,0x162639,0x060d18,-1,9.6,96);
  for(let i=0;i<24;i++) {
    const a=i*TAU/24;
    quad(polar(2,a-.025,7.8),polar(2,a+.025,7.8),polar(9.6,a+.01,6.8),polar(9.6,a-.01,6.8),0x334459,0x1a324b);
    band(3.86,6.85,0,a+.014,a+.243,0x83e0e5,0xf6ffff,-1,4.14,4);
    band(6.3,6.64,0,a+.01,a+.25,0xffffff,0xffda9d,-1,6.58,4);
    band(6.58,6.64,.16,a,a+TAU/24,0x324963,0x0c1622,-1,6.58,4);
    const b=a+TAU/24;
    quad(polar(4,a,7.4),polar(4,a+.012,7.4),polar(4,b,6.93),polar(4,b-.012,6.93),0x5c7386,0x22334a);
  }
  for(const y of [6.9,7.4])band(4,y,.056,0,TAU,0x2c4459,0x759caf,-1,4,96);
  const roof=ceiling.mesh(material,'Suspended lighting');
  root.add(roof);
  const pieces=[floor,roof,...stands.map(s=>s.section)];
  return {seats,view(eye) {
    roof.visible=eye.y<6.42;
    for(const {section,x,z} of stands)section.visible=eye.x*x+eye.z*z<4.8;
  },dispose(){
    for(const piece of pieces)piece.geometry.dispose();
    material.dispose();floor.material.dispose();
    art?.dispose();surface?.dispose();
  }};
}

// A narrow rectangular room keeps its existing roof and end walls. Its
// spectators sit in raised, glazed galleries outside the play space.
export function buildGalleries(T,game,root) {
  const map=ribbonMap(T,game);
  const material=new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false,fog:false,side:T.DoubleSide});
  const {quad,mesh}=batch(T);
  const seats=[];
  const glazing=new T.MeshBasicMaterial({color:0x6cbbdb,opacity:.115,transparent:true,depthWrite:false,side:T.DoubleSide});
  const pane=new T.PlaneGeometry(62,2.84);
  for(const side of [-1,1]){
    const x=7.6*side;
    const glass=new T.Mesh(pane,glazing);
    glass.position.set(x,2.64,-18);
    glass.rotation.y=-side*Math.PI/2;
    root.add(glass);
    function panel(u,v,y0,y1,left,right,colour,fade=colour,strip=-1){
      // Both ribbons read left to right when viewed from the centre.
      const a=side>0?left:right,b=side>0?right:left;
      quad([x+side*u,y0,a],[x+side*u,y0,b],[x+side*v,y1,b],[x+side*v,y1,a],colour,fade,strip);
    }
    panel(2.8,2.8,0,5.24,-49,13,0x15344a,0x050e1e);
    panel(0,2.8,1.2,1.2,-49,13,0x29425b);
    panel(0,2.8,4.2,4.2,-49,13,0x164052);
    panel(-.01,-.01,1.17,1.22,-49,13,0x57f8e5);
    panel(-.01,-.01,4.04,4.13,-49,13,0xbfe7ff);
    panel(0,0,4.13,5.25,-49,13,0x284c65,0x081320);
    panel(0,0,-.08,.32,-49,13,0x101e32,0x2e4059);
    for(let k=0;k<10;k++){
      const left=-49+6.2*k;
      panel(0,0,.32,1.17,left,left+6.2,0xffffff,0xffffff,k%2?2:1);
      panel(-.02,-.02,1.2,4.05,left,left+.13,0x2c4252,0x4c6981);
      panel(.15,1.9,3.99,3.99,left+.32,left+5.88,0x98c5cf,0xffedc8);
      panel(2.78,2.78,2.45,4.17,left+.12,left+6.2,0x0e1927,0x365271);
      // Preserve the enclosed end bays. Alternate recessed light boxes.
      if(k<4 || k>8){
        panel(.04,.04,1.2,4.05,left,left+6.2,0x133448,0x0e1927);
        continue;
      }
      for(let row=0;row<2;row++){
        const dist=.84+row*.93, y=1.65+.48*row;
        panel(dist-.24,dist-.24,1.2,y,left,left+6.2,0x091426,0x24435a);
        panel(dist+.26,dist+.26,y-.08,y+.51,left,left+6.2,0x102b40,0x185070);
        for(let n=0;n<9;n++)seats.push({x:x+side*dist,y,z:left+.57+n*.64,yaw:-side*Math.PI/2});
      }
    }
  }
  const wall=mesh(material,'Glazed spectator boxes');
  root.add(wall);
  return {seats,view(){},dispose(){
    pane.dispose();glazing.dispose();wall.geometry.dispose();material.dispose();map?.dispose();
  }};
}

import { floorMap, ribbonMap } from './arenaGraphics.js';
import { createArenaReadout } from './arenaReadout.js';
import { createBowlVisibility } from './arenaVisibility.js';
import { arenaFinish } from './arenaFinish.js';

const TAU = Math.PI * 2;
const polar = (r, a, y) => [Math.sin(a)*r,y,-Math.cos(a)*r];

// Batch the static architecture by sector. Seeing a table from above or
// orbiting outside its enclosing bowl must never put a wall in the way.
function batch(T,display,premium=false) {
  const vertices=[], colours=[], uvs=[], indices=[], seatDetail=[];
  // Preserve full position precision; the linear palette and atlas UVs
  // are unit values. UNORM16 shifts UVs by < .008 px on the 1024 atlas.
  const pack=value=>Math.round(65535*value);
  const plainU=pack(5/1024), plainV=pack(1-5/512);
  const palette=new Map();
  function colour(hex) {
    if(!palette.has(hex)) palette.set(hex,new T.Color(hex).toArray().map(pack));
    return palette.get(hex);
  }
  function vertex(point,tint) {
    const rgb=colour(tint);
    vertices.push(point[0],point[1],point[2]);
    colours.push(rgb[0],rgb[1],rgb[2]);
  }
  function quad(a,b,c,d,bottom,top=bottom,strip=-1,start=0,stop=1,right=bottom,topRight=top,detail=null) {
    const n=vertices.length/3;
    vertex(a,bottom); vertex(b,right); vertex(c,topRight); vertex(d,top);
    if(display && strip===3) {
      display.start??=indices.length;
      display.end=indices.length+6;
    }
    if(premium)for(let i=0;i<4;i++)seatDetail.push(pack(detail?.[i]?.[0]||0),pack(detail?.[i]?.[1]||0),detail?pack(detail[i]?.[2]??1):0);
    indices.push(n,n+1,n+2,n,n+2,n+3);
    if(strip<0) {
      for(let i=0;i<4;i++) uvs.push(plainU,plainV);
    } else {
      const y=1-strip*.25;
      // Leave a gutter around the white architecture texel at the top left.
      const u=pack(.016+start*.968), v=pack(.016+stop*.968);
      const low=pack(y-.245),high=pack(y-.006);
      uvs.push(u,low,v,low,v,high,u,high);
    }
  }
  function band(radius,y,height,a,b,base,tip=base,strip=-1,out=radius,steps=12,detailKind=0) {
    for(let i=0;i<steps;i++) {
      const u=i/steps,v=(i+1)/steps;
      const l=a+(b-a)*u,r=a+(b-a)*v;
      quad(polar(radius,l,y),polar(radius,r,y),polar(out,r,y+height),polar(out,l,y+height),base,tip,strip,u,v,base,tip,detailKind?[[u,0,detailKind],[v,0,detailKind],[v,1,detailKind],[u,1,detailKind]]:null);
    }
  }
  function mesh(material,name){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Uint16BufferAttribute(colours,3,true));
    g.setAttribute('uv',new T.Uint16BufferAttribute(uvs,2,true));
    if(premium)g.setAttribute('arenaSeatDetail',new T.Uint16BufferAttribute(seatDetail,3,true));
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

// The cushion is the avatar's origin and +Z faces the playing area. Bake
// the upholstery, cast-metal brackets and contact shade into the sector
// rather than adding a scene object (or a material) per chair.
function chair(quad, seats, seat, variant, unit, premium = false) {
  seats.push(seat);
  const {x,y,z,yaw}=seat, c=Math.cos(yaw), s=Math.sin(yaw);
  const p=(u,h,v)=>[x+unit*(c*u+s*v),y+unit*h,z+unit*(-s*u+c*v)];
  const blue=variant%5!==0;
  const cloth=blue?0x285c83:0x216876, edge=blue?0x5689a4:0x569b9c;
  const dark=blue?0x0e2742:0x113b4c;
  const span=(w,h,v)=>[p(-w,h,v),p(w,h,v)];
  function face(lo,hi,base,tip,upholstered = false,bulge = 0) {
    if(!premium || !upholstered) {
      quad(lo[0],lo[1],hi[1],hi[0],base,tip);
      return;
    }
    // Preserve all four original edge lines and the avatar contact plane.
    // Curvature is inward into the padding, never toward the seated body.
    const stepsU=[0,.5,1], stepsV=[0,.5,1];
    const point=(u,v)=>{
      const a=lo[0].map((x,i)=>x+(lo[1][i]-x)*u);
      const b=hi[0].map((x,i)=>x+(hi[1][i]-x)*u);
      const offset=unit*bulge*Math.sin(Math.PI*u)*Math.sin(Math.PI*v);
      return [a[0]+(b[0]-a[0])*v-s*offset,a[1]+(b[1]-a[1])*v,a[2]+(b[2]-a[2])*v-c*offset];
    };
    const mixHex=(a,b,t)=>{
      const channel=shift=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t);
      return (channel(16)<<16)|(channel(8)<<8)|channel(0);
    };
    for(let j=0;j<stepsV.length-1;j++)for(let i=0;i<stepsU.length-1;i++){
      const u=stepsU[i],w=stepsU[i+1],v=stepsV[j],h=stepsV[j+1];
      const lower=mixHex(base,tip,v),upper=mixHex(base,tip,h);
      quad(point(u,v),point(w,v),point(w,h),point(u,h),lower,upper,-1,0,1,lower,upper,[[u,v],[w,v],[w,h],[u,h]]);
    }
  }
  face(span(.18,-.446,.20),span(.24,-.446,-.23),0x182438,0x090f1c);
  face(span(.145,-.45,.05),span(.118,-.08,.05),0x354253,0x080f18);
  // Rolled waterfall edge, piping, seat pad and lower back.
  const front=span(.235,-.085,.20), lip=span(.24,-.04,.24);
  const pad=span(.23,0,.22), back=span(.234,0,-.19);
  face(front,lip,dark,cloth,true,.004);
  face(lip,pad,cloth,edge,true,.003);
  face(pad,back,cloth,dark,true,0);
  const shoulder=span(.235,.45,-.249), crest=span(.201,.56,-.26);
  face(back,shoulder,dark,cloth,true,.012);
  face(shoulder,crest,cloth,edge,true,.007);
  face(crest,span(.206,.56,-.30),edge,0x9baebb);
  face(span(.225,-.084,-.225),span(.206,.56,-.30),0x08182c,0x274860);
  for(const side of [-1,1]){
    const i=side===1?1:0;
    const at=(u,h,v)=>p(side*u,h,v);
    quad(front[i],at(.235,-.085,-.19),back[i],pad[i],dark,cloth);
    quad(back[i],shoulder[i],at(.246,.466,-.195),at(.245,.01,-.13),cloth,edge);
    quad(shoulder[i],crest[i],at(.205,.53,-.235),at(.246,.466,-.195),edge,cloth);
    quad(at(.235,-.085,-.19),at(.225,-.084,-.225),at(.206,.56,-.30),shoulder[i],0x091524,dark);
    quad(at(.24,-.095,.12),at(.24,-.095,-.2),at(.24,.194,-.20),at(.24,.194,.17),0x0e1c28,0x39495a);
    quad(at(.22,.147,.17),at(.27,.147,.17),at(.27,.194,.17),at(.22,.194,.17),0x172431,0x567280);
    quad(at(.22,.194,.17),at(.27,.194,.17),at(.27,.194,-.207),at(.22,.194,-.207),0x658193,0x253d4b);
  }
}

// Luminous bay identifiers above the stair landings. The seven strokes
// live in the same indexed sector as the wall, even without a canvas.
const digits=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgcde','abc','abcdefg'];
function bayNumber(band,theta,id) {
  // Leave headroom above the last handrail at seated eye height.
  const centre=9.33, railClearance=.20;
  const plate=(r,y,x,w,h,bottom,top=bottom)=>{
    band(r,y+railClearance,h,theta+(x-w/2)/centre,theta+(x+w/2)/centre,bottom,top,-1,r,1);
  };
  plate(9.36,2.115,0,.758,.69,0x334353,0x9eb1b4);
  plate(9.34,2.135,0,.72,.65,0x0a1521,0x112b3c);
  plate(9.31,2.167,0,.546,.017,0x52d1c3,0xc3fff6);
  for(const side of [-1,1]){
    const code=digits[side<0 ? 0 : id+1];
    const x=side*.144;
    for(const [segment,level] of [['a',2],['g',1],['d',0]]){
      if(code.includes(segment))plate(9.32,2.255+.2*level,x,.164,.032,0xfac574,0xfff2c9);
    }
    for(const [segment,dir,level] of [['f',-1,1],['b',1,1],['e',-1,0],['c',1,0]]){
      if(code.includes(segment))plate(9.32,2.287+.2*level,x+.091*dir,.032,.168,0xfac574,0xfff2c9);
    }
  }
}

// Recessed five-cell floods sit directly below the upper ribbon. The
// curved baffles pass in front of the baked pools along the rear wall.
// Three centres per terrace match the audience shader's local azimuths.
function tierLamp(quad,theta,warm) {
  const tint=warm?0xffbf73:0x58edfc;
  const lens=warm?0xfff3cf:0xd8fcff;
  const foot=0x0c1625;
  // One tangent plane for the housing and inset lenses. Giving each
  // strip an independent arc lets the curved chords cut the lenses.
  const sin=Math.sin(theta), cos=Math.cos(theta);
  const at=(u,y,r)=>[sin*r+cos*u,y,-cos*r+sin*u];
  const wall=(u,y)=>polar(9.462,theta+u/9.45,y);
  for(const side of [-1,1]) {
    const x=side*.586;
    quad(wall(0,1.53),wall(.68*side,1.53),wall(x,2.97),wall(0,2.97),
      foot,warm?0xb87438:0x26869a,-1,0,1,foot,warm?0x694124:0x13556d);
    quad(wall(.68*side,1.53),wall(1.22*side,1.53),wall(1.14*side,2.97),wall(x,2.97),
      foot,warm?0x694124:0x13556d,-1,0,1,foot,0x183246);
    quad(at(x,2.922,9.43),at(x,2.922,9.305),at(x,3.105,9.096),at(x,3.105,9.43),
      0x111924,0x65737e);
  }
  const bar=(y,r,h,d,c1,c2)=>{
    quad(at(-.586,y,r),at(.586,y,r),at(.586,h,d),at(-.586,h,d),c1,c2);
  };
  bar(2.922,9.43,2.922,9.305,0x35434c,0x060d13);
  bar(2.922,9.305,3.105,9.096,0x1b2534,0x090e1a);
  bar(3.105,9.096,3.134,9.096,0x9da8af,0x1d2b3c);
  bar(3.134,9.096,3.134,9.29,0x4a5b67,0x223344);
  for(let j=-2;j<=2;j++){
    const x=j*.216;
    quad(at(x-.096,2.938,9.273),at(x+.096,2.938,9.273),at(x+.096,3.08,9.112),at(x-.096,3.08,9.112),
      0x61717c,tint);
    quad(at(x-.079,2.96,9.24),at(x+.079,2.96,9.24),at(x+.079,3.058,9.127),at(x-.079,3.058,9.127),
      tint,lens);
  }
}

function tribune(T,material,angle,id,seats,unit,display,premium=false) {
  const {band,mesh,quad,wash}=batch(T,display,premium);
  const half=TAU/16, a=angle-half,b=angle+half;
  // Perimeter fascia with a recessed toe kick and two fine LED edges.
  if(premium){
    // Recessed broadcast LED wall: graphite enclosure, champagne anodised
    // bevels and a narrow teal light edge. The original atlas surface and
    // all score/brand UVs remain exactly in place.
    band(5.38,0,.095,a,b,0x11151b,0x30383e,-1,5.38,12,.25);
    band(5.377,.012,.012,a,b,0x9f7c48,0xd8bb82,-1,5.377,12,.25);
    band(5.38,.095,.017,a,b,0x10171b,0x080c11,-1,5.353,12,.25);
    band(5.353,.112,.017,a,b,0x30343a,0xa78c63,-1,5.353,12,.25);
    band(5.353,.129,.013,a,b,0xc2a06c,0xe4c895,-1,5.371,12,.25);
    band(5.371,.142,.010,a,b,0x36c9c8,0x86f5e6,-1,5.371);
    band(5.371,.152,.003,a,b,0x0e1821,0x131b23,-1,5.38,12,.25);
    for(let j=0;j<10;j++){
      const t=a+(b-a)*(j+.5)/10;
      band(5.376,.042,.031,t-.007,t+.007,0x0a0d12,0x171c23,-1,5.376,1);
    }
  }else{
    band(5.38,0,.13,a,b,0x081729,0x216065);
    band(5.38,.13,.025,a,b,0x50ffe4);
  }
  // Face the upper readout down the main axes. The original lower
  // printed screen stays unchanged, including its exact radius and height.
  band(5.38,.155,.52,a,b,0xffffff,0xffffff,display?(id%2?3:1):id%2,5.38);
  if(premium){
    band(5.38,.675,.012,a,b,0x101a24,0x25343c,-1,5.354,12,.25);
    band(5.354,.687,.010,a,b,0x259b9c,0x74e9d9,-1,5.354);
    band(5.354,.697,.014,a,b,0xa88452,0xf0d49b,-1,5.354,12,.25);
    band(5.354,.711,0,a,b,0xd6bf90,0x30383f,-1,5.56,12,.25);
    // Narrow panel joints occupy only the unprinted seam gutters.
    for(const [l,h] of [[a,a+.002],[b-.002,b]])band(5.356,.155,.52,l,h,0x1c2229,0x746348,-1,5.356,1,.25);
  }else{
    band(5.38,.675,.036,a,b,0x76fbe7);
    band(5.38,.711,0,a,b,0x537888,0x162333,-1,5.56);
  }
  // Visible aisle treads alternate with vertical risers. Each seat has its
  // own curved back, edge piping and a lit cushion over a dark mount.
  for(let row=0;row<4;row++){
    const r=6+.93*row, level=.42*row+.27;
    const count=[6,7,8,9][row];
    const arc=(2*half-1.02/r)/count;
    const edge=(2*half-count*arc)*.5;
    const height=level+.45*unit;
    const rise=row ? .42 : level;
    band(r-.46,level-rise,rise,a,b,0x070e1c,0x22364b);
    band(r-.46,level,0,a,b,0x405167,0x0d1422,-1,row===3 ? 9.56 : r+.47);
    // Half a stair on each side of the section seam. The intermediate
    // step rises toward the next tier, leaving the fan's footwell clear.
    if(row<3)for(const [l,h] of [[a,a+edge*.9],[b-edge*.9,b]]) {
      band(r,level,.21,l,h,0x131f2d,0x715339,-1,r,1);
      band(r,level+.21,0,l,h,0x52677a,0x182537,-1,r+.47,1);
      band(r-.004,level+.03,.13,l,h,0x191e26,0x9b6536,-1,r-.004,1);
      band(r,level+.215,0,l,h,0x9a896b,0x3e4143,-1,r+.046,1);
      band(r+.417,level+.21,.16,l,h,0x171e2a,0x875f3d,-1,r+.45,1);
      band(r-.008,level+.162,.022,l+.007,h-.007,0xffba63,0xffebc4,-1,r-.008,1);
      band(r+.455,level+.37,.022,l+.007,h-.007,0xf8b358,0xffebc4,-1,r+.455,1);
    }
    for(let j=0;j<count;j++){
      const theta=a+edge+arc*(j+.5);
      const [x,y,z]=polar(r,theta,height);
      chair(quad,seats,{x,y,z,yaw:-theta,sectionAngle:angle},row+j+id,unit,premium);
    }
  }

  // Form a closed six-sided satin brass tube rather than a camera-dependent
  // flat quad. The original stairs, centre lines, post bases and extents stay
  // in place, with a small chamfered highlight on the upper face.
  const rail=(r,y,offset=0)=>polar(r,a+offset/r,y);
  const shades=[0x6b5133,0xb79861,0xe1c89a,0xc6a16e,0x795937,0x403126];
  function tube(r,y,reach,rise,halfWidth,halfHeight,capStart=false,capEnd=false) {
      const radial=(k,end)=>{
        const t=(k+.5)*TAU/6;
        const bevel=Math.sin(t)*halfHeight;
        const slope=reach?rise/Math.hypot(reach,rise):1;
        const vertical=reach?reach/Math.hypot(reach,rise):0;
        return rail(r+end*reach-bevel*slope,y+end*rise+bevel*vertical,Math.cos(t)*halfWidth);
      };
    for(let face=0;face<6;face++){
      const shade=shades[face],next=shades[(face+1)%6];
      quad(radial(face,0),radial(face,1),radial(face+1,1),radial(face+1,0),
        shade,next,-1,0,1,shade,next);
    }
    for(const end of [0,1]){
      if(!(end?capEnd:capStart))continue;
      quad(radial(0,end),radial(1,end),radial(2,end),radial(3,end),0xb89b70,0xb29468);
      quad(radial(0,end),radial(3,end),radial(4,end),radial(5,end),0xb89b70,0x8e6c43);
    }
  }
  for(let i=0;i<4;i++) {
    const r=5.79+i*.93, y=.27+i*.42;
    quad(rail(r-.068,y+.004,-.073),rail(r-.068,y+.004,.073),rail(r+.068,y+.004,.073),rail(r+.068,y+.004,-.073),0x242731,0x191d25);
    quad(rail(r-.041,y+.01,-.045),rail(r-.041,y+.01,.045),rail(r+.041,y+.01,.045),rail(r+.041,y+.01,-.045),0xd7b785,0x5d4a37);
    if(premium){
      tube(r,y,0,.82,.0254,.022,false,true);
      if(i!==3){
        tube(r,y+.434,.93,.42,.0139,.014,i===0,i===2);
        tube(r,y+.813,.93,.42,.030,.025,i===0,i===2);
      }
    }else{
      quad(rail(r,y,-.022),rail(r,y,.022),rail(r,y+.82,.022),rail(r,y+.82,-.022),0x473828,0xdec49a,-1,0,1,0x2d2a2c,0x906c43);
      if(i!==3){
        quad(rail(r,y+.42),rail(r+.93,y+.84),rail(r+.93,y+.868),rail(r,y+.448),0x423627,0xbda77d);
        quad(rail(r,y+.79),rail(r+.93,y+1.21),rail(r+.93,y+1.256),rail(r,y+.836),0x644933,0xc59358);
        quad(rail(r,y+.836,-.026),rail(r+.93,y+1.256,-.026),rail(r+.93,y+1.256,.026),rail(r,y+.836,.026),0xf5dfab,0xad895e);
      }
    }
  }

  bayNumber(band,a,id);

  // The upper concourse and acoustic baffles catch the warm step lights.
  band(9.56,-.1,8.6,a,b,0x163755,0x070e1e);
  band(9.49,1.53,1.92,a,b,0x0c1625,0x183246);
  for(const side of [-1,0,1])tierLamp(quad,angle+side*TAU/24,side===0);
  for(let n=0;n<24;n++){
    const t=a+(b-a)*n/24;
    band(9.42,1.53,6.03,t,t+.014,0x0a1221,0x1a2e48,-1,9.42,1);
  }
  if(premium){
    band(9.29,3.04,.045,a,b,0x1a2229,0x31383d,-1,9.16,12,.25);
    band(9.16,3.085,.025,a,b,0x9b794b,0xd3b280,-1,9.16,12,.25);
    band(9.16,3.11,.016,a,b,0x31b8b6,0x79e6d6,-1,9.16);
    band(9.16,3.126,.034,a,b,0x151e28,0x394651,-1,9.22,12,.25);
  }else band(9.29,3.04,.12,a,b,0x146870,0x8fffee,-1,9.22);
  band(9.22,3.16,1.04,a,b,0xffffff,0xffffff,display?(id%2?2:3):(id%2?3:2));
  if(premium){
    band(9.22,4.2,.018,a,b,0x151a20,0x423e38,-1,9.16,12,.25);
    band(9.16,4.218,.032,a,b,0xb48b53,0xf3d9aa,-1,9.21,12,.25);
    for(const [l,h] of [[a,a+.002],[b-.002,b]])band(9.17,3.16,1.04,l,h,0x1d2229,0x9b805a,-1,9.17,1,.25);
  }else band(9.22,4.2,.05,a,b,0xffbf6a,0xfff0c4,-1,9.21);
  band(9.21,4.25,1.26,a,b,0x765236,0x0b1526);
  for(let j=0;j<9;j++){
    const t=a+(j+.5)*(b-a)/9;
    const warm=j%3===1;
    band(9.16,4.36,.93,t-.039,t+.039,0x122337,0x172b41,-1,9.16,2);
    wash(9.14,4.38,.82,t,.038,warm);
    band(9.11,5.20,.052,t-.016,t+.016,0xffffff,warm?0xffdaa0:0x9adcf2,-1,9.11,1);
    band(9.08,4.32,.06,t-.0437,t+.0437,0x142236,0x9ca7ad,-1,9.08,2);
    band(9.06,4.61,.027,t-.0437,t+.0437,0x26374b,0x697b8a,-1,9.06,2);
    band(9.06,4.34,.30,t-.0437,t-.041,0x2e3b49,0x7d9da6,-1,9.06,1);
  }
  for(let j=0;j<4;j++){
    const t=a+(b-a)*j/4;
    quad(polar(9.31,t-.012,5.34),polar(9.31,t+.012,5.34),polar(8.98,t+.009,8.32),polar(8.98,t-.009,8.32),0x4ca8ab,0x163749);
    band(9.12,5.5,.033,t+.029,t+.163,0x70ffea,0xbffff9,-1,9.12,2);
  }
  // Recessed clerestory glazing and walnut fins. Vary the illuminated
  // panels across banks without adding dynamic point lights.
  for(let bay=0;bay<12;bay++){
    const l=a+(b-a)*bay/12, h=l+(b-a)/12;
    const amber=(id+bay)%4===1;
    band(9.27,5.62,1.29,l,h,0x0b1c2d,amber?0x694732:0x214667,-1,9.27,1);
    band(9.24,6.6,.24,l+.004,h-.004,amber?0x805738:0x285673,amber?0xffdda4:0xa9dce5,-1,9.24,1);
    band(9.21,5.62,1.3,l,l+.008,0x251f1c,0x926446,-1,9.21,1);
    band(9.21,5.62,1.3,l+.008,l+.013,0x131b25,0x3c302a,-1,9.21,1);
  }
  band(9.07,5.53,.09,a,b,0x4f3423,0x906c4c);
  band(9.07,5.62,0,a,b,0xc9aa7b,0x463e35,-1,9.4);
  band(9.08,6.88,.14,a,b,0x674b31,0x1b202b);
  return mesh(material,'Terrace '+(id+1));
}

export function buildBowl(T,game,root,tableSize,unit=1,live=false,floorResolution=1024,nativeRepeat=false,native4k,detailedSeats=false) {
  const art=ribbonMap(T,game), surface=floorMap(T,game,tableSize,floorResolution,nativeRepeat,native4k);
  const readout=live?createArenaReadout(art):null;
  const premium=detailedSeats||game==='Snooker Royal'||game==='Pool Royale'||game==='Pool Royal';
  const finish=arenaFinish(T,tableSize);
  const material=finish.architecture(art,premium);
  const floor=new T.Mesh(new T.CircleGeometry(5.6,96),finish.floor(surface));
  floor.name='Competition floor';
  floor.rotation.x=-Math.PI/2;
  root.add(floor);

  const stands=[],seats=[];
  for(let i=0;i<8;i++){
    const angle=TAU*i/8;
    const display=readout?{}:null;
    const section=tribune(T,material,angle,i,seats,unit,display,premium);
    stands.push({section,display,x:Math.sin(angle),z:-Math.cos(angle)});
    root.add(section);
  }
  const ceiling=batch(T,null,premium);
  const {band,quad}=ceiling;
  band(.001,9,0,0,TAU,0x162639,0x060d18,-1,9.6,96);
  for(let i=0;i<24;i++) {
    const a=i*TAU/24;
    quad(polar(2,a-.025,7.8),polar(2,a+.025,7.8),polar(9.6,a+.01,6.8),polar(9.6,a-.01,6.8),0x334459,0x1a324b);
    // Recess the two luminous rings in dark aluminium housings.
    band(3.80,6.83,.17,a,a+TAU/24,0x466477,0x101d30,-1,3.80,4);
    band(3.80,6.83,0,a,a+TAU/24,0x6d8997,0x233647,-1,3.86,4);
    band(4.14,6.83,0,a,a+TAU/24,0x6d8997,0x233647,-1,4.2,4);
    band(6.24,6.6,.17,a,a+TAU/24,0x8c8067,0x20252e,-1,6.24,4);
    band(6.24,6.6,0,a,a+TAU/24,0x908b7d,0x334657,-1,6.3,4);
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
  const clip=createBowlVisibility(T,pieces.slice(1));
  const eyeLimit=4.8;
  return {seats,readout,eyeLimit,celebration:finish.celebration,view(eye,age,camera) {
    clip(camera,root.matrixWorld);
    finish.update(age);
    roof.visible=eye.y<6.42;
    let showScore=false;
    for(const {section,display,x,z} of stands) {
      section.visible=eye.x*x+eye.z*z<eyeLimit;
      if(!showScore && display && section.visible) {
        // A score change dirties the entire atlas. Defer that work until
        // at least one fourth-row strip is back in a submitted range.
        const {start,count}=section.geometry.drawRange;
        showScore=count>0 && start<display.end && start+count>display.start;
      }
    }
    return showScore;
  },dispose(){
    for(const piece of pieces)piece.geometry.dispose();
    material.dispose();floor.material.dispose();finish.dispose();
    art?.dispose();surface?.dispose();
  }};
}

// A narrow rectangular room keeps its existing roof and end walls. Its
// spectators sit in raised, glazed galleries outside the play space.
export function buildGalleries(T,game,root,_tableSize,unit=1) {
  const map=ribbonMap(T,game);
  const finish=arenaFinish(T);
  const material=finish.architecture(map);
  const {quad,mesh}=batch(T);
  const seats=[];
  const glazing=new T.MeshBasicMaterial({color:0x6cbbdb,opacity:.115,transparent:true,depthWrite:false,side:T.DoubleSide});
  const pane=new T.PlaneGeometry(62,2.84);
  const eyeLimit=7.6;
  for(const side of [-1,1]){
    const x=eyeLimit*side;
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
      // Three wall washers above the second row. Bake the neck and soft
      // overlapping pools into the existing gallery batch. Keep every
      // housing behind the players, even at full seat scale.
      for(let bay=0;bay<3;bay++) {
        const centre=left+1.1+2*bay;
        const amber=bay===1;
        const tint=amber?0xffd498:0x8edfee;
        const spill=amber?0x815437:0x28698c;
        const wall=(dz,y)=>[x+side*2.735,y,centre+side*dz];
        for(const sign of [-1,1]){
          quad(wall(0,2.45),wall(sign,2.45),wall(sign,3.86),wall(0,3.86),
            0x13253a,spill,-1,0,1,0x0e1927,0x1a3248);
          const lip=(dz,y)=>[x+side*2.71,y,centre+side*dz];
          quad(lip(0,2.68),lip(.8*sign,2.68),lip(.28*sign,3.74),lip(0,3.74),
            0x1d3446,tint,-1,0,1,0x112438,spill);
        }
        panel(2.52,2.68,3.7,3.89,centre-.43,centre+.43,0x081323,0x47738b);
        panel(2.52,2.56,3.718,3.776,centre-.35,centre+.35,tint,0xf7ffff);
        panel(2.68,2.68,2.44,3.99,centre+.967,centre+1,0x0c1a27,0x587489);
      }
      for(let row=0;row<2;row++){
        const dist=.84+row*.93, level=1.2+.48*row, y=level+.45*unit;
        if(row){
          panel(dist-.46,dist-.46,1.2,level,left,left+6.2,0x091426,0x324963);
          panel(dist-.46,2.8,level,level,left,left+6.2,0x344e62,0x0c1728);
        }
        for(let n=0;n<9;n++){
          chair(quad,seats,{x:x+side*dist,y,z:left+.57+n*.64,yaw:-side*Math.PI/2},n+k+row,unit);
        }
      }
    }
  }
  const wall=mesh(material,'Glazed spectator boxes');
  root.add(wall);
  return {seats,eyeLimit,view(_eye,age){finish.update(age);},dispose(){
    pane.dispose();glazing.dispose();wall.geometry.dispose();material.dispose();map?.dispose();
  }};
}

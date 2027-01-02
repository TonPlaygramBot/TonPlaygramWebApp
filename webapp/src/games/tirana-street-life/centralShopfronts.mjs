// Uses existing public-facing bays. No new shop names or door locations.
// Finishes are art direction, not surveyed colours for individual tenants.
export const centralStreets=new Map([
  ['Rruga Xhorxh W. Bush','bush'],
  ['Shëtitorja Murat Toptani','promenade'],
  ['Rruga Abdi Toptani','promenade'],
  ['Rruga 28 Nëntori','promenade'],
  ['Kalaja e Tiranës','castle'],
  ['Rruga Luigj Gurakuqi','market'],
  ['Rruga Papa Gjon Pali II','villas']
]);

export const centralFinishes={
  bush:{frame:0x6a5245,base:0xbeb0a0,metal:0x352c29,transom:2.28,plinth:.20,panels:2,accent:0x493635,bead:0xc29962},
  promenade:{frame:0x7c6a54,base:0xc4b49f,metal:0x333934,transom:2.21,plinth:.19,panels:1,accent:0x26433f,bead:0xd7b27d},
  castle:{frame:0x704531,base:0xc39c76,metal:0x372922,transom:2.16,plinth:.23,panels:2,accent:0x5b332b,bead:0xc89861},
  market:{frame:0x455443,base:0xc1af97,metal:0x333936,transom:2.31,plinth:.17,panels:1,accent:0x893a30,bead:0xe7d8b8},
  villas:{frame:0x797b66,base:0xc8bcab,metal:0x424b48,transom:2.30,plinth:.18,panels:2,accent:0x546454,bead:0xe7dbbb}
};

// Art direction for existing recessed bays, not surveyed finishes or
// additional shop locations. Use the real glazing and pull geometry below.
const entranceProfiles=new Map([
  ['Rruga Sami Frashëri',{metal:0x354342,edge:0xbfb8a5,rail:2.27}],
  ['Rruga Vaso Pasha',{metal:0x3b3430,edge:0xc99e66,rail:2.24}],
  ['Rruga Pjetër Bogdani',{metal:0x333937,edge:0xb69a74,rail:2.23}],
  ['Rruga Abdyl Frashëri',{metal:0x313b44,edge:0xc2c3bb,rail:2.29}]
]);

function entranceTrim(site,parts,glass,{metal,edge,rail}){
  // Fast-food kits already mount a menu over this section of the glass.
  if(site.kind==='fast_food'||site.wallPlaque||site.lowGallery||glass.length>3)return [];
  const door=glass.at(-1),paired=glass.length===3;
  const pulls=parts.filter(p=>p.doorPull);
  const [x,y,z]=door.p,[w,h,d]=door.s,front=z+d/2;
  const scale=site.shallowMount?.62:1;
  if(front>.22*scale||pulls.length!==(paired?2:1))return [];
  // Fit between the inner jambs. A low shutter cassette or the mounting
  // bracket of a projecting trade sign can cover just one top corner.
  let span=w,head=y+h/2;
  for(const part of parts){
    const offset=Math.abs(part.p[0]-x);
    if(part.shape!=='box'||offset>=(part.s[0]+w)/2||
       part.p[2]+part.s[2]/2<=front||part.p[2]-part.s[2]/2>=front+.067*scale)continue;
    if(part.s[1]>h-.1&&offset>w*.35)span=Math.min(span,2*offset-part.s[0]);
    const bottom=part.p[1]-part.s[1]/2;
    if(bottom>2.35)head=Math.min(head,bottom);
  }
  if(span>=w||span<.68||head<rail+.17||
    pulls.some(p=>Math.abs(p.p[0]-x)>=span/2||p.p[2]<=front))return [];
  const pieces=[];
  const add=(color,dx,height,offset,width,size,depth)=>pieces.push({
    shape:'box',color,p:[x+dx,height,front+(offset+depth/2)*scale],s:[width,size,depth*scale]
  });
  // Stay behind the centre post on paired doors. The near frame, rubber
  // gasket and rolled edge fit within the existing jamb's outer plane.
  add(metal,0,head-.03,0,span,.06,.061);
  add(edge,0,head-.013,.061,span,.014,.006);
  add(metal,0,rail,0,span,.066,.052);
  add(edge,0,rail+.009,.052,span,.017,.008);
  const bars=paired||span>1.08?2:1;
  for(let i=0;i<bars;i++){
    const dx=bars===1?0:(i-.5)*span*(paired?.5:.666);
    add(metal,dx,(head+rail-.027)/2,0,.024,head-rail-.093,.034);
  }
  // Leaf clamps opposite the existing pull. Single leaves get a recessed
  // backing plate. Double leaves share the same four-piece budget.
  for(const side of paired?[-1,1]:[pulls[0].p[0]<x?1:-1]){
    const dx=side*(span/2-.047);
    for(const level of [.42,rail-.28]){
      if(!paired)add(metal,dx,level,0,.094,.114,.019);
      add(edge,dx,level,paired?0:.019,paired?.094:.084,.088,paired?.026:.007);
    }
  }
  return pieces;
}

// Only the existing nearby trim pass draws these. Keep everything inside
// the original display depth and leave the regular and centred doors open.
export function centralTrim(site,parts,career=false){
  const style=centralStreets.get(site.street);
  const entrance=career&&entranceProfiles.get(site.street);
  if((!style&&!entrance)||!site.buildingId||site.visualStyle||site.facadeEntrance||
    site.placementMatch==='estimated-adjacent-footprint'||!(site.width>=2.8&&site.width<=12))return [];
  const glass=parts.filter(p=>p.shape==='glass');
  if(glass.length<2)return [];
  if(entrance)return entranceTrim(site,parts,glass,entrance);
  const profile=centralFinishes[style],w=site.width,scale=site.shallowMount?.62:1;
  const result=[];
  const box=(color,x,y,z,width,height,depth,pitch=0)=>
    result.push({shape:'box',color,p:[x,y,z*scale],s:[width,height,depth*scale],pitch});
  const {metal,frame,bead,base,transom}=profile;
  for(const side of [-1,1]){
    // Layer the original shop sign inside a cornice without touching its text.
    box(bead,0,3.21+side*.208,.231,w-.046,.023,.028);
    box(metal,side*(w/2-.054),3.21,.228,.036,.40,.027);
  }
  const shade=parts.find(p=>p.pitch===.12&&p.s[2]>.7);
  if(style==='market'&&shade&&!site.shallowMount){
    // Alternating canvas panels over the covered existing food counters.
    const valance=parts[parts.indexOf(shade)+1];
    const pitch=shade.pitch,depth=shade.s[2]-.032;
    const y=shade.p[1]+.041*Math.cos(pitch),z=shade.p[2]+.041*Math.sin(pitch);
    for(const i of [-2,-1,0,1,2]){
      const x=shade.s[0]*i/5,span=shade.s[0]*.081;
      box(bead,x,y,z,span,.005,depth,pitch);
      box(bead,x,valance.p[1],valance.p[2]+valance.s[2]/2+.003,span,valance.s[1]-.012,.005);
    }
  }else if(style==='castle'){
    // Short timber joist ends beneath the existing shop head.
    box(frame,0,2.924,.261,w-.025,.127,.126);
    for(let i=-4;i<=4;i++)box(base,w*i*.106,2.811,.292,.079,.114,.087);
  }else{
    for(const pane of glass.slice(0,-1)){
      const x=pane.p[0],span=pane.s[0]-.066;
      if(style==='bush'){
        // Small glass lights above book, gift and jewellery displays.
        box(bead,x,transom-.04,.304,span,.016,.023);
        for(const i of [-2,-1,0,1,2])box(frame,x+span*i/5,transom+.15,.301,.022,.28,.025);
      }else if(style==='promenade'||style==='villas'){
        // Recessed, divided fanlight over the original café window.
        const count=style==='villas'?3:5;
        for(let i=1;i<count;i++)box(metal,x+span*(i/count-.5),(transom+2.59)/2,.31,.027,2.59-transom,.028);
        box(bead,x,2.59,.317,span,.022,.024);
      }else{
        for(const side of [-1,1])
          box(bead,x+side*(span/2-.018),1.46,.303,.018,2.34,.024);
      }
    }
    for(const side of [-1,1]){
      box(base,side*(w/2-.121),.264,.296,.089,.345,.061);
      box(bead,side*(w/2-.121),.45,.304,.093,.027,.044);
    }
  }
  // Abdi Toptani, east of the ministries. Fit the existing recessed glass
  // door, not the pavement. These fittings are original art, not a survey.
  if(career&&site.street==='Rruga Abdi Toptani'&&glass.length===2){
    const door=glass[1],grip=parts.find(p=>p.doorPull);
    const x=door.p[0],head=door.p[1]+door.s[1]/2,span=door.s[0]-.088;
    if(grip&&span>.82&&head>2.5&&head<2.83&&Math.abs(grip.p[0]-x)<span/2){
      const hinge=x+(grip.p[0]<x?1:-1)*span/2;
      const finish=site.shallowMount?0xb8bdbd:bead;
      const z=(door.p[2]+door.s[2]/2)/scale;
      // The lintel bridges the glazing plane and the outer jambs. Its
      // underside is dark, with a narrow metal drip edge on the front.
      box(metal,x,head-.033,z+.047,span,.064,.094);
      box(finish,x,head-.017,z+.098,span,.014,.008);
      box(frame,x,transom,z+.025,span,.055,.05);
      box(finish,x,transom+.012,z+.054,span,.012,.008);
      for(const side of [-1,1])
        box(metal,x+side*span/6,(head+transom-.037)/2,z+.016,.022,head-transom-.095,.032);
      for(const h of [.43,1.96]){
        const centre=hinge+Math.sign(x-hinge)*.05;
        box(metal,centre,h,z+.01,.1,.098,.02);
        box(finish,centre,h,z+.024,.088,.078,.008);
      }
    }
  }
  return result;
}

// The kiosk already has two glass openings, a serving counter and an entry.
// Fit the slatted panel and chilled case entirely on the serving side.
export function lagunaCounter(width,box){
  const centre=-width*.15,span=width*.53;
  for(let i=-5;i<=5;i++)
    box(i%2?0x513d31:0x594136,centre+span*i/11,.662,.233,.026,.425,.016);
  box(0x24484a,centre,.431,.235,span,.053,.044);
  box(0xe3e2cf,centre,1.665,.257,.037,1.055,.036);
  box(0xc0c5bf,centre,1.189,.311,span-.058,.033,.082);
  for(const side of [-1,1]){
    box(0x253032,centre+side*(span/2-.04),1.105,.297,.038,.181,.088);
    box(0xd4d3b8,0,2.69+side*.249,.352,width-.05,.026,.037);
  }
  box(0x343b3c,0,3.006,.219,width,.068,.336);
  box(0xf3dfac,centre,2.203,.245,span-.08,.035,.132);
}

export function drawBusMark(ctx,x,y,bg,fg){
  ctx.fillStyle=fg;
  // Original front-view bus pictogram. Compensate for the wide atlas tile.
  ctx.fillRect(x+11,y+4,103,35);
  ctx.fillRect(x+18,y+37,17,7);ctx.fillRect(x+89,y+37,17,7);
  ctx.fillStyle=bg;
  ctx.fillRect(x+19,y+12,41,14);ctx.fillRect(x+65,y+12,41,14);
  ctx.fillRect(x+31,y+7,63,3);
  ctx.fillRect(x+20,y+31,15,4);ctx.fillRect(x+90,y+31,15,4);
  ctx.fillStyle=fg;ctx.font='bold 23px Arial';
  ctx.save();ctx.translate(x+185,y+25);ctx.scale(2.32,1);
  ctx.fillText('BUS',0,0,52);ctx.restore();
}

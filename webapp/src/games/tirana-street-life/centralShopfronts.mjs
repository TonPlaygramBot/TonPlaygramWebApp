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

// Only the existing nearby trim pass draws these. Keep everything inside
// the original display depth and leave the regular and centred doors open.
export function centralTrim(site,parts,career=false){
  const style=centralStreets.get(site.street);
  if(!style||!site.buildingId||site.visualStyle||site.facadeEntrance||
    site.placementMatch==='estimated-adjacent-footprint'||!(site.width>=2.8&&site.width<=12))return [];
  const profile=centralFinishes[style],w=site.width,scale=site.shallowMount?.62:1;
  const glass=parts.filter(p=>p.shape==='glass');
  if(glass.length<2)return [];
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

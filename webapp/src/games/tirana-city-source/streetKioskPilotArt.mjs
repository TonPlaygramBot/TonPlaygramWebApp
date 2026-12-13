// Lightweight original visual geometry. All colors and shelf stock are fictional.
export function kioskPilotArt(variant='nena-tereza'){
 const closed=variant==='myslym-shyri';
 const out=[];
 const add=(color,x,y,z,w,h,d,part='kiosk',layer='solid',rx=0)=>out.push({color,x,y,z,w,h,d,part,layer,rx});
 const blue=closed?0x397287:0x4a97ac,edge=closed?0x498eac:0x6cb5c3,metal=0x283438,pale=0xb7c4c3,pane=0x35484b;
 add(metal,0,.055,0,2.4,.11,1.50);
 add(blue,0,1.1,-.719,2.38,1.98,.077);
 for(const x of [-1.155,1.155])add(blue,x,1.1,0,.08,1.98,1.40);
 add(blue,0,.44,.715,2.3,.66,.08);
 add(metal,0,1.67,.63,2.1,1.28,.04);
 if(closed){
  add(0xa8afb1,0,1.56,.693,2.04,1.00,.030);
  for(let i=0;i<14;i++)add(0x7d898c,0,1.105+i*.070,.713,2.03,.012,.015);
  add(metal,0,1.123,.720,1.98,.035,.022);
 }else add(pane,0,1.55,.674,2.07,.95,.02);
 for(const x of [-1.03,0,1.03])add(edge,x,1.60,.713,.05,1.20,.06);
 add(edge,0,2.09,.721,2.23,.116,.08);
 add(pale,0,1.044,.79,2.19,.055,.225);
 add(0x889a9d,0,2.23,-.16,2.82,.13,1.54);
 add(0xbbd8dc,0,2.21,.73,2.88,.07,.51,'kiosk','solid',.14);
 add(edge,0,2.163,.983,2.88,.067,.024);
 if(!closed)add(0xe5f8ed,0,2.135,.78,1.92,.018,.05,'kiosk','light');
 // Compact dark-shell glass-front chiller. Back and shelves are visible;
 // glazing is a separate low-alpha batch; stock stays behind the door.
 const cool=(color,x,y,z,w,h,d,layer='solid')=>add(color,x,y,z,w,h,d,'cooler',layer);
 const frame=0x39464b,casework=0x526770,liner=0x52616b;
 cool(metal,0,.058,0,.64,.116,.61);
 cool(casework,0,.175,0,.63,.17,.61);
 for(let i=0;i<5;i++)cool(metal,0,.119+i*.022,.311,.44,.010,.014);
 cool(liner,0,.99,-.294,.61,1.48,.036);
 for(const x of [-.301,.301]){
  cool(casework,x,1.00,0,.037,1.58,.603);
  cool(frame,x,1.00,.305,.044,1.58,.034);
 }
 cool(casework,0,1.81,0,.64,.12,.62);
 cool(0xaad0d0,0,1.789,.315,.56,.056,.015);
 cool(frame,0,1.712,.315,.61,.052,.034);
 cool(frame,0,.266,.315,.61,.04,.026);
 cool(0x92a5a4,.242,1.009,.348,.034,.285,.047);
 cool(0xb2dfeb,0,.99,.325,.56,1.42,.002,'glass');
 cool(0xe4f5f6,-.263,.995,.242,.018,1.377,.014,'light');
 for(let shelf=0;shelf<4;shelf++){
  const y=.32+shelf*.34;
  cool(0x748792,0,y,.012,.562,.025,.515);
  for(let j=0;j<5;j++){
   const x=-.181+j*.090,can=(j+shelf)%3===0,h=can?.105:.167,color=[0x518b78,0xb06450,0x648bb2,0xbc9d51,0xa59a81][(shelf*3+j)%5];
   cool(color,x,y+.015+h/2,.105,can?.066:.061,h,.062);
   cool(0xc7c6ad,x,y+.033+h*.38,.138,.057,.028,.006);
   if(!can)cool(color,x,y+h+.031,.105,.030,.031,.041);
  }
 }
 return out;
}

// Kiosk stock sits behind the outer frame. Shape, fixtures and colours are
// local artwork. A single matrix batch holds the cases and their contents.
export function compactKioskArt(id) {
 const seed=Number(id.slice(-5)),news=id==='node/11129833538'||seed%3===1;
 const shell=[0x387888,0x356259,0x784738,0x345570,0x54636c][seed%5];
 const brass=0xc8ab78,trim=0xe0dcd1,dark=0x253338,parts=[];
 const box=(color,x,y,z,w,h,d,rx=0,layer='solid')=>parts.push({color,x,y,z,w,h,d,rx,layer});
 box(dark,0,.075,0,1.95,.15,1.18);
 box(shell,0,1.13,-.527,1.88,2,.10);
 box(shell,0,.52,.49,1.88,.84,.1);
 for(const side of [-1,1]){
  box(shell,side*.91,1.13,0,.08,2,1.08);
  box(dark,side*.873,1.53,.528,.067,1.22,.079);
  box(trim,side*.873,1.52,.569,.019,1.15,.015);
  box(trim,side*.954,1.56,0,.022,.93,.85);
  box(shell,side*.966,1.55,0,.013,.85,.77);
  for(let j=0;j<4;j++)box(dark,side*.977,1.29+.055*j,0,.016,.026,.51);
 }
 for(let i=-6;i<=6;i++)box(dark,i*.14,.53,.546,.012,.72,.012);
 box(dark,0,1.55,-.417,1.76,1.29,.067);
 const tones=[0xb46d46,0xf0e3c0,0x427996,0xc5ad50,0x888d53,0x923636];
 for(let row=0;row<3;row++){
  const y=.98+row*.325;
  box(trim,0,y,-.215,1.76,.03,.345);
  for(let col=0;col<7;col++){
   const x=(col-3)*.231,number=seed+row*7+col;
   const h=(news?.212:.159)+(number%4)*.017;
   box(tones[number%6],x,y+.015+h/2,-.13,news?.21:.168,h,.121);
   box(trim,x,y+.015+h*.68,-.065,.144,news?.035:.068,.011);
   if(news)box(dark,x,y+.015+h*.4,-.065,.086,.022,.01);
  }
 }
 box(trim,0,.94,.421,2,.064,.47);
 box(brass,0,.931,.66,1.96,.031,.02);
 box(dark,.325,1.49,.562,.048,1.065,.056);
 box(0xb1d4db,-.276,1.5,.534,1.125,1.056,.009,0,'glass');
 box(brass,.248,1.27,.557,.025,.26,.024);
 box(dark,0,2.104,0,2.08,.19,1.34);
 box(trim,0,2.227,-.008,2.12,.072,1.38);
 box(shell,0,2.117,.68,2.03,.146,.025);
 box(0xffe7b6,0,1.993,.362,1.61,.032,.09,0,'light');
 // Shallow striped fabric hood and metal drip channel.
 for(let i=-4;i<=4;i++)box(i%2===0?shell:trim,.217*i,2.106,.605,.218,.035,.381,.255);
 box(dark,0,2.06,.789,1.97,.032,.024);
 return parts;
}

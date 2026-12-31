// Original artwork for two depth layers per trade. The upper eight cells
// sit behind the counter, the lower eight against the shop window. No labels
// or logos, so either face can be mirrored to vary neighbouring premises.
const gradient=id=>'url(#'+id+')';
const steel=gradient('steel'),oak=gradient('wood'),gold=gradient('gold'),ceramic=gradient('ceramic');
const ink='#151e21',warm='#fff3ce',cream='#efdeb8';
const rect=(x,y,w,h,fill,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const oval=(x,y,w,h,fill)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}"/>`;
const path=(d,fill)=>`<path d="${d}" fill="${fill}"/>`;
const stroke=(d,color,width)=>`<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
const at=(x,y,art,scale=1,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${art}</g>`;
const series=(count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('');
const fade=(id,colors,vertical=false)=>`<linearGradient id="${id}" x2="${vertical?0:1}" y2="${vertical?1:0}">`+
 colors.map((color,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')+'</linearGradient>';
const definitions=[
 '<clipPath id="tile"><rect width="240" height="240"/></clipPath>',
 fade('steel',['#57605c','#ecefe8','#969d99','#66675e','#d6dfda','#767e7e']),
 fade('ceramic',['#b7aa93','#f7f6e8','#fffbf5','#decfb7','#a09a94']),
 fade('gold',['#65411e','#f9df9e','#b48449','#805533','#e3bc70']),
 fade('wood',['#b16c3b','#9c643a','#ae7746','#613923'],true),
 fade('leather',['#331d1b','#935445','#753828','#411d18'],true),
 fade('glass',['#bdd8cf','#5d797b','#263c47','#5d7b83'],true),
 fade('shade',['#060f15','#354142','#172224'],true),
 fade('bread',['#673315','#cc6f26','#ffe19a','#d78d39','#a74f1d','#6e3311']),
 fade('crust',['#88502a','#f7d593','#d3a468','#9f5829','#582a0f']),
 '<radialGradient id="shadeFoot"><stop stop-color="#110e0d" stop-opacity=".87"/><stop offset="1" stop-color="#241d19" stop-opacity="0"/></radialGradient>',
 fade('shelf',['#c4ded6','#767c75','#3f4543'],true),
 ...['#cb382a','#ed9622','#75a22c','#713967','#d8ba4a'].map((tone,i)=>
  `<radialGradient id="fruit${i}" cx=".32" cy=".25" r=".76"><stop stop-color="#fff7c7"/><stop stop-color="${tone}" offset=".3"/><stop stop-color="${tone}" offset=".62"/><stop stop-color="#492c24" offset="1"/></radialGradient>`),
 '<radialGradient id="glow"><stop stop-color="#fff1b6" stop-opacity=".65"/><stop offset="1" stop-color="#ffac42" stop-opacity="0"/></radialGradient>'
].join('');

const colours=['#a73328','#225653','#d29337','#ecead9','#4a2c39','#a6b561','#258285','#e7cf88'];
const dark=c=>'<g opacity=".32">'+c+'</g>';
function pendant(x,y){
 return oval(x,y+8,43,37,gradient('glow'))+rect(x-1,0,2,y,ink)+rect(x-4,y-18,8,12,gold,2)+
  at(x,y,path('M-17 0 Q-14 -14 0 -14 Q14 -14 17 0Z',gold)+oval(0,0,17,3,warm)+oval(0,1,4,4,'#fff6dc'));
}
function bottle(i){
 const c=['#224938','#592a20','#6c5429','#3d6351','#69331a'][i%5];
 return path('M-8 0V-32Q-8 -36 -3 -39V-53H3V-39Q8 -36 8 -32V0Z',c)+
  rect(-3.5,-54,7,6,i%2?gold:'#922e23')+rect(-7,-28,14,18,i%3?ceramic:gold)+
  rect(-4,-22,8,2,c)+oval(0,-17,2,2,c)+rect(-6,-27,12,1.3,c)+rect(-6,-12,12,1.3,c)+rect(-6,-33,1.4,30,'#eadbb3',1)+rect(-7,-3,14,2,ink);
}
function cup(){
 return stroke('M10 -17 C27 -23 23 -4 9 -5',warm,3)+oval(0,0,19,3,ceramic)+
 path('M-13 -20 H13 Q12 -2 6 -2H-6Q-12 -2 -13 -20Z',ceramic)+oval(0,-20,13,3,warm)+
 oval(0,-20,11,2.1,'#71341c')+oval(1,-20,6,1,'#ce9c61');
}
function counter(top,tone=oak){
 return rect(2,top+4,236,236-top,tone,3)+series(20,i=>rect(4+i*12,top+4,1.6,234-top,'#402817'))+
  rect(0,top,240,10,ink,2)+rect(0,top,240,4,gold,1)+rect(3,top+11,234,2,'#e4b774')+
  dark(rect(2,top+14,236,Math.min(13,226-top),ink));
}
function plant(){
 return series(11,i=>at(0,0,path('M0 0 Q-12 -20 0 -43 Q10 -24 0 0',i%2?'#688950':'#394e2e'),.62+(i%4)*.14,-70+i*14))+
 path('M-16 -3H16L11 23H-11Z',ceramic)+rect(-17,-5,34,5,gold);
}
function coffee(){
 const machine=rect(11,98,141,85,steel,5)+rect(17,101,128,21,'#682d26',4)+
  rect(20,126,123,46,ink,2)+rect(20,165,123,7,steel)+rect(14,90,134,9,steel,2)+
  series(4,i=>at(35+i*31,90,cup(),.65))+
  series(2,i=>at(45+i*62,109,oval(0,2,9,9,steel)+oval(0,2,6,6,warm)+
   stroke('M0 2L4 -1',ink,1.8)+rect(-12,15,24,11,steel)+rect(4,21,25,5,'#966140',2)+at(0,55,cup(),.85)))+
  stroke('M136 125 Q149 137 135 151',steel,3);
 const mill=rect(173,125,42,58,ink,5)+rect(181,113,26,34,steel,4)+
  path('M171 69H217L209 113H179Z',gradient('glass'))+path('M174 78H214L207 110H181Z','#522d1e')+
  series(28,i=>oval(182+i%5*6,80+Math.floor(i/5)*5,3,2,i%3?'#784028':'#2e211c'))+
  rect(168,65,52,6,ink,3)+rect(177,73,3,19,'#dccba6')+rect(187,145,14,18,steel)+rect(179,175,31,4,steel);
 return [pendant(63,37)+pendant(152,49)+machine+mill+counter(181),
  counter(201)+at(51,199,cup())+at(105,199,cup(),.87)+at(193,178,plant(),.98)+
  rect(132,173,23,27,ceramic,3)+rect(131,171,25,5,steel)];
}
function dining(){
 const chairs=series(2,i=>at(22+i*145,0,rect(0,114,51,100,oak,9)+rect(4,118,43,47,gradient('leather'),7)+
    series(5,j=>stroke('M'+(8+j*8)+' 123v36','#bf8e63',1))));
 const glass=path('M-9 -37H9Q12 -15 0 -15Q-12 -15 -9 -37',gradient('glass'))+
  rect(-1,-15,2,14,'#d8ebe4')+oval(0,-1,9,2,steel)+stroke('M-6 -34v9',warm,1.4);
 return [pendant(121,68)+chairs,
  path('M22 170H218L236 240H4Z',gradient('leather'))+rect(61,171,118,69,ceramic)+
  series(2,i=>at(58+i*124,170,oval(0,0,31,5,ceramic)+oval(0,-2,26,3,warm)+oval(0,-5,17,4,'#bb6d31')+
   oval(3,-7,8,3,'#6e8833')+at(-22,-4,glass,.82)+at(13,-5,path('M-10 0L-3 -26L7 0',ceramic))))+
  at(120,150,plant(),.78)+at(96,165,bottle(2),.63)];
}
function bread(){
 const loaf=kind=>oval(1,3,14,34,'#1c1110')+
  path('M-11 22Q-16 -28 -2 -33 Q14 -34 13 18L11 29Q-8 42 -11 22Z',gradient(kind?'bread':'crust'))+
  series(4,i=>at(i%2?-1:1,-20+i*11,
    path('M-7 0 Q-1 -1 9 6 Q-1 6 -7 0Z','#ffe7af')+
    path('M-7 0 Q2 0 9 6 Q3 -3 -7 0Z','#a4612c')));
 const loaves=series(2,row=>at(0,50+72*row,
   series(9,i=>at(18+25*i,i%2*3,loaf((i+row)%3),.87+i%2*.11,-15+6*((i+row)%3)))+
   rect(3,18,234,18,oak,2)+rect(3,35,234,4,'#593120')+
   series(5,i=>rect(9+i*51,24,17,8,warm))));
 const cakes=series(6,i=>at(25+i*38,188,
   rect(-14,-26,28,26,i%2?gradient('bread'):gradient('leather'),3)+
   rect(-14,-14,28,6,'#f6c896')+oval(0,-26,14,5,ceramic)+oval(0,-31,5,5,gradient('fruit0'))));
 return [rect(1,8,238,231,gradient('shade'),4)+loaves,
  counter(189)+cakes+rect(0,145,240,5,steel)+rect(6,145,4,46,steel)+rect(227,145,4,46,steel)+
  dark(path('M91 151H140L113 186H64Z',warm))];
}
function produce(){
 const crate=(i,level)=>{
  const fruit=series(18,j=>at(8+j%6*17+(j%3-1)*1.2,6+Math.floor(j/6)*13+(j%2-1)*2,
   oval(0,0,8.7,8.8,gradient('fruit'+((i+level*2)%5)))+
   path('M-1 -5 Q-3 -10 -7 -8Q-6 -4 -1 -5Z','#446627'),.88+.06*((j+level)%4),-22+(7*j)%50));
  return rect(-5,-7,111,68,oak)+rect(-1,-4,103,52,'#44291c')+fruit+
   rect(-5,37,111,21,oak)+rect(-5,48,111,2,'#583819')+rect(10,40,27,12,warm,1)+
   stroke('M14 44h17 M14 48h10','#423329',1.3);
 };
 return [rect(7,25,226,198,gradient('shade'),3)+
  series(2,j=>series(2,i=>at(11+i*116,27+j*67,crate(i,j)))),
  series(2,i=>at(8+i*119,165,crate(i,2),1.03))+rect(1,228,238,12,oak)];
}
function stock(pharmacy){
 const shelves=series(4,j=>at(0,54+j*45,
  series(12,i=>{
   const n=i+3*j,c=colours[n%colours.length],h=28+((i*3+j*5)%12);
   if(!pharmacy&&(n%3===0||j===2))return at(17+i*18.6,-3,bottle(i),.73);
   return at(9+i*18.6,-h,rect(0,0,17,h,pharmacy?ceramic:c,1)+rect(1,3,15,7,pharmacy?c:cream)+
    rect(1,15,10,2,pharmacy?c:cream)+dark(rect(12,0,4,h,ink))+rect(1,21,6,1,ink)+dark(rect(1,23,9,1,ink)+rect(1,25,8,1,ink)));
  })+rect(2,0,236,5,gradient('shelf'))+rect(3,-2,234,2,warm)));
 const back=rect(2,3,236,224,pharmacy?'#64998d':gradient('shade'),4)+shelves;
 const cross=path('M-9 -25H9V-9H25V9H9V25H-9V9H-25V-9H-9Z','#0f9679');
 const pump=rect(-9,-27,18,27,ceramic,4)+rect(-5,-32,10,6,steel)+rect(-1,-38,3,8,steel)+
  rect(-3,-40,15,3,ink)+rect(-8,-17,16,7,'#2da892');
 const basket=series(5,i=>at(85+i*29,207,bottle(i*3),1.04,i%2?5:-6))+
  path('M53 176H226L212 224H69Z','#a92b20')+rect(50,173,180,7,'#de4c2c',3)+
  series(17,i=>rect(68+i*8.4,183,4,32,'#4b2722',2))+stroke('M62 175L115 141H164L218 175',steel,5);
 return [back,pharmacy?rect(1,175,238,65,ceramic)+rect(1,173,238,6,steel)+
  at(118,208,cross,.85)+at(43,173,pump,1.2)+at(73,173,pump)+at(190,151,plant(),.92)
  :counter(224)+basket];
}
function salon(){
 const mirror=rect(44,7,152,138,gold,44)+rect(49,12,142,128,gradient('glass'),40)+
  dark(path('M64 119L118 17H148L84 129Z M101 125L156 23H167L114 128Z','#cad4cf'))+
  series(2,i=>series(5,j=>oval(33+174*i,31+21*j,5,5,warm)))+
  rect(6,139,228,7,oak)+rect(9,146,222,7,ink);
 const seat=oval(116,225,101,14,gradient('shadeFoot'))+oval(116,227,66,9,steel)+rect(102,181,27,45,steel)+
  rect(53,77,122,84,ink,15)+rect(58,81,112,73,gradient('leather'),12)+
  series(7,i=>rect(63+i*15,89,12,56,gradient('leather'),5))+
  rect(53,146,132,39,ink,11)+rect(54,147,129,31,gradient('leather'),11)+
  series(2,i=>rect(47+i*133,147,9,39,steel)+rect(33+i*131,138,37,13,ink,5))+
  rect(88,56,52,26,gradient('leather'),9)+stroke('M77 183L69 210H157L150 183',steel,5)+rect(66,204,95,11,ink,3);
 const products=series(4,i=>at(18+16*i,138,
   rect(-7,-26,14,26,i%2?ceramic:gradient('glass'),3)+rect(-4,-31,8,6,gold)+
   rect(-5,-19,10,12,i%2?'#317169':cream)+rect(-4,-13,8,1,gold)+rect(-6,-22,1,16,warm),
   i%2?.89:1.18));
 const brush=rect(-2,-25,4,25,oak,2)+rect(-5,-43,10,21,steel,3)+
   series(6,i=>rect(-6,-42+i*3,12,1,ink));
 const tools=series(4,i=>at(203,130,brush,.7+.07*i,-26+14*i))+
   rect(180,119,42,20,steel,4)+rect(181,121,40,4,gold);
 const seams=rect(61,149,114,2,'#ae775d',1)+rect(65,173,110,2,'#533533',1)+
   series(7,i=>oval(69+i*15,100,1.5,1.5,ink)+oval(69+i*15,131,1.5,1.5,ink))+
   series(2,i=>rect(35+i*131,140,33,3,'#4d5656',2));
 return [mirror+products+tools,seat+seams];
}
function bar(){
 const rack=rect(7,17,226,211,gradient('shade'),6)+
 series(2,j=>at(0,84+j*67,series(10,i=>at(22+i*22,-4,bottle(i+j),.83+(i%3)*.12))+
   rect(6,0,228,7,oak)+rect(9,-3,222,3,warm)));
 const tap=rect(-7,-58,14,60,gold,3)+oval(0,-58,10,10,gold)+oval(0,-58,7,7,'#8b412d')+
  stroke('M7 -51h11v12',steel,5)+rect(-2,-72,4,11,gold)+rect(-5,-88,10,21,ink,4);
 return [rack,counter(190)+series(3,i=>at(47+i*37,189,tap,.93))+
   series(3,i=>at(172+i*19,189,path('M-10 -28H10L7 0H-7Z',ceramic)+rect(-7,-22,14,20,'#cb8024',2)))];
}

// Secondary atlas for apparel, electronics and specialty shops. The same
// glass shader sees two different depths, never text mirrored on products.
const retailDefs=[
  fade('suede',['#291c1c','#965442','#b16e48','#63382e','#401f1e']),
  fade('linen',['#74624e','#d3c19f','#fff8e2','#bfa990','#fff1d9','#ac8b6f']),
  fade('silk',['#251b27','#7b243d','#b14754','#631b2e','#a9344e','#3b1726']),
  fade('denim',['#122631','#426477','#223347','#627e90','#1c2c3b']),
  fade('slate',['#090e17','#303848','#1e2431','#101522']),
  fade('plinth',['#fcf6e4','#e0cfb0','#8f7d68'],true),
  fade('twilight',['#111c4d','#1c7387','#f5aa70','#992f50'],true),
  fade('camera',['#303b41','#070c13','#1c396b','#183c40'],true),
  fade('velvet',['#0b161c','#375554','#223a35','#142021']),
  fade('blush',['#7e4638','#c77b6a','#ffe6bf','#c0806f','#905041']),
  fade('rose',['#64152f','#b82646','#ea6582','#9e2142']),
  fade('leaf',['#183e26','#549170','#213e25','#4a6850']),
  fade('marble',['#897661','#dfd5c4','#ddd7c8','#b5aea5','#ccc9c0']),
  fade('led',['#789694','#faf9e6','#9faba6'],true),
  '<radialGradient id="storeLamp"><stop stop-color="#fff8d0" stop-opacity=".38"/><stop offset="1" stop-color="#ffda87" stop-opacity="0"/></radialGradient>'
].join('');
const cloth=i=>gradient(['denim','linen','silk','suede','slate'][i%5]);
const shade=gradient('shade'),glint=gradient('led');
const shadow=(x,y,rx,ry)=>oval(x,y,rx,ry,gradient('shadeFoot'));
const plinth=(x,y,w,h,fill=gradient('plinth'))=>
 shadow(x+w/2,y+h,w*.62,9)+rect(x,y,w,h,fill,1)+rect(x,y,w,3,glint)+
 dark(rect(x,y+3,w,3,ink)+rect(x+w-4,y+4,4,h-5,ink))+
 rect(x+2,y+h-5,w-4,1,gold)+rect(x,y+h-4,w,4,ink);
function lightBox(tone=shade){
 return shadow(120,232,117,9)+rect(5,9,230,229,tone,4)+rect(5,9,230,7,steel,2)+
  series(2,i=>rect(5+i*226,10,4,225,gold)+rect(14+103*i,16,106,3,warm)+
    oval(63+i*115,26,80,58,gradient('storeLamp')))+rect(5,229,230,10,ink);
}
function fashion(){
 const hanging=i=>{
  const jacket=path('M-7 17L-20 22Q-24 25 -24 55L-25 87L-18 89L-15 58L-15 96Q0 100 15 96L15 56L19 88L25 86L23 36Q23 23 18 22L7 17Z',cloth(i));
  return stroke('M-4 -1C-3 -7 5 -6 5 0Q5 3 0 6V14L-16 23H16L0 14',gold,1.8)+
    jacket+dark(path('M-15 36L-16 77L-12 72ZM15 36L12 71L15 81Z',ink))+
    path('M-7 17L0 40L7 17Z',cream)+path('M-8 14L-13 27L-7 26L-9 31L0 43L9 31L7 26L13 27L8 14L0 38Z',cloth(i+2))+
    stroke('M0 43V94 M-14 69L-5 67 M5 67L14 69',ink,.9)+series(4,j=>oval(2,49+10*j,1.5,1.5,gold));
 };
 // Wrap dress on a brass tailor's form with draped seams and a tied sash.
 const dress=shadow(0,211,54,8)+oval(0,211,33,5,gold)+rect(-2,143,4,67,gold)+
  oval(0,6,6,6,gold)+rect(-6,10,12,16,gradient('linen'),2)+
  path('M-8 19L-26 26Q-32 28 -35 53L-25 56L-19 43Q-15 71 -21 85L-42 172Q-5 186 42 171L20 84Q15 67 20 43L25 56L35 53Q32 26 26 26L8 19L0 43Z',gradient('silk'))+
  path('M-8 19L8 19L0 44Z',gradient('linen'))+
  dark(path('M-16 23L1 50L-16 64L-4 46Z M-13 80L-31 175L-16 176Z M0 81L-5 179L3 179Z M12 79L19 174L32 172Z',ink))+
  stroke('M13 22Q5 47 -16 61 M-7 20L-1 40 M-38 168Q-3 178 38 168',cream,.9)+
  path('M-18 68Q0 73 18 68V75Q1 80 -18 75Z',gold)+
  path('M9 73L22 106L18 111Z M11 71L8 103L13 107Z',gradient('suede'))+oval(10,73,4,4,gold);
 const folded=series(5,i=>rect(0,-8-i*9,62,9,cloth(i),4)+dark(rect(4,-3-i*9,56,1,ink)));
 return [pendant(119,15)+rect(9,18,222,4,gold)+series(2,i=>rect(11+i*214,15,4,208,gold))+
   series(5,i=>at(37+41*i,21,hanging(i),.94))+
   series(3,i=>at(24+i*65,191,folded,.99))+plinth(10,191,220,43,gradient('slate')),
   at(76,12,dress)+plinth(135,197,90,38,gradient('marble'))+at(146,197,folded)+
   at(176,149,stroke('M-15 -26Q-15 -64 0 -64Q15 -64 15 -26',gradient('suede'),4)+
    path('M-25 -37H25L32 0H-32Z',gradient('suede'))+rect(-26,-31,52,14,gradient('leather'),3)+rect(-5,-22,10,9,gold,1))];
}
function footwear(){
 const trainer=i=>shadow(37,0,45,4)+
  path('M1 -3L3 -27Q4 -33 10 -29Q18 -21 23 -29L27 -34L32 -33Q44 -18 61 -16Q77 -13 76 -4L73 0H4Z',cloth(i))+
  path('M1 -10Q52 -5 76 -10V-5Q69 2 2 0Z',ceramic)+stroke('M4 -4Q46 -1 72 -6',ink,1.2)+
  path('M3 -15L7 -24L25 -16L18 -9L4 -10ZM49 -10Q49 -21 58 -17L71 -14L73 -10Z',cloth(i+1))+
  stroke('M9 -26Q17 -18 24 -26L29 -31M24 -20L31 -26M30 -18L37 -23M37 -16L43 -21M44 -15L49 -19',warm,1.6)+
  series(6,j=>oval(32+j*3,-12, .7,.7,ink));
 const boot=shadow(24,1,31,4)+path('M2 -10L3 -55H27L25 -32Q29 -17 46 -14Q55 -12 52 -4L27 -2L15 -10H11V-1H1Z',gradient('leather'))+
  rect(12,-40,14,4,gradient('suede'))+rect(11,-42,7,7,gold,1)+rect(13,-40,3,3,ink)+
  stroke('M3 -52L26 -52 M5 -46V-15Q18 -15 31 -7',gold,1.3)+rect(1,-5,10,6,ink)+rect(26,-5,27,5,ink,2);
 return [lightBox()+
  series(3,j=>at(0,65+j*48,series(2,i=>at(28+108*i,0,trainer(i+2*j),.96))+
    rect(12,0,216,5,steel)+rect(21,5,198,2,warm))),
  plinth(17,199,211,38,gradient('marble'))+plinth(28,176,72,27,gradient('suede'))+
  at(36,175,boot,1.04)+at(116,199,trainer(0),1.34)+rect(148,204,34,12,cream)+rect(151,208,24,1,ink)];
}
function screen(x,y,w,h,i){
 const back=i%2?gradient('twilight'):gradient('camera');
 const landscape=rect(x,y,w,h,back,2)+oval(x+w*.72,y+h*.35,w*.094,w*.094,warm)+
  at(x,y+h,path('M0 0V-'+h*.37+'L'+w*.34+' -'+h*.57+'L'+w*.65+' -'+h*.23+'L'+w+' -'+h*.48+'V0Z',i%2?'#40476b':'#267273')+
   path('M0 0V-'+h*.15+'L'+w*.55+' -'+h*.38+'L'+w+' -'+h*.16+'V0Z',i%2?'#231e38':'#17203c'));
 // A tiny stylised dusk skyline on the larger screens.
 const skyline=w>100?series(13,j=>{
   const bh=h*(.07+.024*((j*5)%11)),bw=w*.052;
   const frame=rect(0,-bh,bw,bh,'#121927');
   const lights=series(4,k=>rect(k%2*bw*.37+1,-bh+2+Math.floor(k/2)*2.6,bw*.21,1,i?cream:'#b5e4dd'));
   return at(x+w*(.032+.07*j),y+h,frame+(bh>8?lights:''));
 }):'';
 return landscape+skyline+dark(at(x,y,path('M0 0H'+w*.47+'L0 '+h*.77+'Z','#a7b4bf')));
}
function phones(){
 const handset=i=>rect(0,0,24,47,steel,4)+rect(1,1,22,45,ink,3)+
  screen(2,2,20,42,i)+rect(9,2,6,2,ink,1)+rect(9,41,6,1,warm,1);
 const stand=i=>shadow(12,53,20,4)+rect(-2,50,28,4,steel,1)+rect(7,41,10,11,steel,2)+
  handset(i)+rect(2,38,20,9,cream,1)+rect(5,40,14,1,ink)+rect(5,43,8,1,ink);
 const caseBack=i=>rect(0,0,20,38,cloth(i),3)+rect(2,2,10,12,ink,2)+
  series(3,j=>oval(5+(j===1?4:0),5+j*3,2.2,2.2,steel)+oval(5+(j===1?4:0),5+j*3,1.4,1.4,ink))+
  dark(stroke('M4 17V34',cream,1));
 return [lightBox(gradient('slate'))+series(3,j=>at(0,j*54+26,
   series(7,i=>at(20+i*29,0,rect(-1,-6,22,4,glint,2)+caseBack(i+2*j)))+
    rect(13,39,214,3,warm)+rect(13,42,214,3,steel))),
  plinth(5,177,230,60,gradient('slate'))+rect(7,184,226,3,'#65c8d6')+
  series(4,i=>at(28+i*50,119,stand(i),1.08))+
  rect(7,218,226,7,steel)+series(4,i=>rect(23+i*50,195,36,9,cream,2)+rect(29+i*50,198,23,2,ink))];
}
function electronics(){
 const monitor=shadow(0,0,72,6)+rect(-14,-41,28,39,steel)+rect(-32,-3,64,5,steel,2)+
  rect(-102,-116,204,105,ink,5)+screen(-98,-112,196,94,1)+oval(0,-14,2,2,'#8dd6cf');
 const speaker=rect(0,-55,28,55,gradient('slate'),3)+
  series(2,i=>oval(14,-14-27*i,11,11,steel)+oval(14,-14-27*i,10,10,ink)+oval(14,-14-27*i,5,5,gradient('camera')));
 const laptop=rect(0,-68,109,65,steel,4)+rect(1,-67,107,63,ink,4)+screen(4,-64,101,57,0)+
  path('M0 -5H109L120 2H-11Z',steel)+rect(-10,1,129,4,steel,2)+rect(47,1,15,2,ink,1);
 const headphones=rect(-3,-61,6,61,steel)+rect(-16,-4,32,5,steel,2)+
  stroke('M-20 -18V-43Q-18 -65 0 -65Q18 -65 20 -43V-17',ink,7)+
  series(2,i=>at(i?18:-18,-22,rect(-7,-14,14,28,gradient('slate'),6)+rect(-5,-10,10,20,steel,3),1,i?-9:9));
 return [plinth(9,132,222,96,gradient('slate'))+at(120,130,monitor,.93)+
  series(2,i=>at(9+i*201,130,speaker,.82))+rect(12,138,216,3,'#b2e4e6'),
  plinth(8,185,224,51,gradient('marble'))+at(31,181,laptop)+at(187,185,headphones,1.1)];
}
function florist(){
 const rose=(x,y,i)=>{
  const petals=gradient(i%3===0?'rose':i%3===1?'blush':'linen');
  return oval(x,y,9,8,petals)+at(x,y,
   path('M-10 -5Q-7 6 5 7Q-8 12 -10 -5M9 -6Q0 7 -6 -4Q-8 12 9 3Z',petals)+
   stroke('M-6 -3Q1 5 5 -4Q-2 -6 -2 -2Q2 -1 2 -3',warm,.65),1,17*i);
 };
 const bunch=(h,n,vase)=>{
  const evergreen=series(9,i=>at(0,-41,path('M0 0Q-21 -30 0 -'+(h-33)+'Q12 -23 0 0',gradient('leaf')),
    .91+.05*(i%4),-43+i*11));
  const flowers=series(11,i=>{
    const x=-27+(i%4)*17+(i>7?9:0);
    const y=-h+Math.floor(i/4)*13+(i%3===1?-6:0)+Math.abs(x)*.32;
    return rose(x,y,i+n);
  });
  return shadow(0,0,34,4)+evergreen+flowers+
   path('M-21 -46H21L16 0H-16Z',vase)+oval(0,-44,22,4,vase)+
   stroke('M-16 -40L-12 -6',warm,1.4)+dark(rect(-16,-9,32,7,ink));
 };
 return [rect(6,85,4,151,gold)+rect(228,85,4,151,gold)+
   series(2,j=>at(0,97+j*87,series(3,i=>at(45+76*i,0,bunch(99-j*3,i+j,gradient('velvet')),.78))+
    rect(3,0,233,6,oak)+rect(4,0,232,2,gold))),
   plinth(24,211,193,25,gradient('marble'))+at(76,211,bunch(109,3,ceramic),1.11)+at(165,211,bunch(87,2,gold),.97)];
}
function beauty(){
 const scent=i=>{
  const finish=gradient(['blush','linen','glass','rose'][i%4]);
  return shadow(0,0,17,3)+rect(-7,-40,14,10,gold,1)+rect(-4,-32,8,8,steel)+
   rect(-13,-28,26,28,finish,i%2?3:9)+rect(-8,-20,16,14,cream,1)+
   oval(0,-15,3,3,gold)+rect(-5,-11,10,1,ink)+rect(-11,-22,1,14,warm)+rect(-9,-2,18,1,gold);
 };
 const brush=i=>rect(-2,-31,4,31,ink,2)+rect(-3,-39,6,11,steel)+
  path(i%2?'M-3 -39Q-13 -55 0 -56Q12 -55 3 -39Z':'M-3 -39L-7 -55L6 -52L3 -39Z',gradient('suede'));
 const vanity=oval(0,-56,39,6,gradient('shadeFoot'))+
  oval(0,-51,37,37,gold)+oval(0,-51,33,33,gradient('glass'))+
  dark(path('M-18 -29L5 -78L22 -70L2 -22Z',warm))+
  oval(0,-11,41,11,gold)+oval(0,-12,37,9,ink)+series(6,i=>oval(-26+i*10,-13,5,6,cloth(i+1)));
 return [lightBox(gradient('blush'))+series(3,j=>at(0,64+j*48,
   series(6,i=>at(34+i*35,0,scent(i+3*j),.86+.09*(i%3)))+
   rect(13,0,214,5,gold)+rect(16,5,208,2,warm)))+
   rect(12,170,216,61,gradient('marble')),
   plinth(8,193,224,43,gradient('marble'))+rect(8,197,224,5,gold)+
   at(61,193,vanity)+series(3,i=>at(121+i*13,193,
    rect(-6,-22,12,22,ink,2)+rect(-5,-35,10,16,gold,1)+path('M-4 -34V-46L4 -50V-34Z',cloth(i+2))))+
   series(6,i=>at(192,166,brush(i),.82+(i%3)*.1,-25+i*10))+
   rect(173,158,38,35,gold,4)+rect(173,161,38,3,warm)];
}
function bookshop(career=false){
 const colours=['#273d58','#843b29','#836837','#2e604a','#b9a67e','#674757','#c99964','#23434b','#963541'];
 const row=j=>series(20,i=>{
   const n=i+j*17,h=career?27+(n*11+j*3)%16:31+((n*7+j*13)%14);
   const spine=rect(0,-h,10,h,colours[career?(n*7+i*i+j)%9:(n*i+2*i+j)%9],1)+
     (career?rect(0,-h,10,h,gradient('binding'),1):dark(rect(7,-h,2,h,ink)))+
     rect(1,-h+3,7,1.4,gold)+rect(2,-h+6,4,1,cream)+
     (i%2?stroke('M4 -10V-22',cream,.8):oval(4,-14,2,3,gold))+rect(1,-4,7,1,cream);
   return at(14+10.5*i,0,spine,1,i<18?0:9);
 });
 if(career)return readingWindow(row);
 const volume=(i,title)=>{
  const cover=i===1?gradient('slate'):i?gradient('suede'):gradient('velvet');
  return rect(0,0,52,74,cover,1)+rect(0,2,3,70,ink,1)+rect(4,1,1,72,gold)+
   rect(10,9,36,1,gold)+rect(12,14,33,3,cream)+rect(13,20,30,1,cream)+
   oval(28,42,13,13,i===1?gold:ceramic)+
   path(title?'M9 55L23 40L29 48L32 45L47 55Z':'M23 53L26 36H31L34 53ZM18 34L28 25L38 34Z',ink)+
   rect(14,63,29,1.4,cream)+rect(7,69,42,2,gold);
 };
 const stack=series(4,j=>rect(0,-10-j*10,76,10,colours[j*2+1],2)+rect(4,-9-j*10,69,7,ceramic));
 return [lightBox(gradient('suede'))+series(4,j=>at(0,65+j*50,row(j)+
   rect(10,0,220,6,oak)+rect(10,0,220,1,gold)+dark(rect(12,6,216,3,ink)))),
   plinth(8,206,224,32,gradient('suede'))+at(17,206,stack)+at(26,105,volume(0,true),.84,-6)+
   at(99,127,volume(1,false),1.07,2)+at(161,137,volume(2,true),.95,-3)];
}
// Original dust jackets, without tenant names, real titles or lettering
// that would read backwards in mirrored windows. Bake the relief once at
// atlas creation, including on battery mode. Nothing runs per frame.
function readingWindow(row){
 const defs='<defs>'+
  '<linearGradient id="binding"><stop stop-opacity=".61"/><stop offset=".22" stop-color="#fbdcaf" stop-opacity=".24"/><stop offset=".49" stop-opacity="0"/><stop offset="1" stop-opacity=".74"/></linearGradient>'+
  '<linearGradient id="shelfWash" x2="0" y2="1"><stop stop-color="#ffe9a1" stop-opacity=".63"/><stop offset=".5" stop-color="#ffc979" stop-opacity=".08"/><stop offset="1" stop-opacity=".54"/></linearGradient>'+
  fade('bookcase',['#221810','#67412d','#623521','#321d15'],true)+
  fade('paper',['#a57c58','#fbebc4','#efe3c3','#b68c61'],true)+'</defs>';
 const rear=rect(5,9,230,229,gradient('bookcase'),3)+
  series(4,j=>at(0,65+j*50,
    rect(10,-46,220,46,'#211613')+row(j)+rect(10,-45,220,45,gradient('shelfWash'))+
    rect(10,0,220,6,oak)+rect(10,0,220,1,gold)+rect(14,-47,212,2,warm)))+
  series(2,i=>rect(5+225*i,11,5,217,gradient('binding')))+rect(5,9,230,5,oak);
 const jackets=[
  // Dajti at sunset.
  oval(31,29,9,9,warm)+path('M6 48L14 35L18 37L26 28L35 42L40 38L50 46V56H6Z','#b98253')+
   path('M6 44L13 48L17 43L24 50L32 39L38 44L50 34V56H6Z',ink),
  // A clock tower.
  oval(28,37,18,18,gradient('twilight'))+
   path('M21 56V34H19L28 20L37 34H35V56Z','#e3bd82')+rect(31,34,4,22,'#9b6240')+
   rect(20,33,16,2,ink)+oval(27,40,4,4,ink)+stroke('M27 37V40L29 41',warm,1),
  // A stone arch over water.
  oval(30,34,14,14,gradient('twilight'))+
   path('M6 47L10 38Q27 29 50 38V47H41C38 34 19 34 16 47Z',cream)+
   stroke('M9 50H36M42 50H47M18 53H44',gold,1.4)
 ];
 const volume=(i,x,base,s)=>{
  // Use the lower edge as the origin. The left-hand book from the
  // original cell must rest on the stack rather than hover above it.
  const cover=gradient(['velvet','slate','silk'][i]);
  return at(x,base,shadow(28,1,35,4)+rect(0,-74,57,74,ink,2)+
    path('M50 -73L57 -71V-2L50 -1Z',gradient('paper'))+
    rect(0,-74,52,74,cover,1)+rect(0,-74,6,74,gradient('binding'))+
    rect(6,-74,1,74,gold)+at(0,-74,
      stroke('M10 5H48V69H10Z',gold,.8)+rect(15,10,28,2,cream)+rect(20,14,18,1,gold)+
      jackets[i]+rect(14,61,30,1.6,gold)+rect(22,65,14,1,cream))+
    rect(2,-8,48,8,gradient('shelfWash')),s);
 };
 const stack=series(4,j=>at(15+[0,5,1,4][j],206-j*10,
   rect(0,-10,73,10,['#374e55','#7f382b','#865829','#344039'][j],2)+
   rect(4,-9,68,7,gradient('paper'))+dark(stroke('M9 -6H65M16 -4H61','#8d7354',.7))));
 const front=plinth(8,206,224,32,gradient('bookcase'))+
   series(3,i=>at(14+i*72,214,rect(0,0,67,16,ink,1)+rect(1,1,65,14,oak,1)+
     rect(24,3,19,8,gold,1)+rect(26,5,15,4,cream)))+
   shadow(54,206,50,5)+stack+path('M63 189H70V214L66 210L63 214Z','#a6281d')+
   volume(0,30,166,.84)+volume(1,96,206,1.05)+volume(2,160,206,.96);
 return [defs+rear,front];
}
function jewelry(){
 const necklace=i=>{
   const gem=i%2?gradient('glass'):gradient('rose');
   return shadow(0,1,45,6)+rect(-15,-86,30,25,gradient('velvet'),4)+
    path('M-13 -80Q-14 -71 -37 -64Q-41 -54 -33 -37L-19 -6H19L33 -37Q41 -54 37 -64Q14 -71 13 -80Z',gradient('velvet'))+
    rect(-22,-8,44,8,gold,2)+series(3,j=>stroke('M-24 -69Q0 '+(-12+j*7)+' 24 -69',gold,1.5))+
    path('M0 -35L7 -29L0 -19L-7 -29Z',gold)+path('M0 -32L4 -28L0 -23L-4 -28Z',gem)+oval(-2,-29,1.2,1.2,warm);
 };
 const bracelet=rect(-7,-58,14,58,gold,5)+series(8,i=>rect(-6,-55+i*7,12,1.5,ink))+
   oval(0,-32,16,16,steel)+oval(0,-32,13,13,ink)+
   series(12,j=>at(0,-32,rect(-.6,-12,1.2,3,gold),1,j*30))+
   stroke('M-5 -34L0 -32L7 -38',warm,1.1);
 return [lightBox(gradient('slate'))+series(3,i=>at(46+i*74,98,necklace(i),.8))+
    rect(9,99,222,6,gold)+rect(12,105,216,2,warm)+
    series(5,i=>at(35+i*42,165,bracelet,.78))+rect(10,165,220,6,steel),
  plinth(10,196,220,40,gradient('velvet'))+rect(10,199,220,4,gold)+
   at(77,196,necklace(1),1.18)+at(171,196,bracelet,1.28)+
   series(2,i=>at(24+110*i,188,rect(0,0,42,8,cream)+rect(4,3,28,1,ink)))];
}

// Yield one pair at a time so slower phones can share the work between
// frames. Build each trade only once, placing its counter two rows below.
// Local trades. A metre-wide foreground on a different depth plane from
// the stock means the window contents shift as the viewer walks past.
const glow=gradient('glow'),glass=gradient('glass');
const ring=(x,y,r,c,w)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"/>';
const radial=(n,art)=>series(n,i=>at(0,0,art,1,i*360/n));
function cycles(){
 const wheel=ring(0,0,36,ink,6)+ring(0,0,33,steel,2)+
   radial(20,stroke('M-2 -1L4 -33','#adb8b8',.86))+oval(0,0,4,4,steel);
 const rim=ring(0,0,25,ink,7)+ring(0,0,25,steel,1)+stroke('M-13 23L-4 26',cream,3);
 const frame='M48 181L90 123L111 183L48 181M90 123L169 115L111 183M167 109L190 181';
 const drive=ring(112,183,10,steel,4)+ring(48,181,7,ink,2)+
   stroke('M49 174L112 172M49 188L112 194M112 183L98 166',steel,2)+stroke('M91 166H104',ink,4);
 const bike=shadow(118,220,113,8)+at(48,181,wheel)+at(190,181,wheel)+
   stroke('M171 118L165 96L183 93M96 142L83 102',steel,5)+
   stroke(frame,ink,7)+stroke(frame,'#e64f2d',4)+stroke('M109 125L152 120',warm,2)+
   path('M68 101Q68 94 78 96L105 101Q103 105 80 108Z',ink)+
   stroke('M181 93Q203 99 185 109',ink,5)+stroke('M172 96Q143 80 148 116',ink,1.2)+drive;
 return [lightBox(gradient('denim'))+series(4,i=>rect(15,36+i*46,207,2,ink))+
   series(3,i=>at(50+i*69,61,rim)+rect(47+i*69,26,6,14,gold))+
   plinth(12,156,216,80,oak),plinth(5,221,230,17)+bike];
}
function hardware(){
 const rack=lightBox(oak)+rect(14,23,212,149,shade)+
   series(12,j=>stroke('M22 '+(30+11*j)+'h196','#686f68',1));
 const wrench=oval(0,11,10,10,steel)+rect(-4,0,8,12,ink)+rect(-4,16,8,48,steel,3)+
   ring(0,65,5,steel,3)+rect(-2,24,4,30,'#676762',1);
 const kit=t=>rect(12,18,86,48,t,6)+rect(12,40,86,5,ink)+
   stroke('M38 18V7H71V18',ink,7)+series(2,j=>rect(24+48*j,36,12,12,steel,2))+
   rect(44,24,21,8,cream);
 return [rack+series(5,i=>at(34+26*i,36,wrench,1-.1*i))+
   series(3,i=>rect(164+i*20,33,6,43,steel)+rect(160+i*20,71,14,38,colours[i],4))+
   plinth(8,119,224,116,steel),shadow(120,227,120,9)+at(7,155,kit('#d98215'))+
   at(108,156,kit('#157278'))+at(62,90,kit('#ad2e19'))+plinth(7,222,226,15,shade)];
}
function washer(tone){
 return rect(0,2,96,110,ink,4)+rect(2,0,92,107,tone,5)+
   rect(6,7,84,16,shade,1)+oval(46,15,7,7,steel)+rect(58,10,26,9,glass)+
   series(4,i=>rect(61+6*i,12,3,4,'#85ddeb'))+rect(10,10,22,6,ceramic,2)+
   oval(48,63,35,35,steel)+ring(48,63,29,ink,5)+oval(48,63,27,27,glass)+
   path('M26 63Q42 70 68 56Q72 75 50 84Q34 84 26 63Z','#34494e')+
   stroke('M28 59Q31 44 47 42','#bdcfcc',4)+rect(78,54,6,18,ceramic,3);
}
function appliances(){
 const fridge=t=>rect(0,0,86,202,t,5)+rect(0,124,86,5,shade)+rect(5,0,2,202,steel)+
   rect(12,32,19,41,glass,2)+rect(14,40,15,1,glint)+rect(60,10,18,6,glint)+
   rect(11,81,7,35,steel,3)+rect(11,138,7,33,steel,3)+rect(0,198,86,6,ink);
 return [lightBox()+at(19,27,fridge(steel))+at(127,27,fridge(ceramic)),
   plinth(15,220,210,18,shade)+at(25,107,washer(ceramic))+
   rect(130,166,72,54,steel,3)+rect(133,170,52,44,shade)+rect(135,173,45,38,glass)+
   series(2,i=>oval(193,180+i*20,6,6,ceramic))+rect(177,176,5,32,steel)];
}
function laundry(){
 const stack=i=>series(5,j=>rect(2+j%2*3,-8*j,56,8,cloth((i+j)%4),4)+
   stroke('M7 '+(3-j*8)+'h41',cream,.85));
 const row=series(2,i=>at(23+102*i,0,washer(i?ceramic:steel),.96));
 return [lightBox(gradient('denim'))+at(0,20,row)+at(0,127,row),
   plinth(9,199,222,39,oak)+series(3,i=>at(21+i*68,192,stack(i)))];
}
function paint(){
 const can=i=>rect(0,0,49,50,ceramic,2)+oval(24,0,24,4,steel)+oval(24,-1,21,2,shade)+
   rect(2,7,45,34,colours[i%8])+path('M2 8H47V23Q19 18 2 38Z',cream)+
   stroke('M0 8Q24 43 48 8',ink,1)+rect(1,46,47,4,steel,1);
 return [lightBox()+series(12,i=>at(23+(i%4)*50,29+54*Math.floor(i/4),can(i+2),.94))+
   series(3,i=>rect(12,76+i*54,216,5,steel)),plinth(7,212,226,25,oak)+
   series(3,i=>at(27+i*63,149,can([0,2,6][i]),1.24))+at(88,84,can(1),1.24)];
}
function lighting(){
 const shadeLamp=(x,y,r,tone)=>rect(x-1,0,2,y,ink)+oval(x,y,2*r,2*r,glow)+
   rect(x-4,y-r,8,r,gold)+at(x,y,path('M-21 0L-12 -15H12L21 0Z',tone)+
   oval(0,0,21,4,warm)+oval(0,2,6,5,'#fffbe2'),r/21);
 const lamp=tone=>shadow(0,0,37,7)+oval(0,-3,27,6,gold)+rect(-3,-68,6,65,gold)+
   oval(0,-37,18,26,tone)+oval(0,-61,55,58,glow)+
   path('M-31 -59L-21 -98H21L31 -59Z',gradient('linen'))+
   oval(0,-59,31,4,warm)+oval(0,-59,28,2,'#fffbe2');
 return [lightBox(gradient('velvet'))+shadeLamp(46,69,30,gold)+shadeLamp(119,102,38,ceramic)+
   shadeLamp(196,63,24,gold),plinth(7,213,226,24,shade)+at(64,211,lamp(gradient('rose')),1.22)+at(163,211,lamp(gold),.94)];
}
function homewares(){
 const jug=t=>path('M-9 -64H9V-44Q35 -20 13 0H-13Q-35 -20 -9 -44Z',t)+
   oval(0,-64,10,3,gold)+stroke('M-16 -12H16',gold,3);
 const pan=t=>stroke('M10 -23L45 -37',ink,7)+
   path('M-30 -29H30Q29 0 20 0H-20Q-29 0 -30 -29Z',t)+oval(0,-29,30,6,steel)+
   oval(0,-34,7,5,ink);
 return [lightBox(oak)+series(2,j=>rect(10,100+82*j,220,6,steel)+
   series(4,i=>at(40+i*52,99+82*j,jug(i%2?ceramic:gradient('denim')),i%2?1.12:.82))),
   plinth(7,205,226,32)+at(60,204,pan(steel),1.41)+at(162,204,pan(gradient('rose')),1.1)+at(161,162,pan(steel),.83)];
}
function sports(){
 const rack=series(3,j=>rect(13,72+47*j,214,6,steel)+series(4,i=>at(40+i*52,52+47*j,
   rect(-21,-4,42,8,steel)+series(2,k=>rect(-22+k*33,-14,11,29,ink,2)+rect(-19+k*34,-13,3,27,colours[j])))));
 const ball=oval(0,0,32,32,gradient('fruit1'))+ring(0,0,31,ink,1)+
   stroke('M-32 0H32M0 -32V32M-22 -22Q-5 0 -22 22M22 -22Q5 0 22 22',ink,2);
 return [lightBox()+rack,plinth(6,220,228,16,shade)+at(48,185,ball,1.08,28)+
   series(3,i=>rect(99+37*i,113-i%2*17,33,107+i%2*17,cloth(i),8)+
   oval(115+37*i,114-i%2*17,16,6,colours[i])+oval(115+37*i,114-i%2*17,8,4,ink)+
   rect(99+37*i,164,33,13,ink)+rect(104+37*i,167,22,3,cream))];
}

// Two separately projected planes per trade. All artwork is unbranded
// and reversible, including the travel posters and property cards.
function spectacles(tint,frame,round){
 const lens=round?'M-11 -5Q-15 11 0 10Q13 10 11 -5Q5 -11 -11 -5Z':
   'M-13 -7L12 -7L10 4Q9 8 1 8L-7 7Q-11 6 -13 -7Z';
 return stroke('M-29 -6H-25M-5 -3Q0 -7 5 -3M25 -6H29',frame,3)+
  series(2,i=>at(i?14:-14,0,path(lens,tint)+stroke(lens,frame,2.1)+
   stroke('M-7 1L-3 -4M-3 3L3 -3','#dae8da',1)));
}
function eyewear(){
 const shelves=lightBox(gradient('marble'))+
  series(3,i=>rect(44+i*76,24,3,175,steel))+
  series(5,j=>rect(12,53+j*35,216,5,steel)+rect(12,58+j*35,216,2,warm)+
   series(3,i=>at(47+i*72,39+j*35,
    spectacles((i+j)%3?glass:shade,(i+j)%2?ink:'#864725',j%2),.98)));
 const podium=(h,tint,frame,round)=>shadow(0,1,51,7)+rect(-4,-h,8,h,gold)+
  plinth(-36,-6,72,6)+at(0,-h,spectacles(tint,frame,round),1.66);
 return [shelves,counter(191,gradient('velvet'))+at(64,189,podium(45,shade,gold,1))+
  at(174,189,podium(29,glass,ink,0))];
}

function holiday(i){
 return rect(-3,-3,76,100,ceramic)+rect(0,0,70,94,gradient('twilight'))+
  oval(19+i%2*30,23,11,11,warm)+path('M0 61V40L9 35 23 46 43 29 58 45 70 38V61Z','#386270')+
  path('M0 62V52L12 46 25 54 36 48 52 53 70 47V62Z','#173e47')+
  rect(0,61,70,33,'#428897')+stroke('M5 68H33M27 73H55M14 77H43','#a7dcd1',2)+
  (i%2?path('M0 90Q21 79 39 85T70 83V94H0Z',cream):
    path('M46 44V74H28ZM49 58V74H61ZM25 76H65L60 81H30Z',warm));
}
function travelOffice(){
 const suitcase=(tone,h)=>shadow(0,3,35,6)+stroke('M-9 -45V-85H9V-45',steel,3)+
  rect(-12,-86,24,5,ink,2)+series(2,i=>rect(-17+30*i,-8,7,10,ink,3))+
  rect(-25,-h,50,h-5,tone,6)+rect(-22,-h+2,44,2,steel)+
  series(5,i=>dark(rect(-18+i*8,-h+8,3,h-19,ink,1)))+at(6,-h,rect(-4,-1,9,16,cream,1),1,-22);
 return [lightBox(gradient('velvet'))+series(3,i=>at(12+74*i,27+12*(i%2),holiday(i),.93))+
   plinth(7,140,226,18,oak)+series(4,i=>at(22+i*52,164,holiday(i),.55)),
   plinth(5,216,230,22)+at(54,214,suitcase(cloth(2),63),1.46)+
   at(132,214,suitcase(cloth(0),61),1.26)+at(200,214,plant(),.94)];
}

function propertyOffice(){
 const card=i=>rect(0,0,61,48,ink,2)+rect(2,2,57,44,ceramic)+
  rect(5,5,51,26,'#97bdc6')+rect(8,14,42,17,'#a68064')+
  rect(15+i%2*7,8,28,23,i%2?cream:'#c1b09c')+
  series(3,k=>rect(18+i%2*7+8*k,11,6,6,glass)+rect(18+i%2*7+8*k,21,6,7,glass))+
  rect(5,30,51,3,'#49623e')+rect(6,36,24,3,ink)+rect(6,41,38,1,'#515254')+rect(47,36,9,4,'#913f2b');
 const rear=series(3,i=>at(18+71*i,0,rect(4,0,2,233,steel)+rect(55,0,2,233,steel)+
   series(3,j=>at(0,22+j*57,card(i+j)))));
 const model=rect(-41,-41,82,40,ceramic)+rect(-28,-63,53,62,cream)+
  series(4,j=>rect(-26,-60+j*14,49,9,glass)+rect(-30,-51+j*14,57,3,ceramic))+
  rect(-30,-68,58,6,ceramic)+rect(-22,-73,22,6,steel)+rect(32,-35,6,30,ink);
 return [rear,plinth(6,208,228,29,shade)+at(116,206,model,.99)+
  at(39,190,plant(),.71)+at(191,188,plant(),.83)];
}
function parcel(w,h,paper){
 return shadow(0,1,w*.62,4)+rect(-w/2,-h,w,h,paper,1)+rect(-4,-h,8,h,'#deb272')+
  dark(rect(-w/2,-3,w,3,ink)+rect(w/2-4,-h,4,h,ink))+
  at(-w*.38,-h+4,rect(0,0,14,9,cream)+series(5,i=>rect(2+i*2,2,1,4,ink)));
}
function post(){
 const box=i=>rect(0,0,39,26,steel,1)+rect(1,1,36,22,i%4?'#416371':'#cb8331')+
  rect(6,5,27,3,ink)+rect(12,11,14,6,cream)+oval(32,17,2,2,steel);
 return [lightBox()+series(5,j=>series(5,i=>at(17+42*i,23+j*29,box(j+i))))+
   plinth(12,177,216,58,oak),
   counter(190,shade)+at(51,189,parcel(70,40,oak))+at(56,148,parcel(49,28,'#997245'))+
   at(111,190,parcel(43,52,'#bb9259'))+at(183,188,rect(-33,-10,66,11,steel,3)+
   rect(-3,-55,6,47,ink)+rect(-21,-69,42,22,shade,3)+rect(-17,-66,34,12,'#79bc9f'))];
}
function motorHire(){
 const car=(tone)=>path('M-45 1L-40 -10 -25 -14 -11 -26H15L29 -13 44 -8 47 5H-45Z',tone)+
  path('M-20 -14L-9 -24H-2V-14ZM1 -14V-24H14L24 -14Z',glass)+
  stroke('M-37 -8H34',cream,1)+rect(35,-6,9,4,warm,1)+
  series(2,i=>at(-27+54*i,4,oval(0,0,10,10,ink)+oval(0,0,6,6,steel)+ring(0,0,3,ink,1)));
 // A wall of illuminated catalogue cards, with the desk in front.
 const poster=i=>rect(0,0,100,54,ceramic,1)+rect(3,3,94,36,gradient('twilight'))+
  rect(3,31,94,9,shade)+at(50,28,car(cloth(i)),.83)+
  rect(8,44,42,3,ink)+rect(74,43,18,6,'#227d82');
 const rear=lightBox()+series(3,j=>series(2,i=>at(16+108*i,23+j*61,poster(i+2*j))));
 const monitor=rect(-7,0,14,21,steel)+rect(-25,16,50,5,steel)+rect(-46,-45,92,49,shade,3)+
  rect(-31,-34,62,30,ink,3)+series(7,i=>rect(-21+i*6,-31,3,11,shade));
 return [rear,counter(185,gradient('velvet'))+at(63,163,monitor)+
  at(191,164,plant(),.91)+at(138,174,poster(2),.43,-6)];
}
function gelateria(){
 const cone=at(0,0,path('M-14 0H14L0 38Z',gradient('crust'))+
   stroke('M-10 4L5 20M10 4L-5 20M-6 3L7 15',cream,1.4)+oval(0,-7,16,16,cream)+oval(0,-19,13,13,'#d77684'));
 const rear=lightBox(gradient('marble'))+series(3,i=>at(48+i*72,60,cone,1.04))+
  rect(11,109,218,9,oak)+series(8,i=>rect(18+i*26,136,20,20,cloth(i),3));
 const tray=i=>rect(0,0,51,34,steel,4)+rect(3,3,45,28,shade,3)+
  series(5,k=>oval(9+8*k,17+(k%2),6,12,['#eee2bc','#cb5165','#99af68','#784536','#eb9951','#f3b8c8','#824056','#f5df80'][i]))+
  rect(29,2,15,9,ceramic,1);
 return [rear,plinth(4,198,232,38,steel)+series(2,j=>series(4,i=>at(13+i*54,126+j*36,tray(j*4+i))))+
  dark(path('M11 110H231L190 203H8Z','#b4f4f1'))+rect(7,106,227,5,steel)+
  series(2,i=>rect(6+222*i,109,6,95,steel))+rect(11,201,218,5,glint)];
}
function keepsakes(){
 const plate=(i)=>oval(0,0,23,23,ceramic)+ring(0,0,20,colours[i%3],2)+
   radial(8,path('M0 0Q-8 -8 0 -17Q8 -8 0 0',colours[i%3]))+oval(0,0,5,5,gold);
 const rear=lightBox(oak)+series(2,j=>series(4,i=>at(39+i*54,46+j*64,plate(i+j)))+
   plinth(11,71+j*64,218,8,shade));
 const cushion=i=>rect(-30,-26,60,52,i?cloth(2):cloth(0),7)+
   series(3,k=>at(-17+17*k,0,path('M0 -21L9 0 0 21 -9 0Z',cream)+path('M0 -12L5 0 0 12 -5 0Z',ink)))+
   stroke('M-25 -23H25M-25 23H25',gold,2);
 return [rear,plinth(6,208,228,26)+at(56,173,cushion(1),1.36,-6)+at(137,178,cushion(0),1.15,5)+
   at(201,172,plate(0),1.55)];
}
function exchangeDesk(){
 // No rates, logos or amounts on a decorative exchange board.
 const board=rect(20,20,200,128,ink,4)+rect(23,23,194,122,shade,3)+
  series(5,i=>at(30,31+i*22,rect(0,0,24,13,colours[i],1)+rect(0,4,24,4,cream)+
    series(2,k=>series(5,j=>rect(50+k*70+j*12,2,7,9,k?'#ffbe79':'#86d5a0',2)))))+
  stroke('M68 26V142M139 26V142',steel,1);
 const hatch=rect(82,121,76,62,steel,6)+rect(87,126,66,55,glass,4)+
   oval(120,143,16,14,steel)+series(5,i=>rect(111,135+i*4,18,2,ink))+
   rect(94,167,52,11,shade)+rect(87,178,67,4,steel);
 return [lightBox()+board,counter(182,gradient('marble'))+hatch+at(39,164,plant(),.72)];
}

export function* shopDisplayParts(page=0,career=false){
 const trades=page===3
   ? [eyewear,travelOffice,propertyOffice,post,motorHire,gelateria,keepsakes,exchangeDesk]
   : page===2
   ? [cycles,hardware,appliances,laundry,paint,lighting,homewares,sports]
   : page===1
   ? [fashion,footwear,phones,electronics,florist,beauty,()=>bookshop(career),jewelry]
   : [coffee,dining,bread,produce,()=>stock(false),()=>stock(true),salon,bar];
 yield '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>'+
   definitions+(page?retailDefs:'')+'</defs>';
 for(const [i,draw] of trades.entries()){
   const pair=draw();
   yield series(2,j=>at(8+(i%4)*256,8+Math.floor(i/4)*256+j*512,
     '<g clip-path="url(#tile)">'+pair[j]+'</g>'));
 }
 yield '</svg>';
}
export function shopDisplaySVG(page=0){
 return Array.from(shopDisplayParts(page)).join('');
}

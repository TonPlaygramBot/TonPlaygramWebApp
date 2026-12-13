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
 return [mirror,seat];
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
export function shopDisplaySVG(){
 const cells=[coffee(),dining(),bread(),produce(),stock(false),stock(true),salon(),bar()];
 const art=series(16,i=>at(8+(i%4)*256,8+Math.floor(i/4)*256,
   '<g clip-path="url(#tile)">'+cells[i%8][Math.floor(i/8)]+'</g>'));
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>'+definitions+'</defs>'+art+'</svg>';
}

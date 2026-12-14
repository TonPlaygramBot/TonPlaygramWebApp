import * as T from 'three';

// One local atlas for the entire close mesh. The four-pixel inset on
// larger swatches keeps the neighbouring finish out of the mip chain.
export const finishes = {
  white:[8,486,16,16], glass:[132,452,120,56], sugar:[36,454,87,39], cane:[4,4,248,248], canvas:[260,4,248,120],
  valance:[260,132,248,56], wood:[260,196,248,56],
  cafe:[3,259,122,186], bar:[131,259,122,186],
  paper:[260,260,120,120], crema:[388,260,120,120],
  cushion:[260,388,120,120], stone:[388,388,120,120]
} as const;
export type Finish=keyof typeof finishes;

// The lettering and menu content are illustrative. No photos, external
// requests, price lists or font dependencies. Rendering is deterministic.
export function westFabric(){
  if (typeof document==='undefined' || typeof CanvasRenderingContext2D==='undefined') return null;
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=512;
  const c=sheet.getContext('2d');
  if(!c)return null;
  const fill=(color:string,x:number,y:number,w:number,h:number)=>{
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  };
  let seed=27;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)>>>8)/16777216;
  fill('#ffffff',0,0,512,512);

  // Interlaced wicker with changing warp runs in each chevron.
  fill('#513f34',0,0,256,256);
  for(let j=0;j<32;j++) for(let i=0;i<32;i++){
    const x=i*8,y=j*8;
    const strand=(Math.abs(i%8-4)+j)%4;
    const dark=Math.abs(i%16-8)+Math.abs(j%16-8);
    fill(dark===7 || dark===8?'#2b5149':strand<2?'#d6ac74':'#b28052',x,y,strand<2?7:8,strand<2?8:7);
    fill('#fff7d957',x+1,y+1,strand<2?2:6,strand<2?6:2);
  }

  // Stitched fabric, seams, a two-tone piping strip and narrow grain.
  for(let i=0;i<256;i++){
    const v=Math.round(218+35*Math.sin(i*Math.PI/255)+noise()*2);
    fill('rgb('+v+','+v+','+v+')',256+i,0,1,128);
  }
  for(const x of [262,503]) fill('#b9a078',x,0,2,128);
  fill('#f2e7ca',256,128,256,64);
  for(const y of [137,178,183])fill('#36534b',256,y,256,2);
  for(const x of [283,329,383,437,483]){
    c.save();c.translate(x,159);c.rotate(Math.PI/4);
    fill('#806741',-4,-4,8,8);c.restore();
  }
  fill('#faf1de',256,192,256,64);
  for(let i=0;i<41;i++){
    c.beginPath();
    const y=193+noise()*62;
    c.moveTo(257,y);
    c.bezierCurveTo(350,y+noise()*7,420,y-5,511,y+1);
    c.strokeStyle=i%4?'#a05a212a':'#6a3b1f46';c.lineWidth=.5+noise();
    c.stroke();
  }

  for(const x of [0,128]){
    const items=x?['Limonatë','Çaj i ftohtë','Lëng portokalli','Ujë mineral']:['Espresso','Makiato','Kapuçino','Çaj mali'];
    fill('#123930',x,256,128,192);
    c.strokeStyle='#b49063';c.lineWidth=1.5;c.strokeRect(x+8,264,112,176);
    c.textAlign='center';c.font='bold 23px Georgia,serif';c.fillStyle='#ffe7b0';
    c.fillText('WEST',x+64,293);
    c.font='bold 10px Arial';c.fillText(x?'P I J E':'K A F E',x+64,311);
    for(const y of [319,412])fill('#c99861',x+30,y,68,1);
    c.font='italic 14px Georgia,serif';c.fillStyle='#fff9e9';
    items.forEach((item,i)=>c.fillText(item,x+64,340+i*21,99));
    c.font='bold 9px Arial';c.fillText('T I R A N Ë',x+64,430);
  }

  // Paper sleeves and the vertical highlight bands on the tumblers.
  fill('#ffefd3',32,448,96,64);
  for(const x of [41,113]) fill('#225449',x,448,4,64);
  c.font='bold 17px Georgia,serif';c.fillStyle='#235248';c.fillText('WEST',79,480);
  fill('#ccdcda',128,448,128,64);
  fill('#699295',128,463,128,45);
  fill('#e2eddf',128,463,128,2);
  for(const x of [130,142,171,201,226,243]){
    fill('#25484c72',x,448,5,64);
    fill('#ffffff91',x+5,448,3+noise()*7,63);
    fill('#ffffffd0',x+7,452,1.5,47);
  }
  fill('#fffbe8a3',128,503,128,4);

  fill('#f6ecda',256,256,128,128);
  c.fillStyle='#172f3c';c.font='bold 20px Georgia,serif';c.fillText('TIRANA',320,285);
  fill('#b13e35',266,291,108,3);fill('#82908d',266,298,49,35);
  for(let i=0;i<18;i++){
    if(i>9)fill('#565653',266,298+i*4,42+noise()*7,2);
    fill('#565653',321,298+i*4,44+noise()*9,2);
  }
  // Rosetta on one of the coffees.
  fill('#713e24',384,256,128,128);
  for(const radius of [51,47,39]){
    c.beginPath();c.arc(448,320,radius,0,Math.PI*2);
    c.fillStyle=radius===51?'#c47d3b':radius===47?'#ffd891':'#a1572e';c.fill();
  }
  for(let n=0;n<5;n++) for(const side of [-1,1]){
    c.beginPath();
    c.ellipse(448+side*(9+n),302+n*9,8+n*2,4,side*-.5,0,Math.PI*2);
    c.fillStyle='#fff4dc';c.fill();
  }
  fill('#fff4dc',446,298,4,53);
  fill('#194641',256,384,128,128);
  for(let i=0;i<32;i++){
    fill('#e8dcbc2a',256+i*4,384,1,128);
    fill('#e8dcbc2a',256,384+i*4,128,1);
  }
  c.lineWidth=2;c.strokeStyle='#d4b27d';c.strokeRect(267,395,106,106);
  fill('#f4f2ec',384,384,128,128);
  for(let i=0;i<520;i++)fill(i%3?'#5c473c23':'#8b6f5131',384+noise()*126,384+noise()*126,1+noise()*2,1+noise()*2);
  for(let i=0;i<16;i++){
    fill('#51422b14',384+i*8,384,2,128);
    fill('#ffffffae',387+i*8,384,2,128);
  }

  const texture=new T.CanvasTexture(sheet);
  texture.name='West · fabric, pottery and stationery';
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

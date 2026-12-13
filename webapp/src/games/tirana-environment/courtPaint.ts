import * as T from 'three';
import type {Court} from './courtSites.mjs';

export function courtStyle({sport,surface}:Court) {
  if (sport==='soccer') {
    if (surface==='asphalt'||surface==='concrete') return 'futsal';
    return 'football';
  }
  if (sport==='tennis'&&(surface==='clay'||surface==='tartan')) return 'redTennis';
  if (sport==='volleyball'&&surface==='sand') return 'beachvolleyball';
  return sport;
}

export type CourtStyle=ReturnType<typeof courtStyle>;

// Coordinates use a 16 by 32 drawing grid. Each variant has one reusable
// mipmapped paint layer, with the end marks aligned to the kit transforms.
export function drawCourt(c:CanvasRenderingContext2D,style:CourtStyle) {
  c.save();
  c.scale(c.canvas.width/16,c.canvas.height/32);
  c.strokeStyle='#fffde8';
  c.lineWidth=.095;
  const rect=(x:number,z:number,w:number,d:number,color:string)=>{
    c.fillStyle=color;c.fillRect(x,z,w,d);
  };
  const line=(x:number,z:number,a:number,b:number)=>{
    c.beginPath();c.moveTo(x,z);c.lineTo(a,b);c.stroke();
  };
  const circle=(x:number,z:number,r:number,a=0,b=Math.PI*2)=>{
    c.beginPath();c.arc(x,z,r,a,b);c.stroke();
  };
  const ends=(draw:()=>void)=>{
    c.save();draw();c.translate(16,32);c.rotate(Math.PI);draw();c.restore();
  };
  const football=style==='football'||style==='futsal';
  if(football){
    rect(0,0,16,32,style==='football'?'#488551':'#617073');
    if(style==='football'){
      for(let i=0;i<8;i++)rect(0,i*4,16,2,'#529157');
    }
    c.lineWidth=.075;
    c.strokeRect(.65,1.6,14.7,28.8);
    line(.65,16,15.35,16);
    circle(8,16,2.24);circle(8,16,.085);
    ends(()=>{
      c.strokeRect(3.51,1.6,8.98,4.45);
      c.strokeRect(5.59,1.6,4.82,1.81);
      circle(8,4.67,.065);circle(8,4.67,2.24,.665,Math.PI-.665);
      circle(.65,1.6,.31,0,Math.PI/2);
      circle(15.35,1.6,.31,Math.PI/2,Math.PI);
    });
  } else if(style==='basketball'){
    rect(0,0,16,32,'#456a70');rect(1,2,14,28,'#658a8f');
    ends(()=>{
      rect(5.59,2,4.82,5.77,'#c57049');
      c.strokeRect(5.59,2,4.82,5.77);
      circle(8,7.77,1.78,0,Math.PI);
      c.save();c.setLineDash([.28,.17]);circle(8,7.77,1.78,Math.PI,2*Math.PI);c.restore();
      line(1.76,2,1.76,5.32);line(14.24,2,14.24,5.32);
      circle(8,3.5,6.5,.284,Math.PI-.284);
      circle(8,3.5,1.22,0,Math.PI);
      for(const z of [3.7,4.55,5.4,6.25]){line(5.32,z,5.59,z);line(10.41,z,10.68,z);}
    });
    c.strokeRect(1,2,14,28);line(1,16,15,16);
    rect(7.91,15.9,.18,.2,'#fffde8');circle(8,16,1.76);
  } else if(style==='tennis'||style==='redTennis'){
    const red=style==='redTennis';
    rect(0,0,16,32,red?'#a9573a':'#497862');
    rect(2.4,3.9,11.2,24.2,red?'#c16d48':'#4476a3');
    c.strokeRect(2.4,3.9,11.2,24.2);
    for(const x of [3.8,12.2])line(x,3.9,x,28.1);
    for(const z of [9.54,22.46])line(3.8,z,12.2,z);
    line(8,9.54,8,22.46);ends(()=>line(8,3.9,8,4.13));
  } else {
    const beach=style==='beachvolleyball';
    rect(0,0,16,32,beach?'#d9bf92':'#368587');
    if(beach)c.strokeStyle='#235480';
    else {
      rect(2,4,12,24,'#cb825b');
      for (const z of [12,16,20])line(2,z,14,z);
    }
    c.strokeRect(2,4,12,24);
  }
  c.restore();
}

export function courtTexture(style:CourtStyle){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=1024;
  const c=canvas.getContext('2d');
  if(!c)return null;
  drawCourt(c,style);
  // A small repeated aggregate texture keeps the asphalt and clay from
  // reading as pure flat colours. No network asset or shared gameplay RNG.
  const tile=document.createElement('canvas');
  tile.width=tile.height=128;
  const tc=tile.getContext('2d');
  if(tc){
    const image=tc.createImageData(128,128);
    let seed=2781;
    for(let i=0;i<image.data.length;i+=4){
      seed=Math.imul(seed,1664525)+1013904223|0;
      image.data[i]=image.data[i+1]=image.data[i+2]=seed>>>24;
      image.data[i+3]=style==='beachvolleyball'?46:25;
    }
    tc.putImageData(image,0,0);
    const pattern=c.createPattern(tile,'repeat');
    if(pattern){c.fillStyle=pattern;c.fillRect(0,0,512,1024);}
  }
  const map=new T.CanvasTexture(canvas);
  map.name='Tirana · court paint · '+style;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

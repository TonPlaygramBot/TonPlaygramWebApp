import {useState} from 'react';
import {Download, FileImage} from 'lucide-react';
import {districts} from './cityWalk.mjs';
import {stories} from './reportage.mjs';
import {validImage} from './reportAlbum.mjs';
import type {ReportView} from './Reportage';

export type Page=NonNullable<ReportView['album'][number]>;

async function decode(source:string) {
  // Never fetch anything referenced by a corrupted save.
  if (!validImage(source))return null;
  try {
    const img=new Image();
    img.src=source;
    await img.decode();
    return img;
  } catch {return null;}
}

// Render once on demand, never on a frame or during the walking simulation.
// Each source is the thumbnail captured from the game's own WebGL canvas.
export async function edition(title:string,stops:number[],pages:Page[]) {
  const page=document.createElement('canvas');
  page.width=802;
  page.height=224+pages.length*248;
  const c=page.getContext('2d',{alpha:false});
  if(!c)throw Error('No canvas');
  c.fillStyle='#f6f1e5';c.fillRect(0,0,page.width,page.height);
  c.fillStyle='#142937';c.fillRect(0,0,802,158);
  c.fillStyle='#8ff5d0';c.font='bold 22px system-ui';
  c.fillText('TIRANA 27   /   REVOLUCION',32,44);
  c.fillStyle='#fff9ec';c.font='bold 49px Georgia, serif';
  c.fillText(title,32,114,736);
  let count=0;
  for (const [i,row] of pages.entries()){
    const y=182+i*248,id=stops[i];
    c.fillStyle='#a54328';c.font='bold 18px system-ui';
    c.fillText(String(i+1).padStart(2,'0')+'   /   '+districts[id].short.toUpperCase(),32,y+34,304);
    c.fillStyle='#142937';c.font='bold 31px Georgia, serif';
    c.fillText(stories[id].title,32,y+85,304);
    c.font='600 20px system-ui';
    c.fillText(row.score+' / 200 pikë',32,y+141);
    c.font='18px system-ui';
    c.fillText(row.prints.map(p=>p.score+' / 100').join('    ·    '),32,y+175);
    for(const [j,frame] of row.prints.entries()){
      const x=362+j*212;
      const image=await decode(frame.image);
      if(image){c.drawImage(image,x,y,192,212);count++;}
      else{
        c.fillStyle='#ddd8cb';c.fillRect(x,y,192,212);
        c.fillStyle='#253943';c.fillText('Pa pamje',x+53,y+109);
      }
    }
    c.fillStyle='#c5beac';c.fillRect(32,y+229,734,2);
  }
  if(!count)throw Error('Missing pictures');
  c.fillStyle='#142937';c.font='bold 20px system-ui';
  c.fillText('ZËRAT E TIRANËS    /    TONPLAYGRAM',32,page.height-27);
  c.fillText(pages.reduce((n,p)=>n+p.score,0)+' pikë',628,page.height-27,136);
  const url=page.toDataURL('image/jpeg',.9);
  if(!url.startsWith('data:image/jpeg;base64,'))throw Error('JPEG unavailable');
  return url;
}

export function PhotoEdition({title,stops,pages}:{title:string,stops:number[],pages:Page[]}){
  const [src,setSrc]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  if (!pages.some(page=>page.prints.some(shot=>validImage(shot.image))))return null;
  const build=async()=>{
    setBusy(true);setError(false);
    try {setSrc(await edition(title,stops,pages));}
    catch{setError(true);}
    finally{setBusy(false);}
  };
  return <div className="rv-print-edition">
    {src?<><img src={src} alt={title+' · Faqja e reportazhit'}/>
      <a download={'Tirana-27-'+stops.join('-')+'.jpg'} href={src}><Download size={16} aria-hidden/> Shkarko fotografinë</a>
      <small>Ose mbaje shtypur pamjen për ta ruajtur.</small></>:
      <button type="button" onClick={build} disabled={busy}><FileImage size={17} aria-hidden/>{busy?'Po përgatitet…':'Krijo faqen me foto'}</button>}
    {error && <small role="status">Pamja nuk u krijua. Provo përsëri.</small>}
  </div>;
}

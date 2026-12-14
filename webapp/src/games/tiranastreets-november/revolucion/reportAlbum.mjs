import { stories } from './reportage.mjs';

// No profile data, camera permission, uploads, or writes to story saves.
// Keep the highest scoring two-frame spread for each neighbourhood.
export const albumKey='tirana27.revolucion.press.v1';
export const validImage=s=>typeof s==='string' && s.length<=56000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);

export function readAlbum(storage) {
  const album=stories.map(()=>null);
  try {
    const raw=JSON.parse((storage??globalThis.localStorage)?.getItem(albumKey)??'null');
    if (!Array.isArray(raw)) return album;
    for (let i=0;i<album.length;i++) {
      const item=raw[i];
      if (!Array.isArray(item?.prints) || item.prints.length!==2 ||
        !item.prints.every(p=>Number.isInteger(p?.score) && p.score>=55 && p.score<=100)) continue;
      const prints=item.prints.map(p=>({score:p.score,image:validImage(p.image)?p.image:''}));
      album[i]={score:prints[0].score+prints[1].score,prints,
        hour:['day','night','dusk'].includes(item.hour)?item.hour:'day',
        weather:['clear','rain','fog'].includes(item.weather)?item.weather:'clear'};
    }
  } catch { /* Private browsing and damaged saves start with an empty album. */ }
  return album;
}

function thumbnail(source) {
  if (!source?.width || !source.height) return '';
  try {
    const stamp=document.createElement('canvas');
    stamp.width=192;
    stamp.height=212;
    const scale=Math.max(stamp.width/source.width,stamp.height/source.height);
    const ctx=stamp.getContext('2d',{alpha:false});
    if (!ctx) return '';
    const w=source.width*scale,h=source.height*scale;
    ctx.drawImage(source,(stamp.width-w)/2,(stamp.height-h)/2,w,h);
    // A detailed street at dusk can exceed the save cap on some devices.
    // Retain both frames by retrying once at a smaller JPEG quality.
    for (const quality of [.76,.52]) {
      const image=stamp.toDataURL('image/jpeg',quality);
      if (validImage(image))return image;
    }
    return '';
  } catch { return ''; }
}

// Read the game's WebGL canvas synchronously just after the draw that earned
// the frame. This does not require preserveDrawingBuffer on other frames.
export function finishExposure(r,source,storage) {
  if (!r?.pending) return;
  r.pending.image=thumbnail(source);
  r.pending=null;
  if (!r.published || !r.best || r.stored) return;
  r.stored=true;
  r.storeFailed=false;
  try {
    const target=storage??globalThis.localStorage;
    if (!target) throw Error('No local storage');
    target.setItem(albumKey,JSON.stringify(r.album));
  } catch { r.storeFailed=true; }
}

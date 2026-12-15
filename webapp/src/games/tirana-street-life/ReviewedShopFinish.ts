import {fitEastShop} from './eastShopTrim';
import type {StreetPart, StreetSign} from './streetModels.mjs';
import type {Cover} from './awningPlan';
import {observedShops, type ShopPaint} from './observedShops';
import {fitLanaShop} from './lanaBays';

type Site = {street?:string;id:string;buildingId:string;name:string|null;x:number;z:number;yaw:number;width:number};
export type ShopFace = StreetSign & {
  plain?:boolean;arcade?:string;caption?:string;frontage?:boolean;
  observed?:ShopPaint;fitted?:boolean;
};
type Model = {type:string;parts:StreetPart[];signs:ShopFace[];trim?:StreetPart[];cover?:Cover};
const profiles = new Map(observedShops.map(row=>[row.id,row]));
const hex=(s:string)=>Number('0x'+s.slice(1));

// A verified sign belongs to one revision of one shopfront. In particular,
// do not transfer a chain's lettering to a tenant on the next block.
export function observedAt(site:Site){
  const row=profiles.get(site.id);
  if(row && site.name===row.name && site.buildingId===row.host &&
    Math.abs(site.x-row.x)<.001 && Math.abs(site.z-row.z)<.001 &&
    Math.abs(site.yaw-row.yaw)<.0001 && Math.abs(site.width-row.width)<.001)return row;
}

function box(color:number,x:number,y:number,z:number,w:number,h:number,d:number):StreetPart{
  return {shape:'box',color,p:[x,y,z],s:[w,h,d]};
}

// Detail the standard three-pane kit without moving its glass or entry.
// All parts stay inside the original .15 m front plane. Western kits
// already have their own stone joints, trim and lighting.
function fitShopFrame(model:Model,w:number,finish?:ShopPaint){
  const backing=model.parts.find(p=>p.p[1]===2.62&&p.s[1]===.38);
  if(!backing||w<2.4)return;
  const trim=model.trim??=[];
  const edge=finish?hex(finish.edge):backing.color;
  const span=backing.s[0];
  // Recessed fascia with a folded top drip edge, shadow and corner returns.
  trim.push(box(edge,0,2.794,.118,span,.032,.044),
    box(0x25282a,0,2.446,.119,span,.026,.037));
  for(const side of [-1,1]){
    trim.push(box(edge,side*(span-.036)/2,2.62,.115,.036,.32,.024));
    // The jamb feet and lock plates sit on the outer sections of the
    // two uprights. No panel crosses the entrance or its pull handles.
    const x=side*w*.117;
    trim.push(box(0x434848,x,.31,.147,.057,.18,.006),
      box(0xaaa89d,x,1.085,.147,.038,.126,.006));
  }
}

export function finishShop(site:Site,model:Model,labelsOnly=false){
  const paint=observedAt(site);
  const sign=model.signs[0];
  if(model.type==='arterial-storefront'){
    fitShopFrame(model,site.width,paint);
    if(sign?.plain&&sign.frontage&&!sign.caption&&!sign.arcade)sign.fitted=true;
  }
  // Preserve the original name, palette and trade caption while fitting
  // the words to these especially long boards viewed at walking distance.
  if(!labelsOnly&&!paint&&model.type==='storefront'&&sign?.frontage&&sign.caption&&
    sign.text===site.name&&sign.yaw===0&&!sign.arcade&&
    (site.street==='Kalaja e Tiranës'||site.street==='Shëtitorja Murat Toptani'))sign.fitted=true;
  if(!labelsOnly)fitEastShop(site,model,paint);
  if(!labelsOnly)fitLanaShop(model,site,paint);
  if(!paint||!sign||sign.arcade||sign.text!==site.name||sign.yaw!==0)return;
  const [x,y,z]=sign.p;
  const bg=hex(paint.bg),edge=hex(paint.edge);
  const panel=model.parts.find(p=>p.shape==='box'&&p.p[1]===y&&p.s[0]>=sign.s[0]&&p.s[1]>=sign.s[1]);
  if(panel)panel.color=bg;
  sign.text=paint.label??paint.name;
  sign.observed=paint;
  sign.plain=true;
  sign.bg=paint.bg;sign.fg=paint.fg;
  delete sign.caption;
  if(labelsOnly){
    // GLB materials are shared across all instances. Use the existing
    // label batch to face just this branch without tinting the whole kit.
    const w=Math.min(site.width-.04,sign.s[0]+.09),h=sign.s[1]+.082;
    model.parts.push(box(bg,x,y,z-.027,w,h,.04),
      box(edge,x,y+h/2-.013,z-.01,w,.026,.014));
  }else if(model.type==='storefront'&&panel){
    const trim=model.trim??=[];
    for(const side of [-1,1])trim.push(box(edge,x,y+side*(panel.s[1]-.038)/2,z-.008,
      Math.min(site.width-.03,panel.s[0]),.026,.014));
    for(const p of model.parts){
      if(p.p[1]===1.5&&p.s[0]===.062)p.color=edge;
    }
  }else if(model.type==='arterial-storefront'){
    for(const p of model.parts)if(p.s[0]===.049&&p.p[1]===1.28)p.color=edge;
  }
  // Keep authored jambs and glazing. Tint the existing surrounding strips
  // independently of the lettering on the arterial and regional market kits.
  if(!labelsOnly&&paint.frame){
    const frame=hex(paint.frame);
    for(const part of model.parts){
      if(part.shape!=='box'||part.shopGlass)continue;
      const [w,h]=part.s;
      const arterial=model.type==='arterial-storefront'&&
        ((w===.042&&h===2.317)||h===.047||h===.05||h===.21);
      const market=model.type==='regional-market-frontage'&&
        ((w===.055&&h===2.42)||h===.063||h===.17);
      if(arterial||market)part.color=frame;
    }
  }
  if(paint.canvas&&model.cover){
    const color=hex(paint.canvas);
    for(const cloth of model.cover.spans){cloth.color=color;cloth.pattern=0;}
    for(const part of model.cover.replace)if(part.pitch===.12||part.s[0]>site.width*.65)part.color=color;
  }
}

// Atlas coordinates are logical pixels. The physical board can be three
// times wider than its cell. Compensate before measuring and clipping text.
export function boardScale([w,h]:number[]){
  const aspect=w/h;
  return Number.isFinite(aspect)&&aspect>0 ? (256/48)*(.95/.94)/aspect : 1;
}

export function paintShopFace(c:CanvasRenderingContext2D,x:number,y:number,s:ShopFace){
  const p=s.observed;
  const scale=boardScale(s.s),half=116/scale;
  c.save();
  // Paint the cladding in tile space, then correct the letter proportions.
  if(p?.panels?.length){
    const span=256/p.panels.length;
    p.panels.forEach((tone,i)=>{
      c.fillStyle=tone;c.fillRect(x+i*span,y,span,48);
    });
  }
  c.translate(x+128,y+24);
  c.scale(scale,1);
  c.textAlign='center';c.textBaseline='middle';
  const edge=p?.edge??s.fg;
  if(p?.stripe||p?.underline){
    c.fillStyle=typeof p.accent==='string'?p.accent:edge;c.fillRect(-120/scale,p.underline?18:-22,240/scale,4);
  }
  const subtitle=p?.subtitle??s.caption;
  const subtitleFont='bold 11px Arial, sans-serif';
  const size=subtitle?26:34;
  const weight=p?.style==='light'?'500 ':p?.style==='italic'?'italic bold ':'bold ';
  c.font=p?.style==='serif'?'bold '+size+'px Georgia, serif':p?.style==='script'?'italic bold '+size+'px Georgia, serif':weight+size+'px Arial, sans-serif';
  const text=p?.caps?s.text.toLocaleUpperCase('sq'):s.text;
  const emblem=p?.style==='cross'||p?.style==='clock'||p?.style==='flower'||p?.style==='roundel'||p?.style==='crown'||p?.style==='medallion'||
    p?.style==='wave'||p?.style==='fold'||p?.style==='photo'||p?.style==='tree'||p?.style==='phone'||p?.style==='angle';
  const room=2*half-(emblem?40:p?.style==='spectacles'?48:p?.bookends?64:p?.badge?32:0);
  const label=Math.min(room,c.measureText(text).width+(p?.style==='tree'?42:0));
  const centre=emblem?19:p?.style==='spectacles'?-24:p?.badge?-16:0;
  if(p?.keyline){
    c.fillStyle=p.keyline;c.fillRect(-label/2,16,label,3);
  }
  if(p?.style==='spectacles'){
    const mid=centre+label/2+23;
    c.lineWidth=4;c.strokeStyle='#b94435';
    c.beginPath();c.moveTo(mid,-16);c.lineTo(mid,16);c.stroke();
    c.strokeStyle=edge;c.lineWidth=3;
    for(const dx of [-8,8]){
      c.beginPath();c.ellipse(mid+dx,0,8,11,0,0,Math.PI*2);c.stroke();
    }
  }
  if(p?.badge){
    const cx=centre+label/2+17;
    c.save();c.fillStyle=s.fg;
    c.beginPath();c.arc(cx,-7,12,0,Math.PI*2);c.fill();
    c.fillStyle='#fff9ec';c.font='bold 9px Arial, sans-serif';
    c.fillText(p.badge,cx,-7,20);c.restore();
  }
  if(p?.bookends){
    c.strokeStyle=s.fg;c.lineWidth=2;
    for(const side of [-1,1]){
      const x=side*(label/2+16);
      c.beginPath();c.arc(x,0,11,0,2*Math.PI);c.stroke();
      c.beginPath();c.arc(x,0,7,0,2*Math.PI);c.stroke();
    }
  }
  if(emblem){
    // One's street caption is wider than its name. Keep the folded mark
    // clear of both lines, using the same font and width as the caption.
    let textWidth=label;
    if(p.style==='fold'&&subtitle){
      const titleFont=c.font;
      c.font=subtitleFont;
      textWidth=Math.max(label,Math.min(room,c.measureText(subtitle).width));
      c.font=titleFont;
    }
    const u=-textWidth/2-6;
    c.fillStyle=c.strokeStyle=p.mark??edge;
    if(p.style==='fold'){
      c.lineWidth=9;c.lineCap='round';
      for(const side of [1,-1]){
        c.strokeStyle=side===1?edge:s.fg;
        c.beginPath();c.moveTo(u+side*4,-side*5);c.lineTo(u+side*4,side*11);
        c.lineTo(u+side*10,side*4);c.stroke();
      }
    }else if(p.style==='phone'){
      c.strokeStyle=s.fg;c.lineWidth=2.5;c.strokeRect(u-9,-16,18,32);
      c.fillStyle=s.fg;c.fillRect(u-3,10,6,2);
    }else if(p.style==='angle'){
      c.fillRect(u-13,-12,22,19);
      c.strokeStyle=s.fg;c.lineWidth=5;
      c.beginPath();c.moveTo(u+8,-12);c.lineTo(u-4,1);c.lineTo(u+9,15);c.stroke();
      c.fillStyle=s.fg;c.fillRect(u-9,-8,5,25);
    }else if(p.style==='wave'){
      c.lineWidth=3;c.strokeStyle=s.fg;
      for(const h of [-6,0,6]){
        c.beginPath();c.moveTo(u-14,h);
        c.quadraticCurveTo(u-7,h-6,u,h);c.quadraticCurveTo(u+7,h+6,u+14,h);c.stroke();
      }
    }else if(p.style==='photo'){
      c.lineWidth=3;c.lineJoin='round';c.strokeRect(u-11,-11,22,22);
      c.beginPath();c.arc(u,0,5,0,Math.PI*2);c.stroke();
      c.fillRect(u+5,-8,3,3);
    }else if(p.style==='tree'){
      c.fillStyle=s.fg;
      for(const [dx,dy] of [[-6,-3],[0,-8],[6,-3]]){
        c.beginPath();c.arc(u+dx,dy,6,0,Math.PI*2);c.fill();
      }
      c.fillRect(u-1.5,1,3,11);c.fillRect(u-7,12,14,2);
    }else if(p.style==='cross'){
      c.fillRect(u-12,-4,24,8);c.fillRect(u-4,-12,8,24);
    }else if(p.style==='roundel'){
      c.fillStyle=s.fg;c.beginPath();c.arc(u,0,14,0,Math.PI*2);c.fill();
      c.fillStyle=s.bg;c.beginPath();c.arc(u,2,8,0,Math.PI*2);
      c.quadraticCurveTo(u-7,-6,u+6,-12);c.quadraticCurveTo(u,-6,u+8,2);c.fill();
    }else if(p.style==='crown'){
      c.fillStyle=s.fg;
      c.beginPath();
      c.moveTo(u-14,-9);c.lineTo(u-6,-2);c.lineTo(u,-12);
      c.lineTo(u+6,-2);c.lineTo(u+14,-9);c.lineTo(u+10,6);
      c.lineTo(u-10,6);c.closePath();c.fill();c.fillRect(u-10,8,20,3);
    }else if(p.style==='medallion'){
      c.lineWidth=2;c.beginPath();c.arc(u,0,14,0,Math.PI*2);c.stroke();
      c.beginPath();c.arc(u,0,9,-.8,Math.PI+.8);c.stroke();
    }else if(p.style==='flower'){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        c.beginPath();c.arc(u+Math.sin(a)*9,Math.cos(a)*9,4,0,Math.PI*2);c.fill();
      }
    }else{
      c.lineWidth=2.6;c.beginPath();c.arc(u,0,13,0,Math.PI*2);c.stroke();
      c.beginPath();c.moveTo(u,-9);c.lineTo(u,0);c.lineTo(u+7,4);c.stroke();
    }
  }
  if(p?.style==='outline'||p?.outline){
    c.lineJoin='round';c.lineWidth=3;c.strokeStyle=edge;c.strokeText(text,centre,0,room);
  }
  c.fillStyle=(!emblem&&p?.mark)||s.fg;
  if(p?.style==='ellipse'){
    const radius=Math.min(label/2+14,half);
    c.fillStyle=s.fg;c.beginPath();c.ellipse(0,0,radius,21,0,0,Math.PI*2);c.fill();
    c.fillStyle=p.mark??s.bg;c.font='bold 25px Georgia, serif';c.fillText(text,0,0,1.68*radius);
  }else if(p?.style==='tree'){
    const width=label-42,left=centre-(width+42)/2;
    c.textAlign='left';c.fillText(text,left,0,width);
    c.strokeStyle=edge;c.lineWidth=2;c.strokeRect(left+width+6,-13,35,26);
    c.fillStyle=edge;c.font='bold 18px Arial';c.fillText('MD',left+width+9,0,29);
  }else if(p?.style==='one'){
    c.fillText(text,0,0,room-14);
    c.fillStyle=edge;c.beginPath();c.arc(Math.min(label/2,half-7)+3,-11,4,0,2*Math.PI);c.fill();
  }else if(p?.style==='oval'){
    c.fillStyle=edge;c.beginPath();c.ellipse(0,0,35,22,0,0,Math.PI*2);c.fill();
    c.fillStyle=s.fg;c.font='italic bold 21px Georgia, serif';
    c.fillText(text,0,-9,48);c.fillText(text,0,8,48);
  }else if(p?.style==='optics'||p?.style==='curl'){
    const [left,right]=text.split(' ');
    const a=c.measureText(left).width,b=c.measureText(right).width;
    // Keep the symbol between the measured words, including on narrow panels.
    c.save();c.scale(Math.min(1,room/(a+b+44)),1);
    c.fillText(left,-(b+44)/2,0);c.fillText(right,(a+44)/2,0);
    c.translate((a-b)/2,0);c.lineWidth=3;c.strokeStyle=edge;
    if(p.style==='curl'){
      c.beginPath();c.arc(0,0,12,.23,Math.PI*1.83);
      c.quadraticCurveTo(-5,-6,1,4);c.stroke();
    }else for(const x of [-8,8]){
      c.beginPath();c.arc(x,1,8,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }else if(p?.accentAt!=null){
    const runs=[text.slice(0,p.accentAt),text[p.accentAt],text.slice(p.accentAt+1)];
    const widths=runs.map(t=>c.measureText(t).width);
    const width=widths.reduce((sum,w)=>sum+w,0);
    c.save();c.scale(Math.min(1,room/width),1);c.textAlign='left';
    let at=-width/2;
    for(const [i,run] of runs.entries()){
      c.fillStyle=i===1?edge:s.fg;c.fillText(run,at,subtitle?-6:0);at+=widths[i];
    }
    c.restore();
  }else if(p?.split){
    // Both runs share one measured baseline, also on narrow shop bays.
    const a=text.slice(0,p.split),b=text.slice(p.split);
    const aw=c.measureText(a).width,firstFont=c.font;
    if(p.smallTail)c.font=p.scriptTail?'italic bold 24px Georgia, serif':'bold 24px Arial, sans-serif';
    const bw=c.measureText(b).width,secondFont=c.font;
    const stretch=Math.min(1,room/Math.max(1,aw+bw));
    c.save();c.translate(centre,subtitle?-6:0);c.scale(stretch,1);
    c.font=firstFont;c.fillText(a,-bw/2,0);
    c.font=secondFont;c.fillStyle=edge;c.fillText(b,aw/2,p.smallTail?3:0);c.restore();
  }else c.fillText(text,centre,subtitle?(p?.overline?6:-6):0,room);
  if(subtitle){
    c.fillStyle=typeof p?.accent==='string'?p.accent:p?.accent?edge:s.fg;
    c.font=subtitleFont;c.fillText(subtitle,centre,p?.overline?-12:12,room);
  }
  c.restore();
}

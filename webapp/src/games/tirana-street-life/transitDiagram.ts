import type {Platform} from './platformDirectory';
import { DIAGRAM_LINES, DIAGRAM_PLATFORM_SETS, DIAGRAM_STOPS } from './transitDiagramData';
import { LINE_COLOURS, type SiteRow } from './transitSites';

// These are schematic links between boarding points. The network includes
// odd gaps at the extract boundary. Do not join distant stops across a gap.
type Station = Pick<SiteRow,0|5|8|9>;
const viewScale = 1/20;
// At Ekonomiku L9A has gaps of 1,378 m and 1,630 m in the boarding
// records. Preserve those direct schematic links. Omit spans larger
// than the radius of the printed diagram along the wider axis.
const maxLinkSquared = (96 / viewScale) ** 2;
export function diagramLinks(row: Station) {
  const x = Math.round(row[8]), z = Math.round(row[9]);
  const links: {x1:number,y1:number,x2:number,y2:number,colour:string,relation:number,serves:boolean}[] = [];
  for(const [relation,ref,ids] of DIAGRAM_LINES) {
    // A bus on the opposite pavement often has the same stop name and ref.
    const serves = ids.includes(row[0]);
    for(let j=1;j<ids.length;j++) {
      const [ax,az]=DIAGRAM_STOPS[ids[j-1]], [bx,bz]=DIAGRAM_STOPS[ids[j]];
      if((bx-ax)**2+(bz-az)**2>maxLinkSquared)continue;
      const x1=96+(ax-x)*viewScale, y1=65+(az-z)*viewScale;
      const x2=96+(bx-x)*viewScale, y2=65+(bz-z)*viewScale;
      if(Math.max(x1,x2)<0 || Math.min(x1,x2)>192 || Math.max(y1,y2)<0 || Math.min(y1,y2)>128)continue;
      links.push({x1,y1,x2,y2,colour:LINE_COLOURS[ref]??'#90bcbc',relation,serves});
    }
  }
  return links;
}

// Some route relations include exact platform IDs but list them out of
// travel order. Show only their mapped positions on the served platform.
export function diagramMarkers(row: Station) {
  const x = Math.round(row[8]), z = Math.round(row[9]);
  const points: {x:number,y:number,colour:string,relation:number}[] = [];
  for(const [relation,ref,ids] of DIAGRAM_PLATFORM_SETS) {
    if(!ids.includes(row[0]))continue;
    for(const id of ids){
      const [sx,sz]=DIAGRAM_STOPS[id];
      const px=96+(sx-x)*viewScale, py=65+(sz-z)*viewScale;
      if(px<0 || px>192 || py<19 || py>106)continue;
      points.push({x:px,y:py,relation,colour:LINE_COLOURS[ref]??'#90bcbc'});
    }
  }
  return points;
}

// Called only when a different shelter occupies a label slot. Printed on the
// backboard, entirely inside the existing texture and within the shelter frame.
export function drawDiagram(ctx:CanvasRenderingContext2D,row:Station){
  const links = diagramLinks(row);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,192,128);ctx.clip();
  ctx.fillStyle='#112f43';ctx.fillRect(0,0,192,128);
  ctx.fillStyle='#1b3a51';
  for(let x=16;x<192;x+=20)ctx.fillRect(x,0,1,128);
  for(let y=5;y<128;y+=20)ctx.fillRect(0,y,192,1);
  ctx.lineCap='round';
  for(const foreground of [false,true]){
    for(const link of links){
      if(link.serves!==foreground)continue;
      ctx.strokeStyle=foreground?link.colour:'#406477';
      ctx.lineWidth=foreground?2.8:1;
      ctx.beginPath();ctx.moveTo(link.x1,link.y1);ctx.lineTo(link.x2,link.y2);ctx.stroke();
    }
  }
  const dot=(x:number,y:number,r:number,c:string)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  for(const link of links)if(link.serves){
    dot(link.x1,link.y1,1.5,'#fffef0');dot(link.x2,link.y2,1.5,'#fffef0');
  }
  for(const point of diagramMarkers(row)){
    dot(point.x,point.y,3.1,'#0b2235');
    dot(point.x,point.y,2.4,point.colour);
    dot(point.x,point.y,1.3,'#fffef0');
  }
  dot(96,65,8,'#101c2d');dot(96,65,6.4,'#fff8e7');dot(96,65,4.2,'#ff513a');
  ctx.fillStyle='#8bd8c7';ctx.fillRect(0,0,192,19);
  ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.font='bold 11px Arial, sans-serif';ctx.fillStyle='#0d2a3c';
  ctx.fillText('TIRANË   /   RRJETI URBAN',8,11,154);
  ctx.fillText('N ↑',168,11,18);
  ctx.fillStyle='#0b2235';ctx.fillRect(0,106,192,22);
  dot(10,116,4.5,'#fff8e7');dot(10,116,3,'#ff513a');
  ctx.fillStyle='#ffffef';ctx.font='bold 12px Arial, sans-serif';
  ctx.fillText('Këtu  ·  '+row[5],20,116,165);
  ctx.restore();
}

/** Central stop plates use a 256 × 48 logical sign cell. Keep long lists
 * legible by wrapping the chips to at most three rows. */
export function drawCentralLines(ctx:CanvasRenderingContext2D,x:number,y:number,refs:string,ratio:number){
  const lines=refs.split(' ');
  const rows=Math.ceil(lines.length/5);
  const cols=Math.ceil(lines.length/rows);
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='#112f43';ctx.fillRect(0,0,256,48);
  const fit=(256/48)/ratio;
  ctx.font='bold 9px Arial, sans-serif';ctx.fillStyle='#adf2e7';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.save();ctx.translate(128,6);ctx.scale(fit,1);ctx.fillText('LINJAT',0,0,160/fit);ctx.restore();
  const h=36/rows;
  const w=244/cols;
  for(let i=0;i<lines.length;i++){
    const n=Math.min(cols,lines.length-Math.floor(i/cols)*cols);
    const left=128+(i%cols-n/2)*w, top=11+Math.floor(i/cols)*h;
    ctx.fillStyle='#faf6e9';ctx.fillRect(left+1,top,w-3,h-1);
    ctx.fillStyle=LINE_COLOURS[lines[i]]??'#67beb9';ctx.fillRect(left+1,top,5,h-1);
    ctx.fillStyle='#163442';ctx.font='bold '+Math.min(24,h-2)+'px Arial, sans-serif';
    ctx.save();ctx.translate(left+w/2+2,top+h/2);ctx.scale(fit,1);
    ctx.fillText(lines[i],0,0,(w-10)/fit);ctx.restore();
  }
  ctx.restore();
}


// 96 logical pixels in height. Work in the physical aspect of the printed
// panel so round lettering remains round on narrow roadside plates.
export function drawPlatformBoard(ctx:CanvasRenderingContext2D,platform:Platform,ratio:number){
 const {lines}=platform;
 if(lines.length>4||!lines.some(l=>l.to)){
  ctx.save();ctx.scale(2,2);
  drawCentralLines(ctx,0,0,lines.map(l=>l.ref).join(' '),ratio);
  ctx.restore();return;
 }
 const w=96*ratio;
 ctx.save();
 ctx.scale(512/w,1);
 ctx.fillStyle='#15334a';ctx.fillRect(0,0,w,96);
 ctx.textBaseline='middle';ctx.textAlign='left';
 const left=w*.29;
 ctx.fillStyle='#beeae9';ctx.font='bold 10px Arial, sans-serif';
 ctx.fillText('LINJAT',5,10,left-7);
 ctx.fillText('DREJTIMI',left+3,10,w-left-8);
 const h=74/lines.length;
 for(const [i,{ref,to}] of lines.entries()){
  const y=19+i*h;
  ctx.fillStyle=i%2?'#d8e9e7':'#faf7ec';
  ctx.fillRect(3,y,w-6,h-1);
  ctx.fillStyle=LINE_COLOURS[ref]??'#78bbb5';ctx.fillRect(3,y,5,h-1);
  ctx.fillStyle='#102d43';ctx.font='bold '+Math.min(19,h*.64)+'px Arial, sans-serif';
  ctx.fillText(ref,11,y+h*.5,left-14);
  if(to){
   const short=to.replace(/^TEG \(Tirana East Gate\)$/,'TEG');
   ctx.font='bold '+Math.min(15,h*.59)+'px Arial, sans-serif';
   ctx.fillText(short,left+3,y+h*.5,w-left-10);
  }
 }
 ctx.restore();
}


// The 512 × 96 logical cell occupies two rows in the existing atlas.
// Avoid stretching the road map or compressing the lettering on the plate.
export function drawShelterPair(ctx:CanvasRenderingContext2D,stop:Platform,ratio:number){
 const [x,z]=DIAGRAM_STOPS[stop.node]??[stop.x,stop.z];
 ctx.save();
 ctx.scale(.5,1);
 drawPlatformBoard(ctx,stop,ratio);
 ctx.restore();
 ctx.save();
 ctx.translate(256,0);
 ctx.scale(256/192,96/128);
 drawDiagram(ctx,{0:stop.node,5:stop.name,8:x,9:z});
 ctx.restore();
}

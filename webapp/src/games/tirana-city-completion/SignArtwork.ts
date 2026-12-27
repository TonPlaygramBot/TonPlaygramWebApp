type Canvas=CanvasRenderingContext2D;
export type Glyph={u:number;v:number;w:number;h:number};

// Small plates used to waste half of every row. Pack them separately so
// even the longest five-line board gets a 384 px face in the same draw.
export function paintSignAtlas(keys:string[],glyphs:Map<string,Glyph>){
 const wide=keys.filter(k=>k.startsWith('direction|'));
 const small=keys.filter(k=>!k.startsWith('direction|'));
 const sheet=document.createElement('canvas');
 const split=144*Math.ceil(wide.length/5);
 sheet.width=wide.length?2048:Math.max(1,Math.min(small.length,12))*160;
 sheet.height=Math.max(1,split+160*Math.ceil(small.length/12));
 const c=sheet.getContext('2d')!;
 function paint(key:string,x:number,y:number,w:number,h:number){
  glyphs.set(key,{u:x/sheet.width,v:1-(y+h)/sheet.height,w:w/sheet.width,h:h/sheet.height});
  c.save();
  c.translate(x,y);
  const [kind,...values]=key.split('|');
  if(kind==='direction')direction(c,values.join('|'));
  else plate(c,kind,values.join('|'));
  c.restore();
 }
 wide.forEach((key,i)=>paint(key,(i%5)*400+8,Math.floor(i/5)*144+6,384,132));
 small.forEach((key,i)=>paint(key,(i%12)*160+4,split+Math.floor(i/12)*160+4,152,152));
 return sheet;
}

function rivet(c:Canvas,x:number,y:number){
 for(const [offset,r,color] of [[.65,2.15,'#192938'],[0,1.8,'#a7b2b8'],[-.7,.9,'#f4f7f9']] as const){
  c.beginPath();
  c.arc(x,y+offset,r,0,Math.PI*2);
  c.fillStyle=color;
  c.fill();
 }
}

function finish(c:Canvas,x:number,y:number,w:number,h:number){
 // Clip to the silhouette. A thin folded edge and subtle foil variation
 // share the sign material and alpha test, including on the reverse side.
 const sheen=c.createLinearGradient(x,y,x+w*.16,y+h);
 if(!sheen)return;
 sheen.addColorStop(0,'rgba(224,240,255,.17)');
 sheen.addColorStop(.48,'rgba(239,248,255,.01)');
 sheen.addColorStop(1,'rgba(7,22,34,.14)');
 c.fillStyle=sheen;
 c.fillRect(x,y,w,h);
}

function direction(c:Canvas,text:string){
 c.lineJoin='round';
 c.fillStyle='#073563';c.fillRect(0,0,384,132);
 c.fillStyle='#105895';c.fillRect(1,1,382,130);
 finish(c,1,1,382,130);
 c.strokeStyle='#f0f6f6';c.lineWidth=3;c.strokeRect(5,5,374,122);
 // Preserve destination order, including both stadium names on Bajram Curri.
 const lines:string[]=[];
 for(const label of text.split(';')){
  let row='';
  for(const word of label.trim().split(/\s+/)){
   if(row&&row.length+1+word.length>24){lines.push(row);row='';}
   row+=row?' '+word:word;
  }
  if(row)lines.push(row);
 }
 const leading=Math.min(42,110/Math.max(1,lines.length));
 c.textAlign='center';c.textBaseline='middle';
 c.fillStyle='#fff';c.font='bold '+Math.floor(leading*.86)+'px Arial';
 lines.forEach((s,i)=>c.fillText(s,167,67+(i-(lines.length-1)/2)*leading,292));
 c.beginPath();
 c.moveTo(344,33);c.lineTo(364,59);c.lineTo(355,59);c.lineTo(349,52);
 c.lineTo(349,98);c.lineTo(339,98);c.lineTo(339,52);c.lineTo(333,59);c.lineTo(324,59);
 c.closePath();c.fill();
 for(const x of [12,372])for(const y of [28,104])rivet(c,x,y);
}

function plate(c:Canvas,kind:string,text:string){
 const stop=kind==='stop',yieldSign=kind==='give_way',limit=kind==='speed';
 c.lineJoin='round';c.textAlign='center';c.textBaseline='middle';
 c.beginPath();
 if(stop){
  for(let i=0;i<8;i++){
   const a=Math.PI/8+i*Math.PI/4,x=76+69*Math.cos(a),y=76+69*Math.sin(a);
   if(i)c.lineTo(x,y);else c.moveTo(x,y);
  }
 }else if(yieldSign){
  c.moveTo(11,13);c.lineTo(141,13);c.lineTo(76,133);
 }else if(limit)c.arc(76,76,64,0,Math.PI*2);
 else c.rect(12,10,128,132);
 c.closePath();
 c.fillStyle=stop?'#c12421':limit||yieldSign?'#fcfcf5':'#10559c';
 c.fill();
 const edge=limit||yieldSign?13:5;
 c.lineWidth=edge+4;c.strokeStyle='#67727a';c.stroke();
 c.lineWidth=edge+2;c.strokeStyle='#e1e6e4';c.stroke();
 c.lineWidth=edge;c.strokeStyle=limit||yieldSign?'#c32525':'#fff';c.stroke();
 c.save();c.clip();finish(c,0,0,152,152);c.restore();
 if(!yieldSign){
  c.fillStyle=limit?'#151b20':'#fff';
  c.font=stop?'900 35px Arial':limit?'bold 58px Arial':'bold 100px Arial';
  c.fillText(stop?'STOP':limit?text:'P',76,79,stop?107:92);
 }
 rivet(c,76,yieldSign?26:22);
 rivet(c,76,yieldSign?105:130);
}

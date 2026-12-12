// Original lettering and ornaments drawn once into the existing sign atlas.
// Use only the inner area of the 256 × 48 cell, whose edges are UV padding.
export function drawTodiSign(ctx:CanvasRenderingContext2D,x:number,y:number,style:string,text:string){
 ctx.save();
 ctx.translate(x,y);
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 const ink=ctx.fillStyle;
 const label=(name:string,u:number,v:number,font:string,width:number)=>{
  ctx.font=font;
  ctx.fillText(name,u,v,width);
 };
 switch(style){
  case 'kings':
   // Gold crown and fluted surround on the existing red café canopy.
   ctx.beginPath();ctx.moveTo(17,12);ctx.lineTo(25,21);ctx.lineTo(31,10);
   ctx.lineTo(37,21);ctx.lineTo(45,12);ctx.lineTo(42,30);ctx.lineTo(20,30);
   ctx.closePath();ctx.fill();ctx.fillRect(20,33,22,2);
   label(text,143,25,'bold 29px Georgia,serif',181);
   break;
  case 'shard':
   ctx.beginPath();ctx.moveTo(23,36);ctx.lineTo(37,9);
   ctx.lineTo(35,31);ctx.closePath();ctx.fill();
   ctx.fillRect(46,7,1,34);
   label('S H A R D',106,25,'bold 25px Georgia,serif',103);
   label('BAR KAFE',198,25,'bold 15px sans-serif',70);
   break;
  case 'vila':
   ctx.fillRect(20,22,37,2);ctx.fillRect(199,22,37,2);
   label(text,128,24,'bold 31px Georgia,serif',134);
   break;
  case 'isok':
   ctx.fillStyle='#ff9346';
   ctx.fillRect(46,4,83,40);ctx.fillStyle='#122f44';
   label('IS',87,25,'italic 900 36px sans-serif',64);
   ctx.fillStyle=ink;
   label('OK',170,25,'italic 900 36px sans-serif',71);
   break;
  case 'wash':
   label(text,128,25,'italic 900 33px sans-serif',148);
   ctx.fillStyle='#78ecff';
   for(const u of [30,226]){
    ctx.beginPath();ctx.moveTo(u,7);
    ctx.bezierCurveTo(u-3,14,u-12,25,u-7,33);
    ctx.bezierCurveTo(u+1,42,u+12,33,u+8,24);
    ctx.closePath();ctx.fill();
   }
   break;
 }
 ctx.restore();
}

/** Fit an active live video to the real photo, without covering new pixels
 * of other measured HUD controls. Normal avatar/tap size is left alone. */
const finiteRect=r=>r&&[r.left,r.top,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0;
const overlap=(a,b)=>Math.max(0,Math.min(a.left+a.width,b.left+b.width)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.top+a.height,b.top+b.height)-Math.max(a.top,b.top));
export function fitLiveAvatarFrame(anchor,viewport,obstacles=[]){
 if(!finiteRect(anchor))return null;
 const diameter=Math.min(anchor.width,anchor.height);
 const base={left:anchor.left+(anchor.width-diameter)/2,top:anchor.top+(anchor.height-diameter)/2,width:diameter,height:diameter};
 const maxW=viewport?.width,maxH=viewport?.height;
 if(!Number.isFinite(maxW)||!Number.isFinite(maxH)||maxW<=0||maxH<=0)return base;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const blockers=obstacles.filter(finiteRect);
 for(let step=10;step>=0;step--){
  const size=diameter*(1+step*.05);
  const minX=Math.max(0,base.left+diameter-size),maxX=Math.min(base.left,maxW-size);
  const minY=Math.max(0,base.top+diameter-size),maxY=Math.min(base.top,maxH-size);
  if(minX>maxX||minY>maxY)continue;
  const cx=base.left+(diameter-size)/2,cy=base.top+(diameter-size)/2;
  const xs=[clamp(cx,minX,maxX),minX,maxX],ys=[clamp(cy,minY,maxY),minY,maxY];
  let best=null,bestShift=Infinity;
  for(const left of xs)for(const top of ys){
   const candidate={left,top,width:size,height:size};
   if(blockers.some(b=>overlap(candidate,b)>overlap(base,b)+.25))continue;
   const shift=(left-cx)**2+(top-cy)**2;if(shift<bestShift){best=candidate;bestShift=shift;}
  }
  if(best)return best;
 }
 return base;
}

/** Place the existing controls near the measured HUD without covering another
 * visible control. In a tiny layout try screen edges before moving upward. */
export function fitLiveAvatarDock(viewport, anchor, obstacles=[]){
 const width=148,height=44,margin=8;
 const maxX=viewport.width-width-margin,maxY=viewport.height-height-margin;
 const safeX=Math.max(margin,maxX),safeY=Math.max(margin,maxY);
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const idealLeft=clamp((viewport.width-width)/2,margin,safeX);
 const idealTop=clamp(anchor.top-height-margin,margin,safeY);
 const xs=[idealLeft,margin,safeX,clamp(anchor.left,margin,safeX)];
 const ys=[idealTop,margin,safeY];
 const blockers=obstacles.filter(finiteRect);
 for(const b of blockers){xs.push(clamp(b.left-width-margin,margin,safeX),clamp(b.left+b.width+margin,margin,safeX));ys.push(clamp(b.top-height-margin,margin,safeY),clamp(b.top+b.height+margin,margin,safeY));}
 let best=null,bestCost=Infinity;
 for(const left of xs)for(const top of ys){
  const r={left,top,width,height};
  const covered=blockers.reduce((sum,b)=>sum+overlap(r,b),0);
  const cost=covered*1e6+(left-idealLeft)**2+(top-idealTop)**2;
  if(cost<bestCost){bestCost=cost;best=r;}
 }
 return best;
}

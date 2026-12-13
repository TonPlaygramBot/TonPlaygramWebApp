import {Color} from 'three';

// A single framed roof light or solar hot-water unit. Fit all four corners
// inside one actual roof triangle, even when a surveyed wall is skewed.
export function roofFitting(eaves,peaks,seed,occupied) {
  const choice=(Math.imul(seed^(seed>>>16),0x9e3779b1)>>>16)%7;
  if (choice<5) return;
  const solar=choice===6;
  const w=solar ? .89 : .55, h=solar?1.09:.74;
  let score=-Infinity, fitting;
  for (let i=0;i<eaves.length;i++) {
    if (occupied===i) continue;
    const a=eaves[i], b=eaves[(i+1)%eaves.length], c=peaks[i];
    const dx=b[0]-a[0], dz=b[2]-a[2], span=Math.hypot(dx,dz);
    const ux=dx/span, uz=dz/span;
    const along=(c[0]-a[0])*ux+(c[2]-a[2])*uz;
    const depth=(c[0]-a[0])*uz-(c[2]-a[2])*ux;
    const rise=c[1]-a[1], run=Math.hypot(depth,rise);
    if (Math.abs(depth)<2 || rise<.6 || span<3.2) continue;
    // Positive Z faces south in the shared map. Keep the collector on
    // a sun-facing pitch and the smaller windows clear of the chimney.
    const sign=Math.sign(depth), south=ux*sign;
    if (solar && south<.38) continue;
    const t=.46, low=t-(h+.24)/run, high=t+(h+.24)/run;
    if (low<.05 || high>.94 || high*rise+(solar ? .48 : .16)>2.08) continue;
    const left=Math.max(low*along,high*along);
    const right=span+Math.min(low*(along-span),high*(along-span));
    if (right-left<2*w+.5) continue;
    const weight=solar?south:span+Math.abs(depth);
    if (weight<=score) continue;
    score=weight;
    const u=(left+right)/2, v=t*depth;
    fitting={solar,w,h,side:i,
      origin:[a[0]+ux*u+uz*v,a[1]+t*rise,a[2]+uz*u-ux*v],
      // Right handed basis. Local Z is the outward roof normal.
      across:[ux*sign,0,uz*sign],
      up:[uz*depth/run,rise/run,-ux*depth/run],
      normal:[-uz*sign*rise/run,Math.abs(depth)/run,ux*sign*rise/run]};
  }
  return fitting;
}

export function appendGlazing(fit,x0,z0,points,colors,uv) {
  const {solar,w,h,origin,across,up,normal}=fit;
  const c=new Color();
  function emit([u,v,d],gain) {
    points.push(origin[0]-x0+across[0]*u+up[0]*v+normal[0]*d,
      origin[1]+up[1]*v+normal[1]*d,origin[2]-z0+across[2]*u+up[2]*v+normal[2]*d);
    colors.push(c.r*gain,c.g*gain,c.b*gain);
    uv.push(.02,.03);
  }
  function quad(a,b,d,e,tint,lo=1,hi=1) {
    c.setHex(tint);
    emit(a,lo);emit(b,lo);emit(d,hi);
    emit(a,lo);emit(d,hi);emit(e,hi);
  }
  function pane(x,y,r,t,d,tint,lo=1,hi=1) {
    quad([x,y,d],[r,y,d],[r,t,d],[x,t,d],tint,lo,hi);
  }
  const rim=solar?0xc6c7bb:0x756e60;
  const edge=[[-w,-h],[w,-h],[w,h],[-w,h]];
  for (let i=0;i<4;i++) {
    const a=edge[i],b=edge[(i+1)%4];
    quad([...a,-.015],[...b,-.015],[...b,.117],[...a,.117],rim,.19,.86);
  }
  pane(-w,-h,w,h,.117,rim);
  pane(.04-w,.04-h,w-.04,h-.04,.126,0x202a32);
  for (const sign of [-1,1]){
    const x=sign<0 ? .086-w : .025, r=sign<0?-.025:w-.086;
    pane(x,.086-h,r,h-.086,.139,solar?0x31546a:0x62879a,.58,1.5);
    // Thin reflective strips following the tubes under the glass.
    if (solar) for (let i=1;i<5;i++) {
      const q=x+i*(r-x)/5;
      pane(q,.086-h,q+.018,h-.26,.146,0x829699,.47,.98);
    }
  }
  if (!solar) return;
  // Horizontal enamel cylinder with shaded ends, seated on the top rail.
  const y=h-.22, d=.29, radius=.186;
  const arc=i=>[y+radius*Math.cos(i*Math.PI/4),d+radius*Math.sin(i*Math.PI/4)];
  for (let i=0;i<8;i++) {
    const a=arc(i), b=arc(i+1);
    quad([-w,...a],[-w,...b],[w,...b],[w,...a],0xebe5d6,.88,1.05);
    c.setHex(0x72797a);
    for (const sign of [-1,1]) {
      emit([sign*w,y,d],.66);
      emit([sign*w,...(sign>0?a:b)],1);
      emit([sign*w,...(sign>0?b:a)],1);
    }
  }
}

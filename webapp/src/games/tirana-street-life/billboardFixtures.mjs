// Original city posters only. The surveyed stores own their own logos;
// neither date nor proximity gives a tenant ownership of a roadside panel.
const themes = ['clock', 'lake', 'pyramid', 'dajti'];
const metal = 0x455055, trim = 0x838c8c, dark = 0x263035, warm = 0xffdaa0;

function frame(parts) {
  return (color,x,y,z,w,h,d,lit=false) => {
    const bar = {shape:'box',color,p:[x,y,z],s:[w,h,d]};
    if (lit) bar.awningGlow = true;
    parts.push(bar);
  };
}

export function roadsideBillboard(site) {
  const parts = [], box = frame(parts);
  // Preserve the authored posts and envelope, including the 2.05 m underside.
  for (const x of [-1.12,1.12]) {
    parts.push({shape:'cylinder',color:metal,p:[x,1.08,0],s:[.065,2.14,.065]});
    box(0x9b9b90,x,.1,0,.31,.22,.31);
    box(dark,x,.245,0,.23,.07,.23);
    box(trim,x,1.985,0,.19,.13,.17);
  }
  box(dark,0,3,0,3.55,1.9,.16);
  for (const side of [-1,1]) {
    box(metal,side*1.745,3,0,.06,1.9,.197);
    box(trim,0,3+side*.92,0,3.55,.06,.2);
  }
  // A narrow return on both sides of the cap carries the downlights.
  // These join the existing close-range emissive strip batch.
  for (const x of [-1.19,1.19]) {
    box(metal,x,4.01,0,.063,.16,.62);
    for (const side of [-1,1]) {
      box(metal,x,4,side*.31,.51,.086,.155);
      box(warm,x,3.949,side*.31,.454,.022,.124,true);
    }
  }
  const index = /^authored-ad-(\d+)$/.exec(site.id)?.[1];
  const text = site.name || 'TIRANË';
  const signs = [0,Math.PI].map((yaw,i) => ({
    text,p:[0,3,yaw ? -.091 : .091],s:[3.4,1.76,1],bg:'#97363c',fg:'#faf2da',yaw,
    ...(index !== undefined && text === 'TIRANË' ?
      {plain:true,poster:themes[(Number(index)+i)%themes.length]} : {})
  }));
  return {parts, signs};
}

export function facadeFrame(site,depth) {
  const {width:w,height:h,y,poster} = site;
  const parts = [], box = frame(parts);
  const LED = poster === 'led', wrap = poster === 'coast';
  box(wrap ? 0x686963 : dark,0,y,depth,w,h,.172);
  // Recess the image into a slender aluminium lip. Standoffs behind
  // the two large panels connect their measured offsets to the host.
  for (const side of [-1,1]) {
    box(LED ? dark : trim,0,y+side*(h/2-.032),depth+.075,w,.064,.048);
    box(wrap ? trim : metal,side*(w/2-.032),y,depth+.075,.064,h-.13,.048);
    if (depth > .1) {
      box(metal,side*w*.405,y,(depth-.086)/2,.13,h-.26,depth-.086);
      for (const end of [-1,1]) {
        box(dark,side*w*.405,y+end*h*.45,.034,.42,.33,.068);
      }
    }
  }
  if (wrap) {
    // Banner hem and evenly spaced tension clips, with no LED strips.
    for (let i=-3;i<=3;i++) for (const side of [-1,1])
      box(metal,i*w/7,y+side*(h/2-.055),depth+.103,.1,.11,.024);
  } else if (!LED) {
    for (const x of [-w*.33,0,w*.33]) {
      box(metal,x,y+h/2+.03,depth+.212,.065,.06,.42);
      box(metal,x,y+h/2-.015,depth+.405,.58,.092,.15);
      box(warm,x,y+h/2-.073,depth+.405,.51,.026,.13,true);
    }
  }
  return parts;
}

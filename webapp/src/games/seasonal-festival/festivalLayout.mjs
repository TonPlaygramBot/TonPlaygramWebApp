// Fictional seasonal venue coordinates in metres; deliberately not a map of a real plaza.
export const FESTIVAL = Object.freeze({ringRadius:37.5, pavilionWidth:9.2, pavilionDepth:7.2, pavilionHeight:5.2, treeRadius:4.2, outerRadius:47.5, approachRadius:1.6});
const slugs=Object.freeze(['tabletennisroyal','tennisroyal','kartroyale','tiranastreets','texasholdem','domino-royal','poolroyale','snookerroyale','airhockey','snake','murlanroyale','chessbattleroyal','checkersbattleroyal','fourinrowroyale','ludobattleroyal']);
const exactRoute=s=>`/games/${s}/lobby`;
export function createFestivalLayout(catalog){
  if(!Array.isArray(catalog))throw Error('Expected current public games catalog');
  const checked=slugs.map((slug,i)=>{
    const matches=catalog.filter(c=>c.slug===slug);
    if(matches.length!==1||matches[0].route!==exactRoute(slug))throw Error(`Catalog lobby mismatch: ${slug}`);
    const {name,route,image,category}=matches[0];
    if(typeof name!=='string'||!name||typeof image!=='string'||!image.startsWith('/assets/')||image.includes('..')||image.includes('\\')||/[?#]/.test(image))throw Error(`Invalid public catalog data: ${slug}`);
    const angle=i*2*Math.PI/slugs.length;
    const x=Math.sin(angle)*FESTIVAL.ringRadius,z=Math.cos(angle)*FESTIVAL.ringRadius;
    // Local pavilion +Z faces toward central tree. Front entrance 3m along the inward axis.
    const yaw=angle+Math.PI;
    return Object.freeze({slug,name,route,image,category,angle,x,z,yaw,
      doorX:x-Math.sin(angle)*4.15,doorZ:z-Math.cos(angle)*4.15});
  });
  if(catalog.length!==checked.length)throw Error('Festival catalog changed; review before adding new titles');
  return Object.freeze(checked);
}
export function localPoint(p,x,z){const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);return {u:c*dx-s*dz,v:s*dx+c*dz};}
export function walkableFestival(layout,x,z,radius=.28){
  if(![x,z,radius].every(Number.isFinite)||radius<0||Math.hypot(x,z)<FESTIVAL.treeRadius+radius||Math.hypot(x,z)>FESTIVAL.outerRadius-radius)return false;
  for(const p of layout){const {u,v}=localPoint(p,x,z),w=FESTIVAL.pavilionWidth/2,d=FESTIVAL.pavilionDepth/2;
    // Front is open: walkable interior, fixed posts and back/display obstruction only.
    if(Math.abs(u)<w+radius&&Math.abs(v)<d+radius){
      if(Math.abs(u)>=w-.25-radius||v<=-d+.25+radius)return false;
      if(v<-d+2.80+radius&&Math.abs(u)<w-.65+radius)return false; // display zone
    }
  }return true;
}
export function nearbyPavilion(layout,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return null;
  return layout.find(p=>Math.hypot(x-p.doorX,z-p.doorZ)<=FESTIVAL.approachRadius)??null;
}
// Host supplies neutral session enter/return adapters. No automatic navigation,
// no direct start/match, no account/spend/reward operations.
export function createFestivalNavigator(layout,{openLobby,returnToCity}={}){
  if(typeof openLobby!=='function'||typeof returnToCity!=='function')throw Error('Festival host adapters required');
  let state='walking';let sequence=0;let active=null;
  return Object.freeze({
    get state(){return state},
    enter(slug,x,z){
      if(state!=='walking')return null;
      const p=nearbyPavilion(layout,x,z);if(!p||p.slug!==slug||p.route!==exactRoute(slug)||!slugs.includes(slug))return null;
      const ticket=Object.freeze({id:++sequence,slug,doorX:p.doorX,doorZ:p.doorZ});active=ticket;state='lobby';
      try{openLobby(p.route,ticket);return ticket}catch(e){state='walking';active=null;throw e}
    },
    returned(ticket){if(state!=='lobby'||ticket!==active)return false;state='walking';active=null;return true},
    leave(){if(state!=='walking')return false;state='leaving';try{returnToCity();return true}catch(e){state='walking';throw e}},
    dispose(){state='disposed';active=null}
  });
}

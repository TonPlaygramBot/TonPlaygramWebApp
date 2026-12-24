import {FestivalVenue} from './FestivalVenue.mjs';
import {createFestivalLayout} from './festivalLayout.mjs';
// Standalone opt-in neutral preview only. Host retains original lobby navigation,
// readiness/rememberLaunch semantics, maps, character controllers and account flows.
export function catalogLaunchPlan(catalog,slug,{requireGamePacks=false,appReady=false}={}){
  if(typeof requireGamePacks!=='boolean'||typeof appReady!=='boolean')throw Error('Explicit readiness flags required');
  const layout=createFestivalLayout(catalog),p=layout.find(q=>q.slug===slug);
  if(!p)return null;
  const game=catalog.find(g=>g.slug===slug);
  const packRequired=requireGamePacks&&game.offlinePack!==false&&!appReady;
  return Object.freeze({slug,route:game.route,to:packRequired? '/?returnTo='+encodeURIComponent(game.route)+'#app-download':game.route,
    reloadDocument:!packRequired&&Boolean(game.standalone),packRequired});
}
export function createFestivalPreview(catalog,{requestCatalogLaunch,returnToHost,readReadiness, labelFactory=null,loadLogo=null}={}){
  if(typeof requestCatalogLaunch!=='function'||typeof returnToHost!=='function'||typeof readReadiness!=='function')throw Error('Existing catalog and return adapters required');
  createFestivalLayout(catalog);
  let x=0,z=9,dead=false,active=null;
  const venue=new FestivalVenue(catalog,{labelFactory,loadLogo,openLobby(route,ticket){
    const readiness=readReadiness();
    if(!readiness||typeof readiness.requireGamePacks!=='boolean'||typeof readiness.appReady!=='boolean')throw Error('Host readiness not available');
    const plan=catalogLaunchPlan(catalog,ticket.slug,readiness);
    if(!plan||route!==plan.route)throw Error('Invalid catalog lobby');
    // Host must synchronously request the existing route (including any
    // download gate and normal Games launch record), not auto-start a game.
    const accepted=requestCatalogLaunch(plan,ticket);
    if(accepted!==true)throw Error('Host declined or did not synchronously acknowledge launch');
    active=ticket;
  },returnToCity(){
    if(returnToHost()!==true)throw Error('Host did not acknowledge neutral return');
  }});
  const snapshot=()=>Object.freeze({x,z,state:venue.navigator.state,nearby:venue.nearby(x,z)?.slug??null});
  const move=(dx,dz,seconds)=>{
    if(dead||venue.navigator.state!=='walking'||![dx,dz,seconds].every(Number.isFinite)||seconds<=0)return snapshot();
    const mag=Math.hypot(dx,dz);if(!mag)return snapshot();
    const length=Math.min(.1,seconds)*2.2*Math.min(1,mag),parts=Math.max(1,Math.ceil(length/.10));
    const a=dx/mag*length/parts,b=dz/mag*length/parts;
    for(let i=0;i<parts;i++){
      if(venue.walkable(x+a,z+b,.28)){x+=a;z+=b;}
      else if(venue.walkable(x+a,z,.28))x+=a;
      else if(venue.walkable(x,z+b,.28))z+=b;
    }
    return snapshot();
  };
  return Object.freeze({group:venue.group,layout:venue.layout,snapshot,move,
    enter(slug){if(dead)return null;return venue.enter(slug,x,z)},
    returned(ticket){if(dead||ticket!==active||!venue.returnFromLobby(ticket))return false;x=ticket.doorX;z=ticket.doorZ;active=null;return true},
    leave(){return !dead&&venue.leave()},
    dispose(){if(dead)return;dead=true;active=null;venue.dispose()}});
}

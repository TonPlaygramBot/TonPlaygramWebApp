import { districts, toLocal, toWorld, refreshGuide } from './cityWalk.mjs';
import { planWalk } from './photoWalks.mjs';
import { mediaBay } from './newsroom.mjs';

// A two-frame dispatch. Subjects are the existing crew, their van and the
// street gathering. Coordinates always belong to the selected district.
export const stories = [
  { title:'Sheshi me shumë zëra', subjects:['wide','press'], copy:'Në shesh, kamerat ndjekin ritmin e turmës.' },
  { title:'Pas kamerës', subjects:['press','van'], copy:'Nga Piramida, pamjet mbërrijnë në studion e lëvizshme.' },
  { title:'Një frymë te parku', subjects:['wide','van'], copy:'Në buzë të parkut, ekipi i medias bën një ndalesë.' },
  { title:'Skena e rrugës', subjects:['van','wide'], copy:'Sot shfaqja vazhdon në rrugicën pranë teatrit.' },
  { title:'Nga Toptani drejtpërdrejt', subjects:['van','press'], copy:'Mes kalimtarëve, reporteri gjen këndin e radhës.' },
  { title:'Bulevardi në lëvizje', subjects:['press','wide'], copy:'Kamera hapet nga reporteri te njerëzit në bulevard.' },
  { title:'Lajmet nga perëndimi', subjects:['wide','press'], copy:'Rruga e Durrësit sjell një tjetër zë në kronikën e qytetit.' }
];
/** @type {Record<string,{label:string,y:number,limit:number,seconds:number}>} */
const subjects = {
  press: { label:'Turi Press', y:1.48, limit:17, seconds:1.4 },
  van: { label:'Furgoni i medias', y:1.3, limit:21, seconds:1.25 },
  wide: { label:'Panoramë e tubimit', y:1.55, limit:26, seconds:1.75 }
};

const wrap = angle => Math.atan2(Math.sin(angle),Math.cos(angle));
const bound = x => Math.max(0, Math.min(1,x));
/** @typedef {{score:number, image:string}} Print */
/** @typedef {{score:number, prints:Print[], hour:string, weather:string}} Story */
export function createReportage() {
  return {
    district:-1, index:0, lens:false, progress:0, quality:0, flash:0, bonus:0,
    published:false, rewarded:new Set(), best:false,
    walk:/** @type {null|{index:number, stops:number[], meters:number, pages:Story[], wait:number}} */(null),
    previous:/** @type {null|{kind:string,pitch:number,zoom:number}} */(null),
    shots:/** @type {Print[]} */([]),
    album:/** @type {(Story|null)[]} */(stories.map(()=>null)),
    pending:/** @type {Print|null} */(null),
    storeFailed:false, stored:false
  };
}

export function closeLens(s) {
  const r=s.tour?.report;
  if (!r?.lens) return;
  if (r.previous) Object.assign(s.session.camera,r.previous);
  r.lens=false;
  r.previous=null;
  r.progress=r.quality=0;
}

// Changing a route cancels an unfinished pair. Published entries remain.
export function stopReport(s) {
  const r=s.tour?.report;
  if (!r) return;
  closeLens(s);
  r.walk=null;
  r.district=-1;
  r.index=0;
  r.shots=[];
  r.published=false;
  r.bonus=r.flash=0;
}

export function assignReport(s,id,depart) {
  const r=s.tour?.report;
  if (!r || !Number.isInteger(id) || !stories[id] || s.outcome ||
    s.contact.risk || s.tour.ride.active>=0 || !depart(s,id)) return false;
  closeLens(s);
  if (id!==r.district || r.published) {
    r.walk=null;
    r.index=0;
    r.shots=[];
    r.bonus=r.flash=0;
    r.published=r.best=false;
  }
  r.district=id;
  return true;
}

// Start fresh, including at an already photographed stop. The roll records
// this walk only. High scores and rewards stay in their original owners.
export function startPhotoWalk(s,index,distances,depart) {
  const plan=planWalk(index,distances);
  if(!plan || !assignReport(s,plan.stops[0],depart))return false;
  const r=s.tour.report;
  r.shots=[];
  r.index=r.bonus=r.flash=0;
  r.walk={...plan,pages:[],wait:0};
  return true;
}

function advancePhotoWalk(s,r,dt) {
  const w=r.walk;
  if (!w || w.pages.length>=w.stops.length || !inStreet(s,r)) return;
  w.wait=Math.max(0,w.wait-dt);
  if (w.wait>0)return;
  // The marching frame, camera yaw and player never move at a handoff.
  // Restore the previous camera before publishing the next compass bearing.
  closeLens(s);
  r.district=s.tour.destination=w.stops[w.pages.length];
  r.index=r.bonus=r.flash=0;
  r.shots=[];
  r.published=r.best=false;
  refreshGuide(s.tour,s.player);
  s.tour.time=0;
}

function inStreet(s,r) {
  return !s.outcome && s.tour.walking && s.tour.destination===r.district &&
    s.tour.ride.active<0 && !s.contact.risk && !s.stagger &&
    s.session.camera.kind!=='spectator';
}

export function reportSubject(t) {
  const r=t?.report;
  if (!r || r.district<0 || r.published || !t.walking) return null;
  const id=r.district;
  const kind=stories[id].subjects[r.index];
  const crew=t.life.records[id]?.field.press;
  if (!crew) return null;
  const a=kind==='press' ? crew.crew[0] : kind==='van' ? mediaBay : {x:0,z:-12};
  const subject=subjects[kind];
  const pos=toLocal(t.district,toWorld(id,{x:a.x,z:a.z,y:subject.y}));
  return { ...subject, ...pos, height:pos.y, kind };
}

export function framing(s) {
  const t=s.tour,r=t?.report;
  if (!r || r.district<0 || r.published || !inStreet(s,r)) return null;
  const point=reportSubject(t);
  if (!point) return null;
  const camera=s.session.camera, p=s.player;
  const dx=point.x-p.x,dz=point.z-p.z;
  const distance=Math.hypot(dx,dz);
  const heading=wrap(Math.atan2(dx,-dz)-camera.yaw);
  const tilt=Math.atan2(point.height-t.y-1.605,distance)-camera.pitch;
  const speed=Math.hypot(p.vx,p.vz);
  const home=toLocal(r.district,toWorld(t.district,p));
  const near=Math.hypot(home.x,Math.max(home.z,-70-home.z,0))<=16 && distance<point.limit+5;
  const error=Math.hypot(heading,tilt)*camera.zoom;
  const hint=distance>point.limit ? 'Afrohu' :
    distance<(point.kind==='wide'?5:1.65) ? 'Bëj një hap prapa' :
    Math.abs(heading)*camera.zoom>.155 ? (heading>0?'Kthehu djathtas':'Kthehu majtas') :
    error>.19 ? (tilt>0?'Ngrije kamerën':'Ule kamerën') :
    speed>1.35 ? 'Ndalo për pak' : '';
  return {distance,heading,tilt,error,near,hint,subject:point.label,seconds:point.seconds};
}

export function toggleLens(s) {
  const r=s.tour?.report;
  if (!r) return false;
  if (r.lens) { closeLens(s); return true; }
  if (!framing(s)?.near) return false;
  const c=s.session.camera;
  r.previous={kind:c.kind,pitch:c.pitch,zoom:c.zoom};
  Object.assign(c,{kind:'first',pitch:-.05,zoom:1});
  r.lens=true;
  return true;
}

function expose(s,r) {
  // The UI may read back this *one* rendered frame. Progress and rewards
  // are simulation-owned and still work if no drawing buffer is available.
  const print={score:Math.round(55+45*bound(r.quality)),image:''};
  r.shots.push(print);
  r.pending=print;
  r.index++;
  r.flash=.68;
  r.progress=r.quality=0;
  s.events.push('shutter');
  if (r.index<2) return;
  const score=r.shots[0].score+print.score;
  const old=r.album[r.district];
  r.best=!old || old.score<score || (old.score===score && old.prints.some(p=>!p.image));
  const page={score,prints:r.shots.slice(),hour:s.session.hour,weather:s.session.weather};
  if(r.walk){
    r.walk.pages.push(page);
    r.walk.wait=2.15;
  }
  if (r.best) {
    r.album[r.district]=page;
    r.stored=false;
  }
  r.published=true;
  if (!r.rewarded.has(r.district)) {
    r.bonus=r.rewarded.size===stories.length-1 ? 20 : 8;
    r.rewarded.add(r.district);
    s.boost=Math.max(s.boost,r.bonus);
    s.stamina=Math.min(100,s.stamina+30);
  }
  s.events.push('encore');
}

// Use the ordinary campaign clock. Drift erodes the recording, whereas
// opening another mode, leaving the district or driving closes the lens.
export function stepReport(s,dt) {
  const r=s.tour?.report;
  if (!r || r.district<0 || !(dt>0)) return;
  r.flash=Math.max(0,r.flash-dt);
  if (r.published && r.walk) advancePhotoWalk(s,r,dt);
  if (!r.lens) return;
  if (!inStreet(s,r)) { closeLens(s); return; }
  if (r.published) {
    if (!r.flash) closeLens(s);
    return;
  }
  if (r.flash) return;
  const f=framing(s);
  if (!f?.near) { closeLens(s); return; }
  if (f.hint) {
    const previous=r.progress;
    r.progress=Math.max(0,r.progress-1.4*dt);
    r.quality*=previous ? r.progress/previous : 0;
    return;
  }
  const take=Math.min(1-r.progress,dt/f.seconds);
  r.progress+=take;
  r.quality+=take*bound(1-f.error/.19);
  if (r.progress>=1-1e-9) expose(s,r);
}

export function reportReadings(s) {
  /** @type {ReturnType<typeof createReportage>|null} */
  const r=s.tour?.report;
  if (!r) return null;
  const count=r.album.filter(Boolean).length;
  const total=r.album.reduce((sum,a)=>sum+(a?.score??0),0);
  return {
    district:r.district,index:r.index,lens:r.lens,progress:r.progress,
    published:r.published,flash:r.flash>0,bonus:r.bonus,best:r.best,
    score:r.shots.reduce((sum,a)=>sum+a.score,0),
    count,total,album:r.album,storeFailed:r.storeFailed,
    walk:r.walk ? { ...r.walk,pages:r.walk.pages.slice(),
      score:r.walk.pages.reduce((n,p)=>n+p.score,0),
      done:r.walk.pages.length===r.walk.stops.length } : null,
    frame:framing(s)
  };
}

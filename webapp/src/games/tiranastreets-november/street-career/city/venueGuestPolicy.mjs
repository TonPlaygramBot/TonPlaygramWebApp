import {WEST_COURT} from './venueSites.mjs';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
/** Existing outdoor recreation plaza, not a simulated or targetable NPC. */
export const GUEST_ANCHORS=Object.freeze([
  {x:WEST_COURT.x+0.8,z:WEST_COURT.z-WEST_COURT.w/2-2.0},
  {x:WEST_COURT.x-1.4,z:WEST_COURT.z-WEST_COURT.w/2-2.0}
].map(Object.freeze));
export function guestAtVisit(seed) {
 return VENUE_GUESTS[((seed>>>0)%VENUE_GUESTS.length)];
}
// Only separately validated, reduced pair variants are admitted here. Originals
// remain in the existing solo catalog for provenance and untouched usage.
export const GUEST_PAIRS=Object.freeze([
 Object.freeze([
 Object.freeze({id:'venue-guest-2',url:'/assets/tirana-streets/population/venue-guests/ana-duo.glb',bytes:2985932,sha256:'698d818002c256cb9137b601cc7ef51198d3bd7a69f0bd4e9efc118c5c7faa2b',triangles:21989,joints:22,textureMiB:14.667}),
 Object.freeze({id:'venue-guest-4',url:'/assets/tirana-streets/population/venue-guests/arvina-duo.glb',bytes:2846152,sha256:'31b9fb952fd3dd22365c36a03a28ee82b14914a11729d0db93eaefa1e3933a30',triangles:21989,joints:22,textureMiB:14.667})
 ]),
 Object.freeze([ Object.freeze({"id":"venue-guest-13","url":"/assets/tirana-streets/population/venue-guests/llani-duo.glb","bytes":2782388,"sha256":"092d18af502fcc5965c2f897bc40d45f177149ae9d4e86d4ab3e6bc3b4a1be64","triangles":21990,"joints":22,"textureMiB":14.667}),
 Object.freeze({"id":"venue-guest-14","url":"/assets/tirana-streets/population/venue-guests/andi-duo.glb","bytes":2937256,"sha256":"30398b0ce3b46bf40db0217a682269c7640ef0f18ad3f5c769715e2199039e42","triangles":21990,"joints":22,"textureMiB":14.667})
 ]),
 Object.freeze([ Object.freeze({"id":"venue-guest-15","url":"/assets/tirana-streets/population/venue-guests/kristin-duo.glb","bytes":2465692,"sha256":"3df96735196d69ef990bf3e105b79e935f7312388dea584857167a09264a4937","triangles":21990,"joints":22,"textureMiB":14.667}),
 Object.freeze({"id":"venue-guest-16","url":"/assets/tirana-streets/population/venue-guests/armenisa-duo.glb","bytes":3565300,"sha256":"70448c5b7b0a6b7ff2727c20931a8c536516245cf16b8c13d809ed53e14bb6e3","triangles":21987,"joints":22,"textureMiB":14.667})
 ])
]);
export function guestVisit(seed) {
 const solo=guestAtVisit(seed);
 return GUEST_PAIRS.find(pair=>pair.some(a=>a.id===solo.id))??[solo];
}

// Explicit visual-only cast selection. Preserve the existing bounded single/pair visit.
export const PEACEFUL_CAST=Object.freeze([
  {
    "id": "venue-guest-1",
    "label": "Agron Jemini"
  },
  {
    "id": "venue-guest-2",
    "label": "Ana Kodra · Arvina Lleshi"
  },
  {
    "id": "venue-guest-3",
    "label": "Arben Kola"
  },
  {
    "id": "venue-guest-5",
    "label": "Bora Mitrovica"
  },
  {
    "id": "venue-guest-6",
    "label": "Edison Lika"
  },
  {
    "id": "venue-guest-7",
    "label": "Iris Kola"
  },
  {
    "id": "venue-guest-8",
    "label": "Hekuran Golem"
  },
  {
    "id": "venue-guest-9",
    "label": "Baca"
  },
  {
    "id": "venue-guest-10",
    "label": "Ani Marku"
  },
  {
    "id": "venue-guest-11",
    "label": "Arbër Yzeiraj"
  },
  {
    "id": "venue-guest-12",
    "label": "Moku"
  },
  {
    "id": "venue-guest-13",
    "label": "Llani Dogjani · Andi Dogjani"
  },
  {
    "id": "venue-guest-15",
    "label": "Kristin Ndini · Artenisa Sakica"
  }
].map(Object.freeze));
export function peacefulCastPreference(value){return typeof value==='string'&&PEACEFUL_CAST.some(p=>p.id===value)?value:null;}
export function peacefulCastSeed(preference,randomSeed){
 const selected=peacefulCastPreference(preference);
 const index=selected?VENUE_GUESTS.findIndex(g=>g.id===selected):-1;
 return index>=0?index:randomSeed>>>0;
}
// Round-robin when no explicit preference is selected. The first visit may
// start at any position, then every group appears once before repeating.
export function nextPeacefulCast(seed){
 const index=(seed>>>0)%PEACEFUL_CAST.length;
 const id=PEACEFUL_CAST[index].id;
 return {seed:peacefulCastSeed(id,0),next:(index+1)%PEACEFUL_CAST.length};
}
export function guestAllowed({active,high,hidden,solo,paused,freeRoam,player,nearDist,calm}) {
 return active===true&&high===true&&hidden===false&&solo===true&&paused===false&&freeRoam===true&&calm===true&&
  player?.health>0&&!player.carId&&!player.aircraftId&&!player.arrest&&!player.wanted&&
  (!player.weapon||player.weapon==='punch')&&!player.input?.fire&&Number.isFinite(nearDist)&&nearDist<24;
}
export function guestAnchors(world,ground,count,clear=()=>true) {
 if(count!==1&&count!==2)return null;
 const usable=[];
 for(const p of GUEST_ANCHORS){
  const base=ground(p.x,p.z);
  if(!Number.isFinite(base))continue;
  const y=world.surface(p.x,p.z,base+.35),anchor={...p,y};
  if(Number.isFinite(y)&&Math.abs(y-base)<=.35&&world.clearance({...anchor,y:y+.02},1.9,.45)&&clear(anchor))usable.push(anchor);
 }
 return usable.length>=count?usable.slice(0,count):null;
}
export function guestAnchor(world,ground) {
 return guestAnchors(world,ground,1)?.[0]??null;
}

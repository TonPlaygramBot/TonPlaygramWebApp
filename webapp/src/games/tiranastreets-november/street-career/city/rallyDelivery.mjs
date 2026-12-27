import { eventSites, marchDistance, openCityEvents } from './events.mjs';

// Parcel contents are local to the receiving crowd. They are neither Turi's
// equipped slot nor a wallet item. Save only the route and the parcel type.
export const parcels = [
  { kind:'flare', name:'Flaka', xp:32 },
  { kind:'nova', name:'Fireworks', xp:32 },
  { kind:'mask', name:'Masks', xp:28 },
  { kind:'goggles', name:'Goggles', xp:28 }
];
const contents=kind=>parcels.find(p=>p.kind===kind);

export function normalizeParcel(raw,hosts) {
  return raw && hosts.some(h=>h.id===raw.from) && contents(raw.kind) &&
    Number.isInteger(raw.district) && eventSites[raw.district]
    ? {from:raw.from, district:raw.district, kind:raw.kind} : null;
}

// Repeat visits rotate through all seven districts. Revalidate the displayed
// destination on collection but never expire cargo already in transit.
export function deliveryOffers(city,from,now) {
  if (city.job || city.parcel || !city.contacts?.[from]) return [];
  const sites=openCityEvents(now,city).filter(e=>e.phase==='riot');
  const start=city.contacts[from].deliveries;
  return sites.length ? parcels.map((parcel,i)=>({...parcel,site:sites[(start+i)%sites.length]})) : [];
}

export function loadParcel(city,from,action,now) {
  const offer=deliveryOffers(city,from,now).find(p=>action===`parcel:${p.kind}:${p.site.district}`);
  if (!offer) return false;
  city.parcel={from,kind:offer.kind,district:offer.site.district};
  return true;
}

export function parcelStop(parcel) {
  const cargo=contents(parcel?.kind), site=eventSites[parcel?.district];
  return cargo && site ? {...cargo,site} : null;
}

export function handOverParcel(city,player,march) {
  const stop=parcelStop(city.parcel);
  if (!stop || !march || march.event.district!==stop.site.district ||
      !march.state.session?.config.career || !(marchDistance(stop.site,player)<=12) ||
      player.carId || player.aircraftId || player.arrest || !(player.health>0) || player.failed) return 0;
  let given=0;
  for (const a of march.state.session.crowd.agents) {
    if (a.faction!=='marcher' || a.helper || a.hidden || a.visible===false || a.held ||
        a.boarding || a.paired || a.rescue || a.duel.health<=0) continue;
    if (stop.kind==='mask' || stop.kind==='goggles') {
      if (a.supplies[stop.kind]) continue;
      a.supplies[stop.kind]=true;
    } else {
      const ammo=a.duel.ammo;
      if (ammo[stop.kind]>=2) continue;
      ammo[stop.kind]++;
    }
    if (++given===4) break;
  }
  return given;
}

import { normalizeParcel, loadParcel, handOverParcel, parcelStop } from './rallyDelivery.mjs';
import { openCityEvents, eventSites, localEvent, meters, validResult } from './events.mjs';

export const hosts = [
  ['blloku','Lira','Club manager','Billiards club','Brackets','Outgoing','Komuna e Parisit',15],
  ['pazari','Agim','Game collector','Board game café','Chess clocks','Patient','Tabakët',7],
  ['liqeni','Rina','Coach','Sports academy','Practice kits','Competitive','Sauk',6],
  ['piramida','Dren','Event producer','Gaming store','Guest passes','Curious','Ali Demi',10],
  ['lounge','Era','Photographer','Media studio','Photo proofs','Thoughtful','21 Dhjetori',17],
  ['racing','Beni','Mechanic','Garage','Team colours','Methodical','Lapraka',9]
].map(([id,name,role,business,task,character,home,hour])=>({id,name,role,business,task,character,home,hour}));
const hostFor = id => hosts.find(h => h.id === id);
const count = (n, max = 1e6) => Number.isSafeInteger(n) ? Math.max(0, Math.min(n, max)) : 0;
const day = 86400000;
export function periods(now) {
  const date = new Date(now);
  return { daily:Math.floor(now/day), weekly:Math.floor((now/day+3)/7),
    monthly:date.getUTCFullYear()*12+date.getUTCMonth(),
    seasonal:date.getUTCFullYear()*4+Math.floor(date.getUTCMonth()/3) };
}
export function normalizeCity(raw) {
  const v = raw?.version === 1 ? raw : {};
  const contacts = /** @type {Record<string, any>} */ ({});
  for (const h of hosts) {
    const old = v.contacts?.[h.id];
    contacts[h.id] = { met:old?.met === true, trust:count(old?.trust, 100), visits:count(old?.visits),
      deliveries:count(old?.deliveries), lastAt:count(old?.lastAt, 9e15),
      customers:count(old?.customers), income:count(old?.income, 1e7), promo:count(old?.promo,3) };
  }
  const job = v.job, last = v.last, leagues = /** @type {Record<string, any>} */ ({});
  for (const key of Object.keys(periods(0))) {
    const entry = v.leagues?.[key];
    if (Number.isSafeInteger(entry?.period)) leagues[key] = { period:entry.period, jobs:count(entry.jobs), xp:count(entry.xp) };
  }
  const results=eventSites.map(({district})=>{
    const saved=v.results?.[district];
    const entry=validResult(saved) && saved.district===district ? saved : last;
    return validResult(entry) && entry.district===district
      ? {serial:entry.serial,district,owner:entry.owner} : null;
  });
  const active=job && hostFor(job.from) && hostFor(job.to) && job.from!==job.to ? {from:job.from,to:job.to} : null;
  return {version:1, results, contacts, xp:count(v.xp), jobs:count(v.jobs),
    job:active, parcel:active ? null : normalizeParcel(v.parcel,hosts),
    leagues, trophies:count(v.trophies),
    last:validResult(last) ? results[last.district] : null,
    news:(Array.isArray(v.news) ? v.news : []).filter(n=>typeof n==='string').slice(0,12).map(n=>n.slice(0,140)) };
}
function record(city, text) {
  city.news.unshift(text);
  city.news.length = Math.min(city.news.length, 12);
}
export function resolveEvent(city, result) {
  if (!validResult(result)) return false;
  if (city.results[result.district]?.serial >= result.serial) return false;
  city.last = city.results[result.district] = { serial:result.serial, district:result.district, owner:result.owner };
  const site = eventSites[result.district];
  record(city, site.name + (result.owner === 'marchers' ? ' · The march took the square. Local organisers need supplies.' :
    ' · The gathering dispersed. Recovery deliveries are open.'));
  return true;
}
export function contactAt(city, venue, now) {
  const person = hostFor(venue.home ?? venue.id), memory = city.contacts[person.id];
  const shift = ((Math.floor(now / 3600000) + 1 - person.hour) % 24 + 24) % 24;
  const phase = localEvent(openCityEvents(now, city), venue, 225)?.phase || 'normal';
  const routine = phase === 'riot' ? 'Helping at the entrance' : phase === 'recovery' ? 'Restocking' :
    shift < 8 ? 'On shift' : shift < 12 ? 'Hosting friends' : 'Off shift';
  return { ...person, ...memory, phase, routine, mood:phase === 'riot' ? 'Concerned' :
    memory.trust >= 5 ? 'Warm' : memory.met ? 'Friendly' : 'Curious',
    next:hosts[(hosts.indexOf(person) + 1 + memory.deliveries % (hosts.length-1)) % hosts.length] };
}
export function offer(city, venue, venues, now) {
  const host = contactAt(city, venue, now);
  const to = venues.find(v=>v.id === (city.job?.from === host.id ? city.job.to : host.next.id));
  const relief = contactAt(city, to, now).phase === 'recovery';
  const pay = 25 + Math.floor(meters(venue,to)/100) + (relief ? 15 : 0) + Math.min(5, host.trust);
  return { to, pay, item:relief ? 'Recovery supplies' : host.task };
}
function sell(city, id, owned) {
  const business = city.contacts[id];
  const level=count(owned?.[id],3);
  if (!level) return;
  const customers = 1 + (business.promo ? 2 : 0);
  const income = customers * 12 * level;
  business.promo = Math.max(0, business.promo-1);
  business.customers += customers;
  business.income += income;
  city.xp += income;
  record(city, hostFor(id).business+' · '+customers+' guests · +'+income+' XP');
}

function creditDelivery(city,pay,now) {
  city.jobs++;
  city.xp += pay;
  for (const [key, period] of Object.entries(periods(now))) {
    const current = city.leagues[key];
    const table = current?.period === period ? current : { period, jobs:0, xp:0 };
    table.jobs++;
    table.xp += pay;
    if (key === 'weekly' && table.jobs === 5) city.trophies++;
    city.leagues[key] = table;
  }
}

export function finishRallyDelivery(city,player,march,action,now) {
  const stop=parcelStop(city.parcel);
  if (!stop) return false;
  if (action==='cancel') {
    city.parcel=null;
    return true;
  }
  const source=city.contacts[city.parcel.from];
  if (!source || action!=='deliver') return false;
  const given=handOverParcel(city,player,march);
  if (!given) return false;
  city.parcel=null;
  source.deliveries++;
  source.trust=Math.min(100,source.trust+2);
  creditDelivery(city,stop.xp,now);
  record(city,stop.site.name+' · '+stop.name+' delivered to '+given+' marchers · +'+stop.xp+' XP');
  return true;
}

// Local actions earn XP only. Paid benefits depend on the signed inventory.
export function actInCity(city, player, venue, venues, action, now, owned) {
  if (!venue || !hostFor(venue.id) || !venues.includes(venue) || !(meters(player, venue) <= venue.radius) ||
      player.carId || player.aircraftId || player.arrest || player.health <= 0 || player.failed) return false;
  const host = contactAt(city, venue, now), memory = city.contacts[venue.id];
  if (action === 'meet' && !memory.met) {
    memory.met = true;
    record(city, host.name+' · Meet me at '+venue.name+' for your first delivery.');
  } else if (typeof action==='string' && action.startsWith('parcel:')) {
    if (!loadParcel(city,venue.id,action,now)) return false;
    memory.met=true;
  } else if (action === 'accept' && host.met && !city.job && !city.parcel) {
    city.job = {from:host.id, to:host.next.id};
  } else if (action === 'deliver' && city.job?.to === host.id) {
    const source = venues.find(v=>v.id===city.job.from), from = city.contacts[source.id];
    const {pay,item} = offer(city, source, venues, now);
    city.job = null;
    from.deliveries++;
    memory.met = true;
    memory.trust = Math.min(100, memory.trust + 1);
    from.trust = Math.min(100, from.trust + 2);
    creditDelivery(city,pay,now);
    sell(city,source.id,owned);
    sell(city,host.id,owned);
    record(city, host.name+' received '+item.toLowerCase()+' · +'+pay+' XP');
  } else if (action === 'promote' && owned?.[host.id] && !host.promo) {
    memory.promo = 3;
    record(city, 'Local ad · '+host.business+' at '+venue.name+' is welcoming new guests.');
  } else return false;
  memory.lastAt = now;
  memory.visits++;
  return true;
}

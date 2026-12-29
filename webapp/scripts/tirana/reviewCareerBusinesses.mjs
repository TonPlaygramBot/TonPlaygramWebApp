// Offline checklist. A street name, brand, host sign or unanchored point is
// never sufficient evidence of a visitable doorway. Do not ship this in the app.
import { pathToFileURL } from 'node:url';
import { STREET_SOURCE } from '../../src/games/tirana-street-life/streetSourceData.mjs';
import { BUSINESS_SITES } from '../../src/games/tirana-city-source/businessSites.mjs';
import { auditCareerStorefronts } from './auditCareerStorefronts.mjs';

export function reviewBusinesses() {
  const { summary, rows } = auditCareerStorefronts();
  const seen = new Set(rows.map((r) => r.osm).filter(Boolean));
  const list = rows.map(({ id, name, street, trade, room, osm, simulatedHours }) => [
    name,
    street,
    trade,
    id,
    room ? 'entrance' : 'front',
    osm,
    !!simulatedHours
  ]);
  function append(site, id, category, group) {
    const osm = 'https://www.openstreetmap.org/' + id;
    if (seen.has(osm)) return;
    seen.add(osm);
    list.push([site.name?.trim() || null, site['addr:street'] || null, category, id, group, osm, false]);
  }
  for (const p of STREET_SOURCE.places) append(p.tags, p.id, p.tags.shop || p.category, 'poi');
  for (const p of BUSINESS_SITES.sites) append(p, p.sourceId, p.category, 'sign');
  return { summary, list };
}

// Uses ordinary Maps and Trustpilot URLs only on deliberate user clicks. Search results
// remain in Maps. Results are neither read nor used to train or build assets.
export function reviewPage({ list, summary }) {
  const rows = JSON.stringify(list).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="sq"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tirana 27 · Verifikimi i bizneseve</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:20px;max-width:1040px;background:#f5f4ee;color:#183431;font:15px/1.5 system-ui,sans-serif}
h1{font-size:clamp(24px,5vw,36px);line-height:1.15;margin:10px 0}header p{max-width:78ch}small{display:block;color:#466360}
nav,section,article{display:flex;align-items:center;flex-wrap:wrap;gap:10px}nav{padding:10px 0 18px}input,select,button,a{border:1px solid #bbc8c4;border-radius:8px;padding:10px 12px;color:inherit;background:white;font:inherit;max-width:100%}
input{flex:1;min-width:min(230px,100%)}article{padding:13px 0;border-top:1px solid #c9d3ce}article div{flex:1;min-width:min(275px,100%);overflow-wrap:anywhere}button{cursor:pointer}button:disabled{opacity:.5;cursor:auto}
a{text-decoration:none;color:#075544}article a:last-child{background:#125649;color:white}section{justify-content:space-between;padding:8px 0 18px}footer a{background:none;padding:0;border:0;text-decoration:underline}footer{padding-top:20px}
</style><header><small>TONPLAYGRAM · TIRANA 27 / CAREER</small><h1>Bizneset e Tiranës</h1>
<p>Arkivi përmban ${list.length} regjistrime, prej të cilave ${summary.candidates} janë kandidate për hyrje në lojë.
Një biznes mund të ketë disa regjistrime. Emrat, vendndodhjet dhe oraret mund të kenë ndryshuar.</p>
<p>Hap kërkimin në Google Maps për të kontrolluar emrin dhe degën. Lidhja është një kërkim, pa konfirmim nga Google. Për një vend të ri përdor kërkimin e lirë sipas rrugës ose llojit të aktivitetit.</p>
<p>Trustpilot mund të tregojë vetëm profilin e kompanisë. Kontrollo adresën para se ta lidhësh me një degë. Kërkimi sipas emrit nuk konfirmon as degën, as fotot e ambientit.</p>
</header><nav><input type="search" id="q" aria-label="Kërko" placeholder="Emri, rruga, aktiviteti ose ID"><select id="status" aria-label="Gjendja"><option value="">Të gjitha</option></select><a id="search" target="_blank" rel="noopener noreferrer">Kërko në Google Maps</a></nav>
<section><strong id="stat" aria-live="polite"></strong><div><button id="prev">Mbrapa</button> <button id="next">Më tej</button></div></section>
<main></main><footer><small>Burimi · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · ODbL 1.0 dhe përzgjedhjet e projektit. Ambientet janë interpretime 3D. Lista nuk përmban foto apo të dhëna të marra nga Google Maps.</small></footer>
<script>
const rows=${rows};
const labels={entrance:'Hyrje e mundshme',front:'Fasadë për kontroll',poi:'Pikë e hartës për kontroll',sign:'Tabelë për kontroll'};
// The company pages below were read on 2026-12-29. No branch imagery was confirmed.
const companies=new Map([
 ['commercial-frontage/node/6841201390',['Neptun','www.neptun.al']],
 ['way/1174006990',['One','one.al']],
 ['node/10629990706',['Tours Albania & Balkans','www.tours-albania.com','Kontakti publik përmend Luigj Gurakuqin. Kontrollo vendndodhjen e degës.']]
]);
const byId=id=>document.getElementById(id), q=byId('q'), filter=byId('status'), main=document.querySelector('main');
for(const [key,val] of Object.entries(labels))filter.add(new Option(val,key));
const fold=v=>v.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
const index=rows.map(r=>fold(r.slice(0,4).join(' ')));
const maps=term=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([term,'Tiranë','Albania'].filter(Boolean).join(', '));
const add=(p,tag,text,href)=>{const e=document.createElement(tag);e.textContent=text;if(href){e.href=href;e.target='_blank';e.rel='noopener noreferrer';}p.append(e);return e;};
let page=0;
function show(){
 const term=q.value.trim(), words=fold(term).split(/\\s+/);
 byId('search').href=maps(term||'biznese');
 const found=rows.filter((row,i)=>(!filter.value||filter.value===row[4])&&words.every(w=>index[i].includes(w)));
 const start=page*25, end=Math.min(start+25,found.length);
 byId('stat').textContent=found.length?(start+1)+'–'+end+' nga '+found.length:'Asnjë regjistrim në arkiv';
 byId('prev').disabled=!page;byId('next').disabled=end===found.length;main.replaceChildren();
 for(const [name,street,trade,id,group,osm,hours] of found.slice(start,end)){
  const row=add(main,'article',''), info=add(row,'div','');
  add(info,'b',name||'Pa emër');add(info,'div',[street,trade].filter(Boolean).join(' · '));
  add(info,'small',[labels[group],hours?'orar në lojë':'',id].filter(Boolean).join(' · '));
  const company=companies.get(id);
  if(company?.[0]===name && company[2])add(info,'small',company[2]);
  if(osm)add(row,'a','OSM',osm);
  if(company?.[0]===name)add(row,'a','Trustpilot · kompani','https://www.trustpilot.com/review/'+company[1]);
  else if(name)add(row,'a','Kërko në Trustpilot','https://www.trustpilot.com/search?query='+encodeURIComponent(name+' Tirana'));
  if(name||street)add(row,'a','Google Maps',maps([name,street].filter(Boolean).join(', ')));
 }
}
q.oninput=filter.onchange=()=>{page=0;show();};byId('prev').onclick=()=>{page--;show();};byId('next').onclick=()=>{page++;show();};show();
</script></html>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(reviewPage(reviewBusinesses()));
}

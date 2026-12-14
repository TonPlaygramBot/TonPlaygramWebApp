import {BANK_SERVICES} from './bankServiceData.mjs';
import type {BankService} from './bankServiceData.mjs';

const hidden = new Set(['node/5030917633','node/6883759787']);
for(const s of BANK_SERVICES){
 hidden.add(s.id);
 if(s.id.startsWith('way/'))hidden.add('building:'+s.id.slice(4));
}
export const replacesOldPlace=(id?:string)=>!!id&&hidden.has(id);

// An ATM on a bank's record denotes availability. Only amenity=atm denotes
// a machine with its own location. The Bardhyl building repeats its tenant.
const nameOf=(s:BankService)=>{
 const label=s.category==='atm'?'ATM':s.category==='bank'?'Bank':s.category==='central'?'Central bank':'Financial services';
 const name=s.name==='Banka Kombëtare Tregtare'?'BKT · '+s.name:
  s.name==='American Bank of Investments'?'ABI · '+s.name:s.name;
 return [label,name,s.branch,s.atm?'ATM on site':'',s.street,s.level?'Level '+s.level:''].filter(Boolean).join(' · ');
};
export const mappedBankPlaces=BANK_SERVICES.filter(s=>s.category!=='facility').map(s=>({
 id:s.id,name:nameOf(s),x:s.x,z:s.z,category:s.category,atm:s.atm
}));

type View={x:number;z:number;w:number;h:number};
type Pin=typeof mappedBankPlaces[number];
export function bankPins(view:View,scale:number,filter:string){
 if(scale>4&&filter==='all')return [];
 const pins:Pin[]=[];
 // Show standalone machines first in the ATM view. The services list still
 // exposes every result, including two machines right beside each other.
 const within=mappedBankPlaces.filter(s=>s.x>=view.x&&s.z>=view.z&&s.x<=view.x+view.w&&s.z<=view.z+view.h);
 for(const p of within.sort((a,b)=> Number(b.category==='atm')-Number(a.category==='atm'))){
  if(filter==='atm'?!(p.atm||p.category==='atm'):filter!=='all'&&p.category!==filter)continue;
  if(filter!=='atm'&&p.category!=='atm'&&p.category!=='bank')continue;
  if(pins.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<scale*21))continue;
  pins.push(p);
 }
 return pins;
}
export function BankPins({pins,scale,filter}:{pins:Pin[];scale:number;filter:string}){
 return <g>{pins.map(p=>{
  const cash=p.category==='atm'||filter==='atm';
  return <g key={p.id} transform={`translate(${p.x} ${p.z}) scale(${scale})`} aria-label={p.name}>
   <title>{p.name}</title>
   <rect x="-9.5" y="-7" width="19" height="14" rx="3" stroke="#112d35" strokeWidth="1.3" fill={cash?'#7dedcc':'#ffdd89'}/>
   {cash?<text textAnchor="middle" fontSize="7.2" fontWeight="bold" y="2.5" fill="#102f37">ATM</text>:
    <path fill="#102f37" d="M-6 -2L0 -5L6 -2V-1H-6ZM-5 0H-3V3H-5ZM-1 0H1V3H-1ZM3 0H5V3H3ZM-6 4H6V5H-6Z"/>}
  </g>;
 })}</g>;
}

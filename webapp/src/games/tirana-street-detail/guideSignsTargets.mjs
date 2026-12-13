import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {LANDMARK_DATA} from '../tirana-city-source/allLandmarks.mjs';

// Names are Albanian display forms of specific archived sites. Do not label
// off-map destinations, unnamed features or unverified motorway numbers.
const landmarks=[
 ['square','Sheshi Skënderbej'],['pyramid','Piramida'],['rinia','Parku Rinia'],
 ['mother','Sheshi Nënë Tereza'],['clock','Kulla e Sahatit']
];
const venues=[
 ['relation/10311002','Air Albania'],['248344804','Pallati i Kongreseve'],
 ['228337575','Galeria e Arteve'],['449527787','Ring Center'],
 ['177186612','Toptani'],['410328915','Universiteti i Tiranës']
];
const districts=new Set([
 'Yzberisht','Sauk','Selitë','Lapraka','Shkozë','Don Bosko','Kinostudio','Xhamlliku',
 'Ali Demi','Blloku','Komuna e Parisit','Vasil Shanto','21 Dhjetori','Kombinat','Brryli',
 'Zogu i Zi','Porcelani','Oxhaku','Fresku','Astir','Medreseja','Selvia','Tirana e Re',
 'Allias','Qyteti Studenti','Kthesa e Kamzës'
]);
const roads=[
 'Unaza e Madhe e Tiranës','Rruga e Elbasanit','Rruga e Durrësit','Rruga e Kavajës',
 'Rruga e Dibrës','Rruga Dritan Hoxha','Rruga Myslym Shyri','Bulevardi Bajram Curri',
 'Bulevardi Gjergj Fishta','Bulevardi Dëshmorët e Kombit','Bulevardi i Ri',
 'Bulevardi Zogu i Parë','Rruga Teodor Keko','Rruga Bardhyl','Rruga 5 Maji',
 'Rruga Sulejman Delvina','Rruga Muhamet Gjollesha','Rruga Vangjel Noti'
];

export function guideTargets(world){
 const out=[];
 for(const [id,name] of landmarks){
  const p=world.landmarks.find(p=>p.id===id);
  if(p)out.push({id,name,point:[p.x,p.z],kind:id==='square'?'place':'sight',range:id==='square'?3800:1550,priority:.05});
 }
 for(const [id,name] of venues){
  const ring=LANDMARK_DATA.buildings.find(b=>b.id===id)?.p;
  if(!ring)continue;
  const point=[0,1].map(i=>ring.reduce((n,p)=>n+p[i],0)/ring.length);
  out.push({id,name,point,kind:'sight',range:1500,priority:.2});
 }
 for(const {id,name,point} of NEIGHBOURHOOD.districts){
  if(districts.has(name))out.push({id,name,point,kind:'place',range:2150,priority:.18});
 }
 for(const road of roads){
  const name=road.replace(/^Rruga /,'Rr. ').replace(/^Bulevardi /,'Blv. ').replace('Unaza e Madhe e Tiranës','Unaza e Madhe');
  out.push({id:road,road,name,kind:'road',range:1200,priority:.37});
 }
 return out;
}

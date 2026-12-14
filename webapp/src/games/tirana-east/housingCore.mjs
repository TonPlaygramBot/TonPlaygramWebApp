import {RURAL_HOUSE_IDS} from './ruralData.mjs';
export const CAMPUS_IDS=new Set(['174188540','174188545','344111050','344111059','344111131','467502142','467502143','467502157','467502158','467502169','467502170','467502179','467502180','548017163','548017164','548017165','548017460','548717179','548718011','1217286572','1217286573']);
export function housingProfile(b){
 const id=String(b.id);
 if(CAMPUS_IDS.has(id)){
  const modern=id==='1217286572'||id==='1217286573',colourful=id==='548017164';
  const colour=id==='174188545'?0xf0efea:modern?0xe3e2da:colourful?0x74797c:0xbfc2b9;
  return {kind:'campus',modern,colourful,colour,bay:modern?'campus-modern-bay':'campus-bay',
   spacing:modern?3.25:3.45,windowHeight:modern?1.9:1.65};
 }
 if((['house','detached','semidetached_house','terrace','villa'].includes(b.tags?.building)||(RURAL_HOUSE_IDS.has(String(b.id))&&b.tags?.building==='residential'&&b.h<=12))&&!b.tags?.construction){const modern=b.roofShape==='flat';return{kind:'house',modern,colourful:false,colour:modern?0xd6d3c8:0xd0bfa4,bay:RURAL_HOUSE_IDS.has(String(b.id))?'villa-bay':modern?'modern-house-bay':'house-bay',spacing:modern?3.6:3.5,windowHeight:modern?1.55:1.7};}
 return null;
}

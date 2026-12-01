// Art zones, not official boundaries or surveys. In the shared Tirana metre frame.
// Ali Demi / Petro Nini: Tirana municipality's bounded Tregu Elektrik renewal
// and residential blocks. Blloku / Myslym Shyri: city retail guide, streets and
// residential/commercial mix. No shop locations or brands are inferred here.
import {canStyleBuilding} from './districtBuildingPalette.mjs';

const blocks = new Set(['yes','apartments','residential','terrace','retail','commercial','office']);
const commercial = new Set(['retail','commercial','office']);
export const DISTRICT_CHARACTER_SOURCES = Object.freeze({
  'ali-demi': 'https://tirana.al/artikull/investimet-e-rendesishme-qe-do-behen-ne-tirane',
  'myslym-shyri': 'https://tirana.al/pikat-e-interesit/shopping/dyqane-ne-rrmyslim-shyri',
  blloku: 'https://akt.gov.al/en/attractions/BLOCK/',
});
const profiles=Object.freeze({
  'ali-demi': Object.freeze({ id:'ali-demi', pitch:3.55, maxGlass:1.3, facade:[1,.969,.921], faceContrast:.09 }),
  'myslym-shyri': Object.freeze({ id:'myslym-shyri', pitch:3.8, maxGlass:1.58, facade:[.98,1,.973], faceContrast:.072 }),
  blloku: Object.freeze({ id:'blloku', pitch:4.45, maxGlass:1.95, facade:[.948,.979,1], faceContrast:.072 }),
});
const within=(x,z,cx,cz,rx,rz)=>((x-cx)/rx)**2+((z-cz)/rz)**2<1;
export function districtFacadeCharacter(b) {
  if(!b.p?.length||!canStyleBuilding(b)||!blocks.has(b.tags?.building||'yes')||b.h<7.5||b.name) return null;
  let x=0,z=0;
  for(const v of b.p){x+=v[0];z+=v[1];}
  x/=b.p.length;z/=b.p.length;
  if(within(x,z,1020,142,415,270)&&!commercial.has(b.tags?.building))return profiles['ali-demi'];
  if(within(x,z,-602,296,566,104))return profiles['myslym-shyri'];
  if(within(x,z,-258,752,275,246)){
    // The retained older central snapshot omits most building use tags. An
    // untagged shell can adopt the district rhythm without assigning land use.
    return !b.tags?.building || b.tags.building==='yes' || commercial.has(b.tags.building) ? profiles.blloku : profiles['myslym-shyri'];
  }
  return null;
}

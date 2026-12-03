// Generated; see build-tirana-arterial-frontages.mjs. ODbL-1.0.
import {records as s0} from './arterialFrontageData00.mjs';
import {records as s1} from './arterialFrontageData01.mjs';
import {records as s2} from './arterialFrontageData02.mjs';
import {records as s3} from './arterialFrontageData03.mjs';
import {records as s4} from './arterialFrontageData04.mjs';
import {records as s5} from './arterialFrontageData05.mjs';
import {records as s6} from './arterialFrontageData06.mjs';
import {records as s7} from './arterialFrontageData07.mjs';
export const ARTERIAL_FRONTAGE_SUMMARY={"mappedCandidates":5027,"existingOwner":2395,"missingHost":1010,"ineligibleHost":176,"noClearArterialBay":671,"nearDuplicate":203,"mounted":572,"named":302,"corners":81,"streets":134,"cells":112,"archiveSha256":"dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602","attribution":"© OpenStreetMap contributors","license":"ODbL-1.0"};
export const ARTERIAL_FRONTAGES=[...s0,...s1,...s2,...s3,...s4,...s5,...s6,...s7].map(([sourceId,buildingId,name,kind,food,x,z,width,yaw,street,corner,hostId])=>({id:"arterial/"+sourceId,buildingId,name,kind,food:!!food,x,z,width,yaw,street,corner:!!corner,source:"https://www.openstreetmap.org/"+sourceId,hostSource:hostId?"https://www.openstreetmap.org/"+hostId:null,placement:"Approximate street-facing wall; not surveyed hardware or entry"}));
export const ARTERIAL_FRONTAGE_HOSTS=new Set(ARTERIAL_FRONTAGES.map(s=>s.buildingId));

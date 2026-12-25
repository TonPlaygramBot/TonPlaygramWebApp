import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {DUMPSTER_DETAIL,LitterBinDetail} from './LitterBinDetail';

const recyclingIds=new Set<string>(NEIGHBOURHOOD.places.filter(p=>p.tags?.amenity==='recycling'&&p.tags?.recycling_type==='container').map(p=>p.id));
export const RECYCLING_DETAIL={...DUMPSTER_DETAIL,url:'/assets/tirana-streets/city-realism/dumpster-detail-blue-recycling-scan-v2.glb',name:'Tirana:mapped-recycling-containers-detail',capacity:2};
type WastePoint={x:number;z:number;kind?:string;id?:string;y?:number;yaw?:number;scale?:number};
export const isMappedRecycling=(p:WastePoint)=>p.kind==='waste_container'&&!!p.id&&recyclingIds.has(p.id);

/** Share the existing 16-instance budget and fall back until the variant loads. */
export function updateWasteDetails<P extends WastePoint>(points:readonly P[],viewer:{x:number;z:number},battery:boolean,canonical:boolean,regular:Pick<LitterBinDetail,'update'>,recycling:Pick<LitterBinDetail,'update'>,bases?:ReadonlyMap<P,number>){
 const close=battery?[]:points.filter(p=>(p.x-viewer.x)**2+(p.z-viewer.z)**2<DUMPSTER_DETAIL.radius**2).slice(0,DUMPSTER_DETAIL.capacity);
 const recycled=recycling.update(canonical?close.filter(isMappedRecycling):[],viewer,battery,bases);
 const standard=regular.update(close.filter(p=>!recycled.has(p)),viewer,battery,bases);
 return new Set([...recycled,...standard]);
}

import {FOOTPRINTS} from './reviewedFootprintData.mjs';

// Update only the archived outer rings approved by the offline review. A new
// source import, changed vertex order, raised part or courtyard takes priority.
// Fields such as estimated height and historical OSM tags retain their origin.
export function reviewFootprint(building){
 const row=FOOTPRINTS[building.id];
 if(!row||building.minHeight||building.part||building.holes?.length||building.polygons||
    building.p.length!==row.from.length||
    !row.from.every(([x,z],i)=>x===building.p[i][0]&&z===building.p[i][1]))return building;
 return {...building,p:row.to,footprintVersion:row.version};
}

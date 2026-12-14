import {shells} from './centralRelationData.mjs';

// These four OSM multipolygons have no building tag on their outer way.
// The streamed neighbourhood layer supports inner courts in both roof meshes.
export const CENTRAL_RELATION_SHELLS=shells.map(({id,version,tags,ways,rings:[p,...holes]})=>{
 const levels=Number(tags['building:levels']),sourceId='relation/'+id;
 return {
  id:sourceId,p,holes,levels,h:levels*3.2,minHeight:0,part:false,
  neighbourhood:true,reviewedCentralRelation:true,tags,name:tags.short_name??'',
  sourceId,source:'https://www.openstreetmap.org/'+sourceId,sourceVersion:version,sourceWays:ways,
  heightSource:'building:levels',heightBasis:'OSM floor count at the game scale of 3.2 m per storey'
 };
});

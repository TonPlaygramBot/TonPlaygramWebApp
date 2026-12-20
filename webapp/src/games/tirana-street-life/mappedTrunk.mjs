// Dimensions are asset estimates when OSM has no valid metric measurement.
function metres(tag,min,max,fallback){
 const n=Number(tag);
 return n>=min && n<=max ? n : fallback;
}
export function mappedTrunk([id,version,x,z,tags]){
 return {id:'node/'+id,sourceId:'node/'+id,x,z,seed:id%65536,zone:'geofabrik-point',
  mapVersion:version,mapTags:tags,shape:tags.leaf_type==='needleleaved'?'column':'upright',
  height:metres(tags.height,2,30,9),crown:metres(tags.diameter_crown,1,16,5.5),
  accuracy:'OSM trunk. Missing height and crown estimates use game defaults.'};
}

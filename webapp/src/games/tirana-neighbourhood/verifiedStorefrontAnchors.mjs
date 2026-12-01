// Keep the single existing Café record and replace only its visual anchor.
const LE_BON_ID='node/5991023762';
const HOST='576628689';
const DRITAN_HOXHA_FRONTAGE=Object.freeze({
 x:-1337.549792,z:-652.588573,yaw:2.706954,width:4.8,
 point:Object.freeze([-1338.923244,-649.630124]),
 street:'Rruga Dritan Hoxha',
 frontageSource:'https://www.openstreetmap.org/node/5538162801',
 placementAccuracy:'Same mapped host as café source; Dritan Hoxha street-facing estimate from separately mapped pastry POI. Exact doorway is not surveyed.',
});

export function withVerifiedNeighbourhoodStorefront(site){
 return site.id===LE_BON_ID&&String(site.buildingId)===HOST?{...site,...DRITAN_HOXHA_FRONTAGE}:site;
}

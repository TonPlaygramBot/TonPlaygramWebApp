// Building rings from © OpenStreetMap contributors (ODbL-1.0), pinned
// https://download.geofabrik.de/europe/albania/albania-261204.osm.pbf
// Street View (September 2025) corroborates visible residential mass only;
// no panorama pixels or geometry were reused. Heights are visual estimates.
export const JORDAN_EXISTING_ID='1222375130';
export const JORDAN_NEW_ID='1568637920';
const north=[[-672.7093,-1409.2333],[-677.8755,-1431.6531],[-641.3109,-1440.0689],[-637.6661,-1440.9149],[-634.2554,-1426.1094],[-658.9997,-1420.4098],[-657.2441,-1412.7955]];
const south=[[-672.5505,-1407.0737],[-667.9862,-1385.1659],[-666.9496,-1380.201],[-650.9327,-1383.5406],[-656.5419,-1410.4244]];
const visualHeightSource='https://www.google.com/maps/@?api=1&map_action=pano&pano=nsQnkZTQ4M6K-2bT7w0Y_A&heading=120&pitch=35';
const make=(id,p)=>({
 id,p:p.map(([x,z])=>[x,z]),polygons:null,holes:[],h:25.6,levels:null,minHeight:0,roofHeight:null,roofShape:null,
 part:false,name:'',tags:{building:'apartments'},source:'https://www.openstreetmap.org/way/'+id,sourceId:id,
 heightSource:'visual-estimate',heightBasis:'Approximate eight visual tiers; no mapped or surveyed height',
 visualHeightSource,visualLevels:8,visualMinLevel:0,neighbourhood:true,
});
// Old outline overlaps the distinct southern wing. Never append separately,
// or overwrite a newer import if either source way has already been updated.
export function applyReviewedJordanApartments(buildings){
 const i=buildings.findIndex(b=>b.id===JORDAN_EXISTING_ID);
 if(i<0||!buildings[i].neighbourhood||buildings[i].tags?.building!=='construction'||
    buildings.slice(i+1).some(b=>b.id===JORDAN_EXISTING_ID)||buildings.some(b=>b.id===JORDAN_NEW_ID))return buildings;
 const out=buildings.slice();
 out[i]={...make(JORDAN_EXISTING_ID,north),originalHeight:buildings[i].h};
 out.push(make(JORDAN_NEW_ID,south));
 return out;
}

// OSM source coordinates already retained by the native WORLD map. These
// three dedicated, explicit asphalt cycle paths have no dedicated/legacy
// cycle visual owner in the current registries. Keep all geometry, widths,
// source tags and navigation. Only the generic finish fallback may change.
const chains=new Map([
 ["670029927",{w:0.8,width:0.8,tags:{"foot":"no","highway":"cycleway","lit":"yes","oneway":"yes","smoothness":"good","surface":"asphalt","width":"0.8"},points:[
  ["5900733200",-773.8,1308.54],
  ["6274774873",-764.64,1312.17],
  ["6274774874",-737.92,1320.49],
  ["6274774875",-720.61,1325.39],
  ["6274774876",-699.89,1331.7],
  ["6274774877",-689.59,1335.29],
  ["6274774878",-686.89,1336.1],
  ["6274774879",-683.69,1338.1],
  ["6274774880",-673.48,1342.71],
  ["6274774881",-661.98,1348.51],
  ["6274774882",-641.46,1358.82],
  ["6274774883",-629.75,1364.63],
  ["6274774884",-616.64,1370.83],
  ["6274775685",-607.74,1375.53],
  ["6274775686",-594.63,1381.74],
  ["6274775687",-587.02,1385.44],
  ["6274775688",-578.81,1389.84],
  ["6274775689",-571.12,1394.85],
  ["6274775690",-564.91,1399.15],
  ["6274775691",-557.11,1406.36],
  ["6274775692",-551.01,1411.44],
  ["12050267507",-549.44,1412.91],
  ["6274775693",-543.8,1418.17],
  ["6274775694",-527.49,1432.58],
  ["6274775695",-521.28,1438.59],
  ["6274775696",-517.08,1442.68],
  ["12047694691",-496.81,1464.64],
  ["6274775697",-445.73,1519.95],
  ["10874234429",-441.94,1524.13],
  ["6274774871",-418.24,1550.18],
  ["10874234459",-403.39,1567.03],
  ["11147007843",-380.53,1592.97],
  ["6274774870",-376.79,1597.22],
  ["6274775698",-332.26,1649.56],
  ["6288514516",-330.03,1652.61],
  ["6274774869",-328.85,1654.23],
 ]}],
 ["671530072",{w:0.7,width:0.7,tags:{"cycleway":"sidepath","foot":"no","highway":"cycleway","lit":"yes","oneway":"no","smoothness":"excellent","surface":"asphalt","width":"0.7"},points:[
  ["6288505986",-1125.52,626.55],
  ["6288502784",-1128.61,621.66],
  ["6288502783",-1131.87,611.28],
  ["6178380533",-1154.74,541.06],
  ["4539917009",-1186.04,446.11],
  ["6288502762",-1209.53,374.91],
  ["6288502757",-1233,300.76],
  ["6288502750",-1235.22,293.98],
  ["6288502747",-1254.22,238.36],
  ["6288502746",-1261.11,218.5],
  ["6288502745",-1262.07,215.47],
  ["6288502744",-1262.68,211.04],
  ["6288502743",-1261.96,208.14],
  ["6288502742",-1261.34,206.39],
  ["6288502741",-1265.57,204.11],
 ]}],
 ["671530070",{w:2.4,width:null,tags:{"cycleway":"sidepath","foot":"no","highway":"cycleway","lit":"yes","oneway":"no","smoothness":"excellent","surface":"asphalt"},points:[
  ["6288499380",-1111.76,679.76],
  ["6813566382",-1113.11,678.68],
  ["6813517520",-1114.08,675.38],
 ]}],
]);
const exactPoint=(p,node,expected)=>p?.length===2&&node===expected[0]&&p[0]===expected[1]&&p[1]===expected[2];
export function reviewedUnownedCycleAsphalt(road){
 const chain=chains.get(road?.way);
 if(!chain||road.neighbourhood!==true||road.walk!==true||road.cycle!==true||road.highway!=='cycleway'||road.foot!=='no'||
    road.bridge!==false||road.tunnel!==false||road.layer!==0||road.reviewedSurface||road.covered||
    road.access!=null||road.source!==`https://www.openstreetmap.org/way/${road.way}`||road.w!==chain.w||road.width!==chain.width)return false;
 const tags=road.tags,keys=Object.keys(chain.tags);
 if(!tags||Object.keys(tags).length!==keys.length||!keys.every(key=>tags[key]===chain.tags[key]))return false;
 const index=Number(road.id?.slice(road.way.length+1));
 if(!Number.isInteger(index)||index<0||index+1>=chain.points.length||road.id!==`${road.way}:${index}`)return false;
 return exactPoint(road.a,road.nodeA,chain.points[index])&&exactPoint(road.b,road.nodeB,chain.points[index+1]);
}

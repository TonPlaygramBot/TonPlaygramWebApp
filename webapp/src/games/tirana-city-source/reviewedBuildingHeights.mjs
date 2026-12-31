import {REVIEWED_CORRIDOR_LEVELS} from './reviewedCorridorLevels.mjs';
import {REVIEWED_CORNER_LEVELS} from './reviewedCornerLevels.mjs';
import {REVIEWED_STREET_LEVELS} from './reviewedStreetLevels.mjs';
import {REVIEWED_WEST_LAKE_LEVELS} from './reviewedWestLakeLevels.mjs';
import {PHOTO_CHECKED_OCCUPANCY,REVIEWED_INDOOR_LEVELS} from './reviewedIndoorLevels.mjs';
// © OpenStreetMap contributors, ODbL 1.0. Reviewed against the archived
// September centre and Geofabrik Albania 2026-12-12T21:21:21Z. See
// docs/tirana-reviewed-building-heights.md for retained / newer outlines.
// Only the explicit IDs below participate. A named building is an estimate,
// never a general rule for parsing an address, entrance or house number.
export const REVIEWED_BUILDING_HEIGHTS=Object.freeze({
 ...REVIEWED_INDOOR_LEVELS,
 ...REVIEWED_CORNER_LEVELS,
 ...REVIEWED_STREET_LEVELS,
 ...REVIEWED_WEST_LAKE_LEVELS,
 ...REVIEWED_CORRIDOR_LEVELS,
 ...PHOTO_CHECKED_OCCUPANCY,
 // Named public hotels; independent signed exteriors give only conservative
 // visual storey minima. Source names and exact ordered rings are mandatory.
 '682795203':{previous:3.2,anchor:[285.7,-464.94],vertices:13,levels:6,
  method:'named-exterior',label:"Starlight Hotel",street:"Rruga Ali Begeja",use:"apartments",
  evidence:"Minimum visible from signed street exterior: entrance tier and at least five further window rows; roof/stepped wing heights not surveyed",reviewedOn:'2026-12-31',
  reference:"https://starlight.al/contact/",
  photo:"https://www.tripadvisor.com/Hotel_Review-g294446-d26344264-Reviews-StarLight_Hotel-Tirana_Tirana_County.html",
  cm:[28570,-46494,28492,-46675,29483,-47101,29549,-46947,30458,-44824,29830,-44556,29528,-45262,29164,-45107,29057,-45316,28458,-45021,27953,-46010,28321,-46236,28321,-46361]},
 '475693726':{previous:3.2,anchor:[-1073.19,-533.21],vertices:4,levels:4,
  method:'named-exterior',label:"Eler Hotel",street:"Rruga e Durrësit",use:"yes",
  evidence:"Minimum visible from the signed street elevation: arched ground entrance and three upper rows of windows; street identity corroborated by HVAC contractor's installed-project page",reviewedOn:'2026-12-31',
  reference:"https://uni-klima.com/project/2591-2/",
  photo:"https://www.hotels.com/ho1734090496/eler-hotel-tirana-albania/",
  cm:[-107319,-53321,-108362,-50952,-109014,-51238,-107904,-53594]},
 '726958441':{previous:3.2,anchor:[1015.22,-1531.28],vertices:6,levels:4,
  method:'named-exterior',label:"Hotel Victoria",street:"Rruga e Dibrës",use:"hotel",
  evidence:"Minimum visible from signed exterior: entrance and three occupied-looking window rows below rooftop terrace; hotel's published Floor 5 restaurant does not establish full solid shell height",reviewedOn:'2026-12-31',
  reference:"https://hotelvictoria.al/",
  photo:"https://reserving.com/hotels/europe/albania/tirana/tirana/hotel-victoria",
  cm:[101522,-153128,102854,-153506,103024,-152666,103194,-152381,101832,-151607,101632,-152217]},
 '404972899':{previous:12,anchor:[288.24,-222.82],vertices:65,version:4,levels:17,
  method:'name',label:'17 katëshi',evidence:'Mapped apartment name “17 katëshi”, no numeric height or levels tag'},
 '405763973':{previous:3,anchor:[-471.67,134.13],vertices:8,version:6,levels:3,
  method:'levels',label:'Lois Apartment',evidence:'Archived building:levels=3, unusable height=0, same count in version 7'},
 '838247433':{previous:1,anchor:[-2050.26,-1165.98],vertices:4,version:2,levels:8,
  method:'levels',label:'Rruga Tahir Sinani',evidence:'building:levels=8 conflicts with height=1 for the entire building'},
 '1210631491':{previous:3.2,anchor:[-1086.29,1355.7],vertices:7,version:4,levels:7,
  method:'levels',label:'Rruga Medar Shtylla 40',evidence:'building:levels=7 on the same apartment footprint and address'},
 '1512253127':{previous:3.2,anchor:[2370.06,106.24],vertices:6,version:5,levels:8,
  method:'levels',label:'Shkalla 7, 8 Rezidenca Kadiu',evidence:'building:levels=8 on the same named staircase pair, retained earlier outline'},
 '1170406861':{previous:3.2,anchor:[-1231.99,213.36],vertices:6,levels:4,
  method:'photo',label:'Kavajës shop row at the bus stop',evidence:'Four distinct tiers at the Tris Optics end',
  photo:'https://panoramax.xyz/#pic=3c7c7eb6-9e61-4179-a16f-b9b69c5d67a5',use:'apartments',wall:0xe1d3c6,
  cm:[-123199,21336,-124021,19313,-118055,16887,-117532,18175,-122746,20294,-122446,21031]},
 '1170406860':{previous:3.2,anchor:[-1252.16,232.26],vertices:5,levels:4,
  method:'photo',label:'EHW and red neighbouring sign on Muhamet Gjollesha',evidence:'Ground-floor shops and three tiers of windows and green balconies on pink plaster',
  photo:'https://panoramax.xyz/#pic=5caa57e2-0c92-4990-8a5e-d657bce55230',use:'apartments',wall:0xdda3b6,
  cm:[-125216,23226,-122086,22044,-122446,21031,-123199,21336,-125604,22201]},
 '1170406859':{previous:3.2,anchor:[-1304.59,226.65],vertices:8,levels:6,
  method:'photo',label:'One and Vodafone on the opposite corner',evidence:'Ground-floor shops with five distinct upper rows of windows and balconies',
  photo:'https://panoramax.xyz/#pic=d5ac402b-fe59-4f7b-b3ab-fed083302fda',use:'apartments',wall:0xce92ac,
  cm:[-130459,22665,-130281,22587,-130364,22399,-129697,22104,-129616,22284,-128948,21988,-128502,22996,-130016,23667]},
 '1170406862':{previous:3.2,anchor:[-1264.43,144.7],vertices:4,levels:5,
  method:'photo',label:'Diamond Dental',evidence:'Ground level, three blue advertising bands separated by dark horizontal frames, then one upper glazed tier beneath a flat roofline',
  photo:'https://panoramax.xyz/#pic=a26ea632-ce22-40b9-8378-fd9a1f27989f',use:'retail',wall:0x445461,
  cm:[-126443,14470,-126068,15485,-127414,15982,-127789,14968]},
 '400651071':{previous:3.2,anchor:[-1162.9,161.78],vertices:5,levels:3,
  method:'photo',label:'Kavajës clinic at Poliklinika Nr. 9',evidence:'Two upper rows above the clinic entrance, with a straight cornice',
  photo:'https://panoramax.xyz/#pic=c321625a-4718-4624-ba16-e319c2c5cdac',use:'yes',wall:0xbdaab2,
  cm:[-116290,16178,-114176,15307,-112301,14533,-111927,15442,-115914,17088]},
 '1010185352':{previous:3.2,anchor:[-1323.82,177.74],vertices:6,levels:6,
  method:'photo',label:'Raiffeisen Bank at 21 Dhjetori',evidence:'The junction frontage has a yellow bank fascia and five upper rows',
  photo:'https://panoramax.xyz/#pic=bfdfaedf-77f7-4f2e-90c5-852754673832',use:'yes',wall:0xe9b0ce,
  cm:[-132382,17774,-131025,17225,-130422,18712,-132168,19420,-132495,18613,-132106,18455]},
 '1196135047':{previous:3.2,anchor:[-1203.2,130.71],vertices:7,levels:4,
  method:'photo',label:'Atlete.Gjermane21 and SIGAL on Kavajës',evidence:'A ground shop row and three upper window rows beneath the flat roof edge',
  photo:'https://panoramax.xyz/#pic=4877950f-db0f-439b-81c2-e846e5c94b62',use:'apartments',wall:0xf3efe2,
  cm:[-120320,13071,-123500,14428,-123688,13987,-125634,14818,-124971,16373,-122285,15226,-119845,14186]},
 '1196135182':{previous:3.2,anchor:[-1139.31,103.77],vertices:4,levels:4,
  method:'photo',label:'Ochre apartments at the Poliklinika Nr. 9 bus stop',evidence:'Street shops and three rows of windows to a straight roof edge, seen at the west end',
  photo:'https://panoramax.xyz/#pic=636a10e4-b74e-4613-a66b-4edcd5f38393',use:'apartments',wall:0xdfb474,
  cm:[-113931,10377,-118787,12387,-118311,13535,-113455,11527]},
 '471736071':{previous:3.2,anchor:[513.06,-1093.32],vertices:4,levels:3,
  method:'photo',label:'Optik-A, London 2 and Kasara on Rruga e Dibrës',evidence:'Two upper window and balcony rows above the shops',
  photo:'https://panoramax.xyz/#pic=37ad365a-4108-4f53-bc5e-ec5356b553ef',use:'yes',wall:0xe6b473,
  cm:[51306,-109332,53361,-112893,54392,-112311,52318,-108634]},
 '1243582165':{previous:3.2,anchor:[493.62,-1057.13],vertices:4,levels:3,
  method:'photo',label:'Brick corner by the ROYAL sign on Rruga e Dibrës',evidence:'Two window rows rise above the black shop sign to dark projecting eaves',
  photo:'https://panoramax.xyz/#pic=7dcea620-265e-49d2-9a79-84b0b4416346',use:'apartments',wall:0xdab699,
  cm:[49362,-105713,50893,-108399,52154,-107756,50812,-104999]},
 '725969177':{previous:3.2,anchor:[1167.85,-752.22],vertices:6,levels:5,
  method:'photo',label:'Farmaci Livida on Rruga Bardhyl',evidence:'Four rows of open balconies over the shops beneath a dark roof edge',
  photo:'https://panoramax.xyz/#pic=66818faf-8312-4abe-a28f-fc5c420fd516',use:'residential',wall:0xccc3ad,
  cm:[116785,-75222,117456,-75544,117753,-75699,117951,-75837,119942,-71837,118861,-71282]},
 '725983913':{previous:3.2,anchor:[1247.58,-676.84],vertices:9,levels:5,
  method:'photo',label:'Brick apartments at the One corner on Rruga Arkitekt Kasemi',evidence:'Four upper rows above shops',
  photo:'https://panoramax.xyz/#pic=95e93791-0ff2-44fe-b127-dc09425c9a60',use:'residential',wall:0xc7a47a,
  cm:[124758,-67684,124403,-68426,125514,-68973,125987,-69241,126235,-68799,125777,-68542,125504,-68403,127723,-63710,126849,-63293]},
 '726180756':{previous:3.2,anchor:[1253.27,-7.02],vertices:4,levels:5,
  method:'photo',label:'Farmaci Bora on Rruga Ali Demi',evidence:'Ground-floor shops and four upper rows visible at the west end under shallow eaves',
  photo:'https://panoramax.xyz/#pic=1500873c-2673-4735-8296-4dc5d4a1c927',use:'apartments',wall:0xb4a698,
  cm:[125327,-702,130032,-1390,130182,-365,125478,324]},
 '1188700754':{previous:3.2,anchor:[1563.64,-166.08],vertices:5,version:3,levels:8,
  method:'photo',label:'Rossmann corner on Rruga Ali Demi',evidence:'Seven window rows above the high shop front, including the stepped upper end',
  photo:'https://panoramax.xyz/#pic=e04dba62-b5e2-4dc0-b7c9-15b33aaf0b24',use:'apartments',wall:0xc8c4bf,
  cm:[156364,-16608,157985,-18741,159155,-17701,157456,-15704,157338,-15567]},
 '725980211':{previous:3.2,anchor:[3060.35,-2058.34],vertices:9,version:2,levels:8,
  method:'photo',label:'Alna on Rruga Sotir Caci',evidence:'Seven rows over the shop, with alternating open and enclosed balconies below a stepped parapet',
  photo:'https://panoramax.xyz/#pic=9a21429f-4af2-45df-aec0-b90e4f9a1b9d',use:'apartments',wall:0xc0c4be,
  cm:[306035,-205834,306015,-207357,306392,-207395,307077,-207451,307080,-207285,307649,-207293,308585,-207319,308613,-205886,306419,-205842]},
 '443666780':{previous:3.2,anchor:[3540.76,-2275.08],vertices:12,version:7,levels:7,
  method:'photo',label:'Emili corner in Fresku',evidence:'Six balcony tiers over the entrance, excluding the roof parapet',
  photo:'https://panoramax.xyz/#pic=8f2b5f34-f651-4474-94b5-fad471dbe973',use:'apartments',wall:0xbd9384,
  cm:[354076,-227508,353491,-226786,355435,-225254,354047,-223486,352412,-224913,351048,-226052,355291,-230583,356296,-229723,355377,-228716,355695,-228449,354670,-227243,354552,-227104]},
 '462428113':{previous:3.2,anchor:[-1328.47,-43.79],vertices:9,version:6,levels:5,
  method:'photo',label:'Mulliri corner on Muhamet Gjollesha',evidence:'Four levels over the cafe with a central stack of enclosed and open balconies',
  photo:'https://panoramax.xyz/#pic=5246208d-75ca-4122-982d-91b6bf97ea97',use:'yes',wall:0xb49c7e,
  cm:[-132847,-4379,-133270,-5686,-132363,-5980,-131934,-4651,-132557,-4449,-132128,-3118,-132712,-2929,-133023,-2829,-133460,-4181]},
 '462428112':{previous:3.2,anchor:[-1314.4,9.56],vertices:10,version:6,levels:5,
  method:'photo',label:'Sophie frontage on Muhamet Gjollesha',evidence:'Four tiers above shops on the long brick return next to the Mulliri corner',
  photo:'https://panoramax.xyz/#pic=5246208d-75ca-4122-982d-91b6bf97ea97',use:'yes',wall:0xad9477,
  cm:[-131440,956,-130486,643,-130200,1520,-131524,1954,-131810,1079,-132360,1259,-133632,-2629,-133023,-2829,-132712,-2929,-132674,-2816]},
 '1264125166':{previous:3.2,anchor:[-1195.75,-1061.47],vertices:4,version:1,levels:2,
  method:'photo',label:'Bosco Restaurant in Don Bosko',evidence:'One central glazed upper room above the restaurant, flanked by low wings',
  photo:'https://panoramax.xyz/#pic=91079d6c-68ac-48bc-a504-1bd36a4efa3a',use:'yes',wall:0x939481,
  cm:[-119575,-106147,-118570,-104203,-116800,-105118,-117805,-107062]},
 '1210708942':{previous:3.2,anchor:[1019.61,119.51],vertices:8,version:2,levels:6,
  method:'photo',label:'Zonja Çurre turn off Petro Nini Luarasi',
  evidence:'Ground row plus five upper window rows on the return, echoed by the offset stack on the gable',
  photo:'https://panoramax.xyz/#pic=15fcfbcb-b901-4790-b904-3d850c36f57f',use:'apartments',wall:0xdaba9f,
  cm:[101961,11951,101998,13971,102983,13911,102992,13520,104474,13494,105375,14582,106318,13430,104853,11986]},
 '651919188':{previous:3.2,anchor:[875.6,270.57],vertices:11,version:6,levels:5,
  method:'photo',label:'Apartments behind the Petro Nini Luarasi shops near Vath Koreshi',
  evidence:'Ground floor and at least four upper tiers, with white glazing, two shaded balconies and a dark top window visible behind the low bakery',
  photo:'https://panoramax.xyz/#pic=30de61ee-ee34-430f-9e1a-5de2ac38d037',use:'apartments',wall:0xb29e88,
  cm:[87560,27057,86387,27006,86373,26788,86260,24931,86734,24832,86692,24050,87417,23955,87830,23900,88076,25581,87450,25630,87545,26872]},
 '443666789':{previous:3.2,anchor:[3385.12,-2229.88],vertices:4,version:7,levels:6,
  method:'photo',label:'Big Market on Muhamed Deliu',evidence:'Shop, glazed level, striped balcony, pale band, blue band and upper window row below the narrow roof trim',
  photo:'https://panoramax.xyz/#pic=c46be08c-59b2-48c7-acfc-510bc53c20be',use:'apartments',wall:0xcec6ba,
  cm:[338512,-222988,337915,-224798,340157,-225539,340754,-223729]}
});

// © OpenStreetMap contributors, ODbL 1.0. These two nested ways in
// tirana-neighbourhood/data.mjs have consecutive, non-numeric range tags.
// Approximate the shared boundary at floor six, not six additional floors.
// The 3.2 m pitch is the city's visual estimate, not a surveyed height.
const podium='1162062322',tower='746306364';
function retainedRange(b,range,cm){
 const t=b?.tags;
 return b?.h===3.2&&b.heightSource==='unknown'&&b.originalHeight==null&&b.levels==null&&
  !b.part&&!b.minHeight&&!b.roofHeight&&!b.holes?.length&&!b.polygons?.length&&
  t?.building==='yes'&&t['building:levels']===range&&t.height==null&&t.min_height==null&&
  t['building:part']==null&&t['building:min_level']==null&&t['roof:height']==null&&
  b.p?.length===4&&b.p.every(([x,z],i)=>Math.round(x*100)===cm[i*2]&&Math.round(z*100)===cm[i*2+1]);
}
function stackedHeight(b,buildings){
 const upper=b.id===tower;
 const base=upper?buildings.find(row=>row.id===podium):b;
 const top=upper?b:buildings.find(row=>row.id===tower);
 if(!retainedRange(base,'1-6',[-334604,-80971,-336618,-82636,-337399,-81771,-335346,-80116])||
    !retainedRange(top,'6-9',[-336073,-80754,-335403,-81599,-334646,-80967,-335346,-80160])||
    top.tags['building:parts']!=='vertical')return b;
 const count=upper?3:6;
 return {...b,originalHeight:b.h,h:upper?28.8:19.2,visualLevels:count,reviewedRangeRows:count,
  ...(upper?{minHeight:19.2,foundation:base,part:true}:{}),
  heightBasis:'Nested OSM ways '+podium+' (1-6) and '+tower+' (6-9), 3.2 m per level visual estimate',
  visualHeightSource:b.source};
}

export function reviewedBuildingHeight(b,buildings){
 if(buildings&&(b.id===podium||b.id===tower))return stackedHeight(b,buildings);
 const row=REVIEWED_BUILDING_HEIGHTS[b.id];
 if(!row||b.h!==row.previous||b.originalHeight!=null||b.part||b.minHeight>0||
  b.p?.length!==row.vertices||b.p[0][0]!==row.anchor[0]||b.p[0][1]!==row.anchor[1])return b;
 // A future source refresh with vertical data takes precedence. Preserve
 // the conflicting Tahir Sinani pair only while it is still exactly 1 / 8.
 const height=b.tags?.height,levels=b.tags?.['building:levels'];
 if(row.previous===1?height!=='1'||levels!=='8':height!=null||levels!=null)return b;
 if((row.method==='name'||row.method==='named-exterior')&&b.name!==row.label)return b;
 if(row.method==='named-exterior'&&(b.tags?.name!==row.label||b.tags?.['addr:street']!==row.street||b.tags?.tourism!=='hotel'||b.roofShape!=null||b.tags?.['roof:shape']!=null||b.tags?.['building:parts']!=null))return b;
 if(row.method==='photo'||row.method==='occupancy'||row.method==='street'||row.method==='named-exterior'){
  if(b.tags?.building!==row.use||b.heightSource!=='unknown'||b.levels!=null||b.holes?.length||
     b.p.some(([x,z],i)=>Math.round(x*100)!==row.cm[i*2]||Math.round(z*100)!==row.cm[i*2+1]))return b;
  if(row.method==='photo')b={...b,reviewedWall:row.wall};
  else if(b.roofHeight!=null||b.tags?.['building:part']!=null||b.tags?.['building:min_level']!=null||
          b.tags?.min_height!=null||b.tags?.['roof:levels']!=null||(row.method==='street'||row.method==='named-exterior')&&b.tags?.['roof:height']!=null||b.polygons?.length)return b;
  // Unlike a height observation, a street finish is optional. Explicit
  // material data always takes precedence over this visual approximation.
  if(row.method==='street'&&row.wall!=null&&!b.tags?.['building:colour']&&!b.tags?.['building:material'])
   b={...b,reviewedWall:row.wall,reviewedElevation:row.elevation};
 }
 const source=row.method==='occupancy'&&!row.photo
  ? 'https://www.openstreetmap.org/node/'+row.nodes[0][0]+'/history/'+row.nodes[0][1]
  : row.photo??'https://www.openstreetmap.org/way/'+b.id+'/history/'+row.version;
 return {...b,originalHeight:b.h,h:row.levels*32/10,visualLevels:row.levels,
  heightBasis:row.evidence+' · '+row.levels+' × 3.2 m visual estimate',
  visualHeightSource:source};
}

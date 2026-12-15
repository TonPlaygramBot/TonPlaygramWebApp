// © OpenStreetMap contributors, ODbL 1.0, Albania 2026-12-12T21:21:21Z.
// A minimum occupied height only. See docs/tirana-occupied-levels.md.
// Interior witnesses [OSM node, version, level, x, z] sorted highest first.
// All five outlines matched the retained way to the centimetre.
export const REVIEWED_INDOOR_LEVELS = {
 '383063109':{previous:3.2,anchor:[89.13,-551.53],vertices:19,levels:2,version:9,
  method:'occupancy',use:'apartments',label:'V Hair Salon and Matrix Fitness Center',
  evidence:'Minimum from mapped indoor occupancy through level 1',
  nodes:[[4538555894,7,1,99.94,-527.21],[11735193871,1,1,98.6,-540.1]],
  cm:[8913,-55153,10780,-55981,10860,-55800,10819,-55782,11020,-55327,11161,-55009,11259,-55053,11496,-54517,11406,-54477,11988,-53162,12024,-53082,11832,-52997,11641,-52913,10049,-52208,9965,-52398,9211,-54100,9185,-54089,8771,-55027,8936,-55100]},
 '456810062':{previous:3.2,anchor:[704.44,-1688.25],vertices:48,levels:2,version:6,
  method:'occupancy',use:'yes',label:'Concord Center',
  evidence:'Minimum from mapped indoor occupancy through level 1',
  nodes:[[11544310508,1,1,657.5,-1644.94],[11544310509,1,1,704.92,-1652.5],[10215127274,2,-1,633.01,-1654.79],[10269228045,3,-1,644.39,-1642.82]],
  cm:[70444,-168825,70546,-168404,70757,-167533,70983,-166597,71174,-165811,71420,-164795,71500,-164463,70170,-164141,70086,-164491,70035,-164697,68628,-164356,68674,-164169,68763,-163798,67489,-163491,67395,-163879,67338,-164118,65976,-163790,66030,-163567,66114,-163218,64761,-162892,64672,-163259,64596,-163574,62809,-163142,62880,-162850,62966,-162496,61799,-162214,61710,-162583,61303,-164268,60861,-166101,60774,-166461,62019,-166762,62106,-166397,62154,-166199,63884,-166616,63838,-166809,63757,-167144,65010,-167446,65092,-167107,65162,-166815,66627,-167169,66559,-167455,66479,-167782,67581,-168048,67661,-167718,67731,-167429,69343,-167819,69276,-168101,69174,-168517]},
 '474922329':{previous:3.2,anchor:[-3954.28,-1996.5],vertices:9,levels:4,version:9,
  method:'occupancy',use:'commercial',label:'Pajtoni Center',
  evidence:'Minimum from mapped indoor occupancy through level 3',
  nodes:[[11608509936,1,3,-3976.11,-1994.12],[10566611279,3,2,-3999.87,-2007.23],[11608509937,1,2,-4007.77,-1994.12],[11608509934,1,1,-3998.81,-1993.0],[10566611275,3,0,-3981.59,-1982.04],[10566611277,3,0,-3984.54,-1975.06]],
  cm:[-395428,-199650,-395626,-199233,-397195,-195931,-397384,-196021,-400616,-197556,-401459,-197956,-402165,-198292,-404274,-199293,-402508,-203011]},
 '726001462':{previous:3.2,anchor:[1110.52,-36.38],vertices:4,levels:2,version:1,
  method:'occupancy',use:'residential',label:'Mobileri Juart and Fed Invest, Rruga Ali Demi',
  evidence:'Minimum from mapped indoor occupancy through level 1',
  nodes:[[6806741527,3,1,1116.03,-32.62],[11564998779,1,0,1112.89,-30.77]],
  cm:[111052,-3638,113732,-4199,113880,-3491,111200,-2931]},
 '1248895609':{previous:3.2,anchor:[-3600.19,-1638.54],vertices:12,levels:2,version:1,
  method:'occupancy',use:'yes',label:'Casa Italia',
  evidence:'Minimum from mapped indoor occupancy through level 1',
  nodes:[[11608452758,1,1,-3604.01,-1590.8],[11608452759,2,1,-3576.47,-1639.62],[11608452767,2,1,-3570.59,-1637.29],[11608509922,1,1,-3598.5,-1610.42],[11608509923,1,1,-3576.44,-1611.69],[11608452757,1,0,-3593.89,-1586.51]],
  cm:[-360019,-163854,-359745,-163706,-358455,-166459,-356978,-165814,-356696,-165691,-354967,-164936,-358566,-156617,-360021,-156397,-362451,-157575,-362544,-158219,-360571,-162643,-360292,-163270]},
};

// Upper-level occupancy with an independent street photograph. The count
// is capped at the visible minimum where the roof or upper rows are unclear.
// The Start Pizza pair has addr:floor=1 and two neighbours at G / level=0.
export const PHOTO_CHECKED_OCCUPANCY = {
 '713119300':{previous:3.2,anchor:[-1311.11,1677.5],vertices:8,levels:2,version:3,
  method:'occupancy',use:'yes',label:'Start Pizza and Stela',
  evidence:'Four shop addresses distinguish the ground floor from the first floor',
  photo:'https://panoramax.xyz/#pic=5894498a-9cfb-45de-b171-44d09fde678b',
  nodes:[[14006607475,1,1,-1314.05,1679.82],[14006607479,1,1,-1318.23,1679.0],[14006607477,1,0,-1313.08,1677.28],[14006607478,1,0,-1316.24,1676.46]],
  cm:[-131111,167750,-131915,167345,-132143,167792,-132179,167807,-132282,168005,-132255,168034,-132422,168347,-131588,168759]},
 '56015578':{previous:3.2,anchor:[-276.76,1350.21],vertices:6,levels:3,version:6,
  method:'occupancy',use:'yes',label:'Sami Frashëri',
  evidence:'Entry level and at least two upper window rows along the office frontage',
  photo:'https://panoramax.xyz/#pic=9f0ad765-6518-4542-9854-e3d0c0ad319b',
  nodes:[[3889414303,5,4,-264.41,1362.53]],
  cm:[-27676,135021,-25808,134630,-25033,138330,-26302,138596,-26965,135430,-27564,135555]},
 '1211063208':{previous:3.2,anchor:[-3656.94,-1848.9],vertices:16,levels:3,version:3,
  method:'occupancy',use:'apartments',label:'Rruga Kastriotët',
  evidence:'At least three visible tiers on the curved frontage and the adjoining wing',
  photo:'https://panoramax.xyz/#pic=a28dcd6d-7791-492c-ae8c-2a6f9c0a9ddf',
  nodes:[[11945328078,1,2,-3620.45,-1889.12]],
  cm:[-365694,-184890,-364392,-186756,-362431,-187899,-362309,-187970,-362517,-188377,-363495,-190285,-361431,-191461,-359588,-188144,-359574,-187782,-359689,-187407,-359935,-187219,-360224,-187103,-360673,-187045,-361616,-186479,-363380,-185419,-365274,-184282]},
 '1241934700':{previous:3.2,anchor:[-1278.71,81.21],vertices:9,levels:4,version:2,
  method:'occupancy',use:'apartments',label:'Frederik Shiroka by Muhamet Gjollesha',
  evidence:'Three window rows over the street frontage at the brick end',
  photo:'https://panoramax.xyz/#pic=6c53c16e-7662-4bf6-b7e5-b56f81cfe555',
  nodes:[[11784787868,1,4,-1293.11,66.9]],
  cm:[-127871,8121,-129733,2603,-131478,3192,-131140,4192,-130779,4070,-129877,6744,-129701,7268,-129490,7197,-129045,8517]},
};

// © OpenStreetMap contributors, ODbL-1.0. See docs/tirana-myslym-shyri.md.
// x, z and OSM node of the *road*, then the way continuing east from it.
// Only the four cycleway:right=track runs. The shared bus lane is separate.
const spine=[
  [-1186.04,446.11,'4539917009',457933456],
  [-1166.93,439.87,'2450860504',457933456],
  [-1158.49,437.25,'11092536888',457933456],
  [-1122.05,425.95,'2607893938',457933456],
  [-1117.45,424.55,'11092536899',457933456],
  [-1070.98,410.33,'11092574089',457933456],
  [-1036.27,399.69,'6938359635',457933456],
  [-1032.65,398.6,'1877198216',457933456],
  [-1013.36,392.69,'3883759802',457933456],
  [-1005.78,390.7,'1854612498',173691260],
  [-968.25,382.57,'258204691',173691260],
  [-934.46,375.42,'4539916503',173691260],
  [-929.87,374.45,'1854612499',173691260],
  [-874.69,362.73,'11106084034',173691260],
  [-803.59,347.74,'6882923945',173691260],
  [-796.83,346.31,'4157620341',173691260],
  [-793.25,345.55,'4653384387',173691260],
  [-742.81,334.9,'4370965307',173691260],
  [-722.38,330.95,'2608865172',173691260],
  [-706.0,327.09,'11072167885',173691260],
  [-647.72,314.76,'4653148031',173691260],
  [-644.31,314.03,'4370965306',173691260],
  [-610.35,306.85,'11092548682',173691260],
  [-558.67,295.92,'2608865181',173691260],
  [-529.56,289.77,'4370934967',173691260],
  [-516.12,286.92,'6178380330',173691260],
  [-508.64,285.34,'1843778436',458689204],
  [-451.01,273.22,'4652898415',458689204],
  [-395.08,261.26,'4547969123',458689204],
  [-301.14,241.73,'4545057900',458689204],
  [-275.39,236.32,'4652898310',458689204],
  [-224.1,225.55,'6178380291',458689204],
  [-217.44,224.14,'4191940997',674375241],
  [-201.26,220.71,'11212632563',674375241],
  [-175.91,215.35,'9010734956',674375241],
  [-167.66,213.6,'4547969120',674375241],
  [-158.65,211.7,'4539916527']
];

// Reject stale matches on change of road direction, scale or junction layout.
// Several side streets use the same name. A name-only query would paint them too.
export function myslymTrack(roads,cycles){
 const index=new Map(spine.map(([x],i)=>[x,i]));
 const confirmed=new Set();
 for(const r of roads){
  if(r.walk||r.bridge||r.tunnel||r.w!==6.2||r.name!=='Rruga Myslym Shyri')continue;
  const i=index.get(r.a[0]);
  if(i!==undefined&&i+1<spine.length&&spine[i][1]===r.a[1]&&
    spine[i+1][0]===r.b[0]&&spine[i+1][1]===r.b[1])confirmed.add(i);
 }
 // A future traced path owns its portion. The existing cycle layer also
 // checks neighbouring paths in space before emitting any paint.
 const existing=new Set(cycles.map(s=>s.way));
 const normals=spine.slice(1).map(([x,z],i)=>{
  const dx=x-spine[i][0],dz=z-spine[i][1],length=Math.hypot(dx,dz);
  return [-dz/length,dx/length];
 });
 // The game's 6.2 m carriageway has a 1.9 m apron. Keep the authored
 // 1.38 m strip entirely on that apron, joined across OSM way boundaries.
 const path=spine.map(([x,z],i)=>{
  const [a,b]=normals[i-1]??normals[0],[c,d]=normals[i]??normals[i-1];
  const scale=4.1/(1+a*c+b*d);
  return [x+(a+c)*scale,z+(b+d)*scale];
 });
 const result=[];
 for(let i=0;i+1<spine.length;i++){
  const way='way/'+spine[i][3];
  if(!confirmed.has(i)||existing.has(way))continue;
  result.push({way,nodes:[spine[i][2],spine[i+1][2]],a:path[i],b:path[i+1],
   tags:{'cycleway:right':'track',oneway:'yes'},kind:'path',side:1,oneway:1,district:true,
   width:1.38,widthAccuracy:'estimated',surface:'asphalt',evidence:'osm-side-track-estimated-offset'});
 }
 return result;
}

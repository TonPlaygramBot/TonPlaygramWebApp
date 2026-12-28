// Offline only. Install recast-navigation@0.44.0 in a scratch prefix (see docs).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
import {WORLD} from '../../src/games/tiranastreets-november/shared/world.mjs';
import {SIGNALS} from '../../src/games/tiranastreets-november/shared/streetLayout.mjs';

const prefix=process.env.RECAST_PREFIX;
const dir=dirname(createRequire(import.meta.url).resolve('recast-navigation',prefix?{paths:[prefix]}:undefined));
const {version}=JSON.parse(readFileSync(join(dir,'package.json')));
assert.equal(version,'0.44.0');
const {init,NavMeshQuery,exportNavMesh,importNavMesh}=await import(pathToFileURL(join(dir,'index.mjs')));
const {generateTiledNavMesh}=await import(pathToFileURL(join(dir,'generators.mjs')));
await init();

// Only the four contiguous, ground-level walking links at each light enter
// Recast. Keep the street, river and elevated bridge outside the mesh.
function bake(signalId,ids,barrier){
  const signal=SIGNALS.find(s=>s.id===signalId);
  assert.equal(signal.crossing,true);
  const roads=ids.map((id,i)=>{
    const r=WORLD.roads.find(r=>r.id===id);
    assert.ok(r.walk&&!r.layer&&!r.bridge&&!r.tunnel&&r.access!=='private'&&r.foot!=='no');
    assert.equal(r.tags.footway,i===0||i===3?'sidewalk':'crossing');
    return {id,w:r.w,a:r.a,b:r.b};
  });
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  const other=(r,p)=>{
    assert.ok(same(r.a,p)||same(r.b,p),'Disconnected link '+r.id);
    return same(r.a,p)?r.b:r.a;
  };
  const nodes=[other(roads[0],roads[1].a),roads[1].a,roads[1].b,roads[2].b,other(roads[3],roads[2].b)];
  assert.deepEqual(roads[2].a,nodes[2]);
  // Signal and crossing centre must belong to the same mapped road.
  const carriageway=WORLD.roads.filter(r=>!r.walk&&r.name===signal.name);
  assert.ok(carriageway.some(r=>same(r.a,nodes[2])||same(r.b,nodes[2])));
  assert.ok(carriageway.some(r=>[r.nodeA,r.nodeB].includes(signal.id.slice(5))));
  const mapVersion=createHash('sha256').update(JSON.stringify({signal,roads})).digest('hex');
  const [ox,oz]=nodes[2];
  const local=([x,z])=>({x:x-ox,y:0,z:z-oz});
  const round=n=>Math.round(n*1000)/1000;
  const global=p=>[round(p.x+ox),round(p.z+oz)];
  const config={cs:.05,ch:.1,tileSize:96,walkableRadius:9,walkableHeight:18,walkableClimb:2,
    minRegionArea:1,mergeRegionArea:6,maxSimplificationError:.55};
  // A removable test barrier occupies one edge of the opposite sidewalk.
  const assets={mapVersion,ids,version,origin:nodes[2],config,barrier,meshes:[]};
  const route={mapVersion,signal:signal.id,revision:signal.version,nodes,alternatives:[]};
  for(const blocked of [false,true]){
    const positions=[],indices=[];
    for(const [i,road] of roads.entries()){
      const a=local(nodes[i]),b=local(nodes[i+1]),half=road.w/2;
      const len=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/len,uz=(b.z-a.z)/len;
      function strip(from,to,left,right){
        const k=positions.length/3;
        for(const [d,s] of [[from,left],[from,right],[to,right],[to,left]]){
          positions.push(a.x+ux*d-uz*s,0,a.z+uz*d+ux*s);
        }
        indices.push(k,k+1,k+2,k,k+2,k+3);
      }
      // Narrow end caps cover the shared game waypoint, including its radius.
      if(blocked&&i===3){
        // Recast rounds the eroded corners. Leave longitudinal clearance
        // for the square corners of the game's swept obstacle test.
        const from=barrier.from-.35,to=barrier.to+.35;
        strip(-.7,from,-half,half);
        strip(from,to,barrier.edge,half);
        strip(to,len+.7,-half,half);
      }else strip(-.7,len+.7,-half,half);
    }
    const build=generateTiledNavMesh(positions,indices,config);
    assert.ok(build.success,build.error);
    const packed=deflateRawSync(exportNavMesh(build.navMesh));
    build.navMesh.destroy();
    const {navMesh}=importNavMesh(inflateRawSync(packed));
    let tiles=0;
    for(let i=0;i<navMesh.getMaxTiles();i++)if(navMesh.getTile(i).header())tiles++;
    assert.ok(tiles>1);
    const query=new NavMeshQuery(navMesh);
    assets.meshes.push({blocked,tiles,data:packed.toString('base64')});
    function path(a,b,times){
      const start=local(a),end=local(b),options={halfExtents:{x:.2,y:.4,z:.2}};
      const t=performance.now();
      const result=query.computePath(start,end,options);
      times?.push(performance.now()-t);
      assert.ok(result.success,JSON.stringify(result.error));
      const points=result.path.map(global);
      assert.deepEqual(points[0],a);
      assert.deepEqual(points.at(-1),b,'Reject partial corridors');
      return points;
    }
    // Both directions are solved, since the straight path may choose different
    // corners. City AI still decides at every node and owns all traffic checks.
    const legs=[];
    for(let i=0;i<4;i++)for(const d of [0,1]){
      legs.push(path(nodes[i+d],nodes[i+1-d]).slice(1,-1));
    }
    if(blocked)assert.ok(legs[6].length&&legs[7].length);
    route.alternatives.push(legs);
    const times=[];
    for(let i=0;i<20;i++){
      const j=i%2?4:0, next=i%2?3:1;
      const start=nodes[j].map((x,k)=>round(x+(nodes[next][k]-x)*.016*Math.floor(i/2)));
      const points=path(start,nodes[4-j],times);
      assert.ok(points.length>2);
    }
    times.sort((a,b)=>a-b);
    console.log({street:signal.name,blocked,tiles,queries:times.length,medianMs:times[9],p95Ms:times[18],maxMs:times.at(-1)});
    query.destroy();navMesh.destroy();
  }
  return {assets,route};
}

const crossings=[
  bake('node/6300933257',['1244237896:0','1256318429:0','1256318429:1','1225090165:9'],{from:5,to:6,edge:-.08}),
  bake('node/4551140781',['1244152109:15','1267683533:0','1267683533:1','1267683529:0'],{from:1.9,to:2.9,edge:-.08}),
];
function emit(name,data){
  const url=new URL(name,import.meta.url);
  if(process.argv.includes('--check'))assert.equal(readFileSync(url,'utf8'),data,name);
  else writeFileSync(url,data);
}
emit('pedestrianCrossing.tiles.json',JSON.stringify(crossings.map(c=>c.assets),null,2)+'\n');
emit('../../src/games/tiranastreets-november/shared/pedestrianCrossingData.mjs',
  '// Generated by bakePedestrianCrossing.mjs. © OpenStreetMap contributors, ODbL 1.0.\n'+
  'export const CROSSINGS = '+JSON.stringify(crossings.map(c=>c.route))+';\n');

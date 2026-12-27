import test from 'node:test';
import {readFile} from "node:fs/promises";
import assert from 'node:assert/strict';
import {LOCAL_ACTIVITIES,localActivityURL} from '../webapp/src/games/tirana-street-detail/lobbyModes.mjs';
import {buildRoadDetails,cyclingSide,segmentDistance,createPostCollider,ribbonExclusion,POST_RADIUS,POST_HEIGHT} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {buildSharedGameCast,chooseSharedHuman} from '../webapp/src/games/tiranastreets/street-career/sharedCastCore.mjs';
import {finishSVG,buildFinishGltf,surfaceUV} from '../webapp/src/games/tirana-street-detail/finishAssets.mjs';
const road={a:[0,0],b:[100,0],w:10,walk:false,name:'Bulevardi Bajram Curri'};
const world=()=>({roads:[structuredClone(road)],buildings:[]});
const river=[{line:[[0,20],[100,20]],width:12}];
const signals=[{x:50,z:0,width:10,yaw:Math.PI/2}];
test('Career is a first-class lobby activity pointing to the actual game route',()=>{assert.equal(LOCAL_ACTIVITIES[0].title,'Career mode');assert.equal(localActivityURL('street-career'),'/games/tiranastreets?mode=ai&activity=street-career');});
test('City Stories keeps its legacy URL and the online match parameters never leak',()=>{const u=new URL(localActivityURL('career'),'https://example.test');assert.equal(u.searchParams.get('activity'),'career');for(const key of ['stake','tableId','token','roomId'])assert.equal(u.searchParams.has(key),false);assert.throws(()=>localActivityURL('online'));});
test('street generation is deterministic and leaves source data unchanged',()=>{const w=world(),copy=structuredClone(w),a=buildRoadDetails(w,{river,signals});assert.deepEqual(w,copy);assert.deepEqual(a,buildRoadDetails(w,{river,signals}));assert.ok(a.decals.length);assert.ok(Object.isFrozen(a.posts));});
test('only supported source cycle tags or the labelled Lana approximation add lanes',()=>{assert.equal(cyclingSide({...road,name:'Unreviewed avenue'},river),null);assert.equal(cyclingSide(road,[]),null);assert.equal(cyclingSide({...road,w:6},river),null);assert.equal(cyclingSide({...road,bicycle:'no'},river),null);assert.equal(cyclingSide(road,river).evidence,'authored-lana-corridor');assert.equal(cyclingSide({...road,cyclewayRight:'track'},[]).evidence,'source-tag');});
test('cycleway:right follows the original OSM way direction rather than flipped screen axes',()=>{const w={roads:[{...road,a:[0,100],b:[0,0],cyclewayRight:'lane',name:'Source cycleway'}],buildings:[]};const lane=buildRoadDetails(w).decals.filter(d=>d.kind==='cycle-bed');assert.ok(lane.length);assert.ok(lane.every(d=>d.x>0));});
test('river-side selection remains geographically stable when a road is reversed',()=>{const a=buildRoadDetails(world(),{river}).decals.filter(d=>d.kind==='cycle-bed'),w=world();[w.roads[0].a,w.roads[0].b]=[w.roads[0].b,w.roads[0].a];const b=buildRoadDetails(w,{river}).decals.filter(d=>d.kind==='cycle-bed');assert.ok(a.every(p=>p.z>0));assert.ok(b.every(p=>p.z>0));});
test('wide ordinary roads receive white edge lines without being marked as cycleways',()=>{const w=world();w.roads[0].name='Ordinary street';const d=buildRoadDetails(w);assert.ok(d.decals.some(p=>p.kind==='edge'));assert.equal(d.decals.some(p=>p.kind==='cycle-bed'),false);});
test('narrow roads, bridges, private access and tunnels are not repainted as new car lanes',()=>{for(const extra of [{w:3},{bridge:true},{tunnel:true},{access:'private'}]){const w=world();Object.assign(w.roads[0],extra);assert.equal(buildRoadDetails(w).decals.some(p=>p.kind==='edge'),false);}});
test('explicitly unmarked streets retain cycle and crossing paint but skip synthetic white lane lines',()=>{
 const detail=tags=>buildRoadDetails({roads:[{...road,cyclewayRight:'lane',tags}]},{signals}).decals;
 const original=detail({});
 assert.deepEqual(detail({lane_markings:'yes'}),original);
 const retained=original.filter(p=>p.kind!=='edge'&&p.kind!=='center');
 assert.ok(retained.some(p=>p.kind==='cycle-edge')&&retained.some(p=>p.kind==='zebra'));
 assert.deepEqual(detail({lane_markings:'no'}),retained);
});
const through=[
 {way:'main',a:[-15,0],b:[0,0],w:6.2,nodeA:'west',nodeB:'join'},
 {way:'main',a:[0,0],b:[15,0],w:6.2,nodeA:'join',nodeB:'east'}
];
const drive={way:'drive',a:[0,0],b:[0,12],w:4,nodeA:'join',nodeB:'south',tags:{service:'driveway'}};
const edges=roads=>buildRoadDetails({roads},{includePosts:false}).decals.filter(p=>p.kind==='edge');
test('a shared driveway opens only its own shoulder, clipping the last paint sample precisely in either direction',()=>{
 const roads=[...through,drive],before=structuredClone(roads);
 const baseline=edges(through);
 const result=edges(roads);
 const opposite=rows=>rows.filter(p=>p.z<0);
 assert.deepEqual(opposite(result),opposite(baseline));
 const bounds=rows=>rows.filter(p=>p.z>0).map(p=>[p.x-p.d/2,p.x+p.d/2]).sort((a,b)=>a[0]-b[0]);
 const expected=bounds(baseline).flatMap(([a,b])=>{
   if(a< -2)return [[a,Math.min(-2,b)]];
   if(b>2)return [[Math.max(2,a),b]];
   return [];
 });
 assert.deepEqual(bounds(result),expected);
 const reversed=roads.map(r=>({...r,a:r.b,b:r.a,nodeA:r.nodeB,nodeB:r.nodeA}));
 const closest=rows=>Math.min(...rows.filter(p=>p.z>0).map(p=>Math.abs(p.x)-p.d/2));
 assert.equal(closest(edges(reversed)),2);
 assert.deepEqual(roads,before);
});
test('an oblique opening follows its projected width without erasing a sample on the far shoulder',()=>{
 const branch={...drive,b:[3,10]};
 const result=edges([...through,branch]);
 const projection=p=>(p.x*10-p.z*3)/Math.hypot(3,10);
 const spans=result.filter(p=>p.z>0).map(p=>{
   const half=(p.d*10+p.w*3)/(2*Math.hypot(3,10));
   return Math.abs(projection(p))-half;
 });
 assert.ok(Math.abs(Math.min(...spans)-branch.w/2)<1e-8);
 assert.deepEqual(result.filter(p=>p.z<0),edges(through).filter(p=>p.z<0));
});
test('parallel roads, bends, separate levels, short stubs and unproven joins leave original white edges untouched',()=>{
 const baseline=edges(through);
 for(const patch of [{nodeA:'other'},{nodeA:undefined},{a:[.05,0]},{way:'main'},{layer:1},{bridge:true},{tunnel:true},
   {walk:true},{cycle:true},{b:[1,1]},{b:[15,1]}]){
   assert.deepEqual(edges([...through,{...drive,...patch}]),baseline);
 }
 assert.deepEqual(edges([through[0],drive]),edges([through[0]]));
});
test('existing zebra and stop-line coordinates are preserved exactly',()=>{const d=buildRoadDetails(world(),{signals}),s=signals[0],bars=d.decals.filter(d=>d.kind==='zebra'),stop=d.decals.find(d=>d.kind==='stop');assert.ok(bars.length>4);assert.ok(bars.every(p=>Math.abs(p.x-47.9)<1e-8&&p.w===.48&&p.d===2.6));assert.ok(Math.abs(stop.x-50.75)<1e-8);});
test('cycle and edge paint leave crossing approaches clear',()=>{const d=buildRoadDetails(world(),{signals,river});for(const p of d.decals.filter(p=>['cycle-bed','cycle-edge','bicycle'].includes(p.kind)))assert.ok(Math.hypot(p.x-50,p.z)>9);});
test('concrete posts stay off road and away from crosswalks',()=>{const d=buildRoadDetails(world(),{signals});assert.ok(d.posts.length>0);for(const p of d.posts){assert.ok(segmentDistance(p.x,p.z,road.a,road.b)>road.w/2+.25);assert.ok(Math.hypot(p.x-50,p.z)>12);assert.equal(p.radius,POST_RADIUS);assert.equal(p.height,POST_HEIGHT);}});
test('posts leave intersecting footpaths and buildings clear',()=>{const w=world();w.roads.push({a:[20,-20],b:[20,20],w:4,walk:true});w.buildings.push({p:[[60,5],[100,5],[100,9],[60,9]]});const d=buildRoadDetails(w);for(const p of d.posts){assert.ok(segmentDistance(p.x,p.z,w.roads[1].a,w.roads[1].b)>=2.55);assert.ok(!(p.x>59.45&&p.x<100.55&&p.z>4.45&&p.z<9.55));}});
test('source-excluded shop/circuit areas receive neither posts nor paint',()=>{const d=buildRoadDetails(world(),{exclude:()=>true,signals,river});assert.equal(d.posts.length,0);assert.equal(d.decals.length,0);});
test('corrupt long segments, non-finite points and invalid widths cannot produce unbounded geometry',()=>{const w={roads:[{...road,w:NaN},{...road,a:[NaN,0]},{...road,b:[1e9,0]},{...road,w:99999}],buildings:[]};assert.equal(buildRoadDetails(w).decals.length,0);});
test('circle collision resolves coincident bodies and preserves finite coordinates',()=>{const p={id:'p',x:0,z:0,radius:.17,height:.78},resolve=createPostCollider([p]),b={x:0,z:0};assert.equal(resolve(b,.34),true);assert.ok(Math.hypot(b.x,b.z)>.51);assert.equal(resolve(b,.34),false);});
test('post collision broadphase snapshots positions and ignores invalid input',()=>{const p={x:0,z:0,radius:.17},resolve=createPostCollider([p]);p.x=100;const b={x:0,z:0};assert.equal(resolve(b,.34),true);assert.equal(resolve({x:NaN,z:0},.34),false);assert.equal(resolve({x:0,z:0},-1),false);});
test('race exclusions cover the closing segment and preserve outside road details',()=>{const ex=ribbonExclusion({points:[{x:0,z:0},{x:100,z:0},{x:100,z:100},{x:0,z:100}],width:10});assert.equal(ex(0,50),true);assert.equal(ex(50,0),true);assert.equal(ex(50,50),false);assert.equal(ex(-8,50,3),true);assert.throws(()=>ribbonExclusion({points:[],width:10}));});
const catalog=[{id:'rpm-current',label:'Chess Human',modelUrls:['https://threejs.org/examples/models/gltf/readyplayer.me.glb']},{id:'rpm-67d411-domino',label:'Casino Check',modelUrls:['https://models.readyplayer.me/abc.glb']},{id:'sketchfab-agent-47',license:'CC BY-NC',modelUrls:['https://models.readyplayer.me/forbidden.glb']}];
test('shared cast consumes the actual catalog URL and prefers the bundled Chess current avatar',()=>{const cast=buildSharedGameCast(catalog);assert.equal(cast.find(a=>a.id==='rpm-current').url,'/assets/table-tennis/chess-human.glb');assert.equal(cast.find(a=>a.id==='rpm-67d411-domino').url,'https://models.readyplayer.me/abc.glb');assert.ok(cast.some(a=>a.id==='athlete-female'));});
test('restricted, unknown or remote-injected models are not automatically enabled',()=>{const cast=buildSharedGameCast([...catalog,{id:'rpm-67e1b5-domino',modelUrls:['javascript:alert(1)','https://unknown.test/model.glb','https://user:pw@models.readyplayer.me/a.glb']}]);assert.equal(cast.some(a=>a.id==='sketchfab-agent-47'),false);assert.equal(cast.some(a=>a.id==='rpm-67e1b5-domino'),false);});
test('police use the Chess cast and military retains the game soldier',()=>{const cast=buildSharedGameCast(catalog);for(let i=0;i<30;i++)assert.match(chooseSharedHuman({id:String(i),kind:'police'},cast).id,/^rpm-/);assert.equal(chooseSharedHuman({id:'unit',kind:'military'},cast).id,'mixamo-soldier');});
test('human selection is deterministic and source registry is immutable',()=>{const copy=structuredClone(catalog),cast=buildSharedGameCast(catalog);assert.deepEqual(catalog,copy);assert.ok(Object.isFrozen(cast));assert.deepEqual(chooseSharedHuman({id:'same',kind:'civilian'},cast),chooseSharedHuman({id:'same',kind:'civilian'},cast));});
test('empty Chess catalog still gives visible local fallback roles',()=>{const cast=buildSharedGameCast([]);assert.equal(chooseSharedHuman({id:'cop',kind:'police'},cast).url,'/assets/table-tennis/chess-human.glb');assert.ok(chooseSharedHuman({id:'citizen',kind:'civilian'},cast));});
test('2K color/normal/ORM source maps are original, deterministic and do not embed external imagery',()=>{for(const c of ['color','normal','orm']){const svg=finishSVG(c);assert.match(svg,/width="2048" height="2048"/);assert.equal(svg,finishSVG(c));assert.doesNotMatch(svg,/<image|<script|foreignObject|href=/);}assert.throws(()=>finishSVG('bad'));assert.throws(()=>finishSVG('normal',9000));});
test('wall UVs change vertically with building height, without changing positions',()=>{assert.notDeepEqual(surfaceUV(1,1,1,0,0,1),surfaceUV(1,10,1,0,0,1));assert.notDeepEqual(surfaceUV(1,1,1,1,0,0),surfaceUV(1,10,1,1,0,0));assert.deepEqual(surfaceUV(4,0,8,0,1,0),[1,-2]);assert.throws(()=>surfaceUV(0,0,0,0,1,0,0));});
test('concrete glTF dimensions agree with shared physics and every triangle has correct winding',()=>{
 const g=buildFinishGltf(),bytes=Buffer.from(g.buffers[0].uri.split(',')[1],'base64');assert.equal(g.asset.version,'2.0');assert.equal(bytes.length,g.buffers[0].byteLength);
 const p=g.meshes[0].primitives[0],pa=g.accessors[p.attributes.POSITION],pv=g.bufferViews[pa.bufferView],na=g.accessors[p.attributes.NORMAL],nv=g.bufferViews[na.bufferView],ia=g.accessors[p.indices],iv=g.bufferViews[ia.bufferView];
 assert.ok(Math.abs(pa.max[1]-POST_HEIGHT)<1e-6);assert.ok(Math.abs(pa.max[0]-POST_RADIUS)<1e-6);
 for(let i=0;i<ia.count;i+=3){const ids=[0,1,2].map(k=>bytes.readUInt16LE(iv.byteOffset+(i+k)*2)),pts=ids.map(id=>[0,1,2].map(k=>bytes.readFloatLE(pv.byteOffset+id*12+k*4))),u=pts[1].map((v,k)=>v-pts[0][k]),v=pts[2].map((v,k)=>v-pts[0][k]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],normal=[0,1,2].map(k=>bytes.readFloatLE(nv.byteOffset+ids[0]*12+k*4));assert.ok(Math.hypot(...cross)>1e-9);assert.ok(cross.reduce((s,v,k)=>s+v*normal[k],0)>0);}
});
test('glTF material library uses standard PNG, normal and packed ORM channels',()=>{assert.throws(()=>buildFinishGltf({color:'data:image/svg+xml,hi'}));const image='data:image/png;base64,AAAA',g=buildFinishGltf({color:image,normal:image,orm:image});assert.equal(g.materials[0].normalTexture.index,1);assert.equal(g.materials[0].pbrMetallicRoughness.metallicRoughnessTexture.index,2);assert.equal(g.samplers[0].wrapS,10497);});

test('render profiles avoid duplicate FPS crossings while adding missing street-career zebras',async()=>{const {streetDetailProfile}=await import('../webapp/src/games/tirana-street-detail/roadDetailCore.mjs');assert.ok(streetDetailProfile('fps').skipPaint.includes('zebra'));assert.ok(!streetDetailProfile('street').skipPaint.includes('zebra'));assert.deepEqual(streetDetailProfile('racing').skipPaint,[]);assert.equal(streetDetailProfile('street').postY,.07);assert.equal(streetDetailProfile('fps').postY,.23);assert.equal(streetDetailProfile('racing').postY,.02);assert.throws(()=>streetDetailProfile('unknown'));});

test('turning off concrete posts preserves markings and creates no collision points',()=>{
 const world={buildings:[],roads:[{a:[0,0],b:[0,60],w:12,name:'Example'}]};
 const original=buildRoadDetails(world),removed=buildRoadDetails(world,{includePosts:false});
 assert.ok(original.posts.length>0);assert.equal(removed.posts.length,0);assert.deepEqual(removed.decals,original.decals);
});

test('clearance crosses grid boundaries, keeps small gaps and retains posts on unpainted roads',()=>{
  const lane={...road,a:[-64,0],b:[64,0],name:'Local'};
  const line=buildings=>buildRoadDetails({roads:[lane],buildings},{includePosts:false}).decals.filter(d=>d.kind==='edge');
  const footprints=offset=>[-32,32].map(x=>({p:[[x-1,offset],[x+1,offset],[x+1,2],[x-1,2]]}));
  assert.deepEqual(line(footprints(.31)),line([]));
  const clipped=line(footprints(.29));
  assert.ok(clipped.length);
  for(const x of [-32,32]){
    assert.ok(line([]).some(d=>Math.abs(x-d.x)<d.d/2));
    assert.ok(clipped.every(d=>Math.abs(x-d.x)>=d.d/2));
  }
  const unpainted=buildRoadDetails({roads:[{...lane,tags:{lane_markings:'no'}}]});
  assert.ok(unpainted.posts.length>0);
  assert.equal(unpainted.decals.length,0);
});

test('the street kit ships all baked PNGs with the requested dimensions and a small download budget', async () => {
  async function inspect(name, width, height) {
    const path = new URL('../webapp/src/games/tirana-street-detail/finish/'+name+'.png',import.meta.url);
    const png = await readFile(path);
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a',name);
    assert.equal(png.readUInt32BE(16),width,name);
    assert.equal(png.readUInt32BE(20),height,name);
    assert.equal(png.toString('ascii',png.length-8,png.length-4),'IEND',name);
    return png.length;
  }
  const glyph = await inspect('bicycle',256,512);
  for (const size of [1024,2048]) {
    const maps = await Promise.all(['color','normal','orm'].map(key=>inspect(key+'-'+size,size,size)));
    assert.ok(maps.reduce((n,bytes)=>n+bytes,glyph) < (size===1024 ? 80 : 180)*1024);
  }
});

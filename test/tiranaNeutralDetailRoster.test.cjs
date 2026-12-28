const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, webcrypto } = require('node:crypto');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');
const root=path.resolve(__dirname,'..','webapp');
const mod=import(pathToFileURL(path.join(root,'src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs')).href);
const npc=id=>({id,kind:'civilian',health:100,motion:'walk',anim:'walk',speed:1.4});
const asset={id:'tirana-citizen-0',url:'/assets/tirana-streets/population/citizen-0.glb',sourceId:'citizen0',roles:['civilian']};

test('15 distinct inventoried assets; 15 individually admitted per-session profile receipts',async()=>{
 const m=await mod; assert.equal(m.NEUTRAL_CIVILIAN_ROSTER_V2.length,15);
 assert.equal(new Set(m.NEUTRAL_CIVILIAN_ROSTER_V2.map(x=>x.sha256)).size,15);
 assert.equal(m.NEUTRAL_CIVILIAN_ROSTER_V2.filter(x=>x.state==='eligible-one-per-session').length,15);
 assert.equal(m.NEUTRAL_DETAIL_PROFILES.length,15);
 assert.equal(new Set(m.NEUTRAL_DETAIL_PROFILES.map(p=>p.receipt.sha256)).size,15);
 assert.equal(new Set(m.NEUTRAL_DETAIL_PROFILES.map(p=>p.asset.url)).size,15);
 for(const p of m.NEUTRAL_DETAIL_PROFILES){assert.equal(m.neutralDetailProfileForUrl(p.asset.url),p);assert.ok(m.NEUTRAL_CIVILIAN_ROSTER_V2.some(r=>r.sha256===p.sourceIdentitySha&&r.state==='eligible-one-per-session'));assert.ok(p.receipt.bytes<16*1024*1024);assert.ok(p.receipt.triangles<=46766);assert.equal(p.receipt.draws,8);assert.equal(p.receipt.joints,52);assert.ok(p.proxy.every(i=>Number.isInteger(i)&&i>=0&&i<p.receipt.shoeVerts));}
 assert.equal(m.neutralDetailProfileForUrl('/unapproved.glb'),undefined);
});
test('manual High picks a single stable profile and one actor; explicit mode boundary closes',async()=>{
 const m=await mod;
 for(let k=0;k<15;k++){
  const r=new m.NeutralDetailReservation();
  assert.equal(r.selectProfile(false,k),null);
  assert.equal(r.choose(npc('a'),asset,false,true,1),false);
  r.markOriginal('a');const p=r.selectProfile(true,k);assert.equal(p,m.NEUTRAL_DETAIL_PROFILES[k]);
  assert.equal(r.selectProfile(true,k+1),p);assert.equal(r.selectedProfile(),p);
  assert.equal(r.choose(npc('a'),asset,true,true,1),false);
  assert.equal(r.choose(npc('b'),asset,true,false,1),false);
  assert.equal(r.choose(npc('b'),asset,true,true,1),true);
  assert.equal(r.choose(npc('c'),asset,true,true,1),false);
  assert.equal(r.choose(npc('b'),asset,false,true,1),true);
  assert.equal(r.asset(asset).id,asset.id);assert.equal(r.asset(asset).url,p.asset.url);
  assert.equal(r.selectProfile(false,k+1),null);
  assert.equal(r.endScope(),'b');assert.equal(r.isClosed(),true);
  assert.equal(r.choose(npc('b'),asset,true,true,1),false);assert.equal(r.wantsSource(true),false);
 }
 assert.equal(m.neutralCivilianPose(npc('d'),3.100000000000004),true);
 assert.equal(m.neutralCivilianPose(npc('d'),3.10001),false);
});
test('15 pinned assets are packaged; cross-profile, bit-flipped, truncated bytes fail closed',async()=>{
 const m=await mod,ps=m.NEUTRAL_DETAIL_PROFILES;
 const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 for(let i=0;i<ps.length;i++){const p=ps[i],bytes=fs.readFileSync(path.join(root,'public',p.asset.url));
  assert.equal(bytes.byteLength,p.receipt.bytes);
  assert.equal(await m.verifyNeutralDetailBytes(ab(bytes),p,webcrypto.subtle),true);
  assert.equal(await m.verifyNeutralDetailBytes(ab(bytes),ps[(i+1)%ps.length],webcrypto.subtle),false);
  const bad=Buffer.from(bytes);bad[99]^=1;assert.equal(await m.verifyNeutralDetailBytes(ab(bad),p,webcrypto.subtle),false);
  assert.equal(await m.verifyNeutralDetailBytes(ab(bytes.subarray(1)),p,webcrypto.subtle),false);
 }
});

test('Racing shared city optional pack excludes detailed neutral profiles and venue guests; Career still retains them',async t=>{
 const m=await mod;const {GAME_PACK_DEFINITIONS,generateBuiltGamePacks}=await import(pathToFileURL(path.join(root,'scripts/generate-game-pack-manifests.mjs')).href);
 const {generateBuiltAppPack}=await import(pathToFileURL(path.join(root,'scripts/generate-app-pack-manifest.mjs')).href);
 const {pruneNativeGamePacks}=await import(pathToFileURL(path.join(root,'scripts/prune-native-game-packs.mjs')).href);
 const {VENUE_GUESTS}=await import(pathToFileURL(path.join(root,'src/games/tiranastreets-november/street-career/city/venueGuestCatalog.mjs')).href);
 const {guestAtVisit,GUEST_PAIRS}=await import(pathToFileURL(path.join(root,'src/games/tiranastreets-november/street-career/city/venueGuestPolicy.mjs')).href);
 const shared=GAME_PACK_DEFINITIONS.find(p=>p.id==='shared-tirana-city');assert.ok(shared);
 assert.ok(shared.roots.includes('assets/tirana-streets'));assert.ok(shared.excludeRoots.includes('assets/tirana-streets/vehicle-collection'));
 assert.ok(shared.excludeRoots.includes('assets/tirana-streets/population/venue-guests'));
 for(const p of m.NEUTRAL_DETAIL_PROFILES)assert.ok(shared.excludeFiles.includes(p.asset.url.slice(1)),p.asset.url);
 for(const name of ['leafy-grass-diff.webp','leafy-grass-nor_gl.webp','leafy-grass-rough.webp'])assert.ok(shared.excludeFiles.includes('assets/tirana-streets/materials/'+name));
 const dir=fs.mkdtempSync(path.join(tmpdir(),'neutral-city-pack-'));
 const cdnBefore=process.env.GAME_PACK_CDN_BASE_URL;
 t.after(()=>{
  if(cdnBefore===undefined)delete process.env.GAME_PACK_CDN_BASE_URL;
  else process.env.GAME_PACK_CDN_BASE_URL=cdnBefore;
  fs.rmSync(dir,{recursive:true,force:true});
 });
 const fixture=(url,bytes)=>{const file=path.join(dir,url);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);};
 fixture('/index.html','<script type="module" src="/assets/main.js"></script>');
 fixture('/version.json','{"build":"neutral-city-pack-fixture"}');
 fixture('/assets/main.js','export{}');
 const city='/assets/tirana-streets/example.glb',vehicle='/assets/tirana-streets/vehicle-collection/example.glb';
 fixture(city,'ordinary city');fixture(vehicle,'ordinary vehicle');
 for(const p of m.NEUTRAL_DETAIL_PROFILES)fixture(p.asset.url,'optional neutral fixture');
 for(const a of [...VENUE_GUESTS,...GUEST_PAIRS.flat()]){
  // Use the exact authored guest bytes, not an empty directory or a wildcard-only check.
  const bytes=fs.readFileSync(path.join(root,'public',a.url));
  assert.equal(bytes.length,a.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);
  fixture(a.url,bytes);
 }
 const banner='/assets/tirana-streets/population/venue-guests/props/baca-banner.png';
 const bannerBytes=fs.readFileSync(path.join(root,'public',banner));fixture(banner,bannerBytes);
 process.env.GAME_PACK_CDN_BASE_URL='https://cdn.example.invalid';
 const catalog=await generateBuiltGamePacks(dir);
 const packs=new Map(catalog.packs.map(p=>[p.id,p]));
 const seen=new Set(),race=new Set();
 function visit(id){
  if(seen.has(id))return;seen.add(id);
  assert.ok(packs.has(id),id);
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,packs.get(id).manifestUrl)));
  for(const a of manifest.assets)race.add(a.url);
  for(const dep of manifest.dependencies)visit(dep);
 }
 visit('racing-royal');
 assert.ok(race.has(city));assert.ok(race.has(vehicle));
 for(const p of m.NEUTRAL_DETAIL_PROFILES)assert.ok(!race.has(p.asset.url),p.asset.url);
 for(const a of [...VENUE_GUESTS,...GUEST_PAIRS.flat()])assert.ok(!race.has(a.url),a.url);
 assert.ok(!race.has(banner),banner);
 const {manifest:home}=await generateBuiltAppPack(dir);
 const homeAssets=new Map(home.assets.map(a=>[a.url,a]));
 assert.equal(homeAssets.get(banner)?.sha256,createHash('sha256').update(bannerBytes).digest('hex'));
 for(const a of [...VENUE_GUESTS,...GUEST_PAIRS.flat()]){
  const entry=homeAssets.get(a.url);assert.ok(entry,a.url);
  assert.equal(entry.sourceUrl,a.url);assert.equal(entry.size,a.bytes);
  assert.equal(entry.sha256,a.sha256);assert.equal(entry.nativeRemovable,false);
 }
 await pruneNativeGamePacks({distDir:dir});
 // Career selects one same-origin guest at runtime. The file must still be
 // available at that URL after native pruning, with its pinned bytes intact.
 const guest=guestAtVisit(0),retained=fs.readFileSync(path.join(dir,guest.url));
 assert.equal(retained.byteLength,guest.bytes);
 assert.equal(createHash('sha256').update(retained).digest('hex'),guest.sha256);
});

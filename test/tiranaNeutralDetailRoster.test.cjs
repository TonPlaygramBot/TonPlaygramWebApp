const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const root=path.resolve(__dirname,'..','webapp');
const mod=import(pathToFileURL(path.join(root,'src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs')).href);
const npc=id=>({id,kind:'civilian',health:100,motion:'walk',anim:'walk',speed:1.4});
const asset={id:'tirana-citizen-0',url:'/assets/tirana-streets/population/citizen-0.glb',sourceId:'citizen0',roles:['civilian']};
test('15 distinct inventoried assets; held models not admitted as sources',async()=>{
 const m=await mod; assert.equal(m.NEUTRAL_CIVILIAN_ROSTER_V1.length,15);
 assert.equal(new Set(m.NEUTRAL_CIVILIAN_ROSTER_V1.map(x=>x.sha256)).size,15);
 assert.equal(m.NEUTRAL_CIVILIAN_ROSTER_V1.filter(x=>x.state==='pilot-identity').length,1);
});
test('manual High one stable neutral visual reservation, no late swap; explicit mode boundary closes',async()=>{
 const m=await mod,r=new m.NeutralDetailReservation();
 assert.equal(r.choose(npc('a'),asset,false,true,1),false);
 r.markOriginal('a');assert.equal(r.choose(npc('a'),asset,true,true,1),false);
 assert.equal(r.choose(npc('b'),asset,true,false,1),false);
 assert.equal(r.choose(npc('b'),asset,true,true,1),true);
 assert.equal(r.choose(npc('c'),asset,true,true,1),false);
 assert.equal(r.choose(npc('b'),asset,false,true,1),true);
 assert.equal(r.asset(asset).id,asset.id);
 assert.equal(r.endScope(),'b');assert.equal(r.isClosed(),true);
 assert.equal(r.choose(npc('b'),asset,true,true,1),false);
 assert.equal(r.wantsSource(true),false);
 assert.equal(m.neutralCivilianPose(npc('d'),3.100000000000004),true);
 assert.equal(m.neutralCivilianPose(npc('d'),3.10001),false);
});
test('pinned asset is packaged and bit-flipped or truncated bytes fail closed',async()=>{
 const m=await mod,bytes=fs.readFileSync(path.join(root,'public',m.NEUTRAL_DETAIL_ASSET.url));
 assert.equal(bytes.byteLength,m.NEUTRAL_DETAIL_RECEIPT.bytes);
 const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 assert.equal(await m.verifyNeutralDetailBytes(ab(bytes),webcrypto.subtle),true);
 const bad=Buffer.from(bytes);bad[99]^=1;
 assert.equal(await m.verifyNeutralDetailBytes(ab(bad),webcrypto.subtle),false);
 assert.equal(await m.verifyNeutralDetailBytes(ab(bytes.subarray(1)),webcrypto.subtle),false);
});

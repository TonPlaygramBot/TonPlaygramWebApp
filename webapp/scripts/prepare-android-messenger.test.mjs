import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, access, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareMessenger } from './prepare-android-messenger.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'tpg-messenger-'));
  t.after(() => rm(root,{force:true,recursive:true}));
  const dist = join(root,'dist'), out=join(root,'messenger-assets');
  for (const p of ['social-app','assets']) await mkdir(join(dist,p),{recursive:true});
  const list=['/social-app/index.html','/social-app/manifest.webmanifest','/assets/social-abc.js'];
  const writeList = async (assets=list) => writeFile(join(dist,'social-app/service-worker.js'), `const SOCIAL_ASSETS = ${JSON.stringify(assets)};`);
  await writeList();
  await writeFile(join(dist,'social-app/index.html'), '<html><head><script type="module" src="/assets/social-abc.js"></script></head><body><div id="root"></div></body></html>');
  await writeFile(join(dist,'social-app/manifest.webmanifest'), '{"id":"/social-app/"}');
  await writeFile(join(dist,'assets/social-abc.js'), 'console.log("social")');
  await writeFile(join(dist,'assets/game.js'), 'not part of the Social app');
  return {root,dist,out,list,writeList};
}

test('stages only the Social entry graph, with a separate local app identity', async t => {
  const {dist,out}=await fixture(t);
  assert.equal(await prepareMessenger(dist,out),3);
  const read = p => readFile(join(out,p),'utf8');
  assert.match(await read('public/index.html'), /<head><script src="\/messenger-start.js"><\/script>/);
  assert.match(await read('public/messenger-start.js'), /"\/social-app\/hub"/);
  assert.equal(await read('public/assets/social-abc.js'),'console.log("social")');
  await assert.rejects(access(join(out,'public/assets/game.js')), /ENOENT/);
  const config=JSON.parse(await read('capacitor.config.json'));
  assert.equal(config.appId,'com.tonplaygram.messenger');
  assert.equal(config.server.androidScheme,'https');
  assert.equal(config.server.url,undefined);
  const plugins=JSON.parse(await read('capacitor.plugins.json'));
  assert.ok(plugins.some(p=>p.pkg==='@capacitor/push-notifications'));
});
test('rejects traversal, symlink escape, game shell dependencies and in-place staging', async t => {
  const {root,dist,out,list,writeList}=await fixture(t);
  for (const bad of ['/assets/../private.json','https://example.test/a.js','/assets/CityMap-production.js','/index.html']) {
    await writeList([...list,bad]);
    await assert.rejects(prepareMessenger(dist,out), /Build and verify/);
  }
  await assert.rejects(prepareMessenger(dist,join(dist,'generated')), /separate output/);
  const outside=join(root,'external.txt');
  await writeFile(outside,'outside source');
  await symlink(outside,join(dist,'assets/escape.js'));
  await writeList([...list,'/assets/escape.js']);
  await assert.rejects(prepareMessenger(dist,out), /Unexpected Social asset location/);
});

test('Android metadata uses separate package, Firebase registration and ring channel, without signing or app links',async()=>{
  const read=p=>readFile(new URL('../android/messenger/'+p,import.meta.url),'utf8');
  const gradle=await read('build.gradle'), manifest=await read('src/main/AndroidManifest.xml');
  const java=await read('src/main/java/com/tonplaygram/messenger/MessengerActivity.java');
  assert.match(gradle, /com\.tonplaygram\.messenger/);
  assert.match(gradle, /requires|before building/);
  assert.match(gradle, /variant\.enable = false/);
  assert.doesNotMatch(gradle,/keystore\.properties|signingConfig/);
  assert.match(manifest,/POST_NOTIFICATIONS/);
  assert.match(manifest,/allowBackup="false"/);
  assert.doesNotMatch(manifest,/android\.intent\.action\.VIEW|USE_FULL_SCREEN_INTENT/);
  assert.match(java,/"incoming_calls", "Incoming Messenger calls", NotificationManager\.IMPORTANCE_HIGH/);
  assert.match(java,/USAGE_NOTIFICATION_RINGTONE/);
});

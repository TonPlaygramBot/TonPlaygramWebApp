import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {fitLiveAvatarFrame,fitLiveAvatarDock} from '../webapp/src/utils/liveAvatarFrame.js';
const src=readFileSync(new URL('../webapp/src/components/GameLiveAvatarOverlay.jsx',import.meta.url),'utf8');
const overlap=(a,b)=>Math.max(0,Math.min(a.left+a.width,b.left+b.width)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.top+a.height,b.top+b.height)-Math.max(a.top,b.top));
test('measured video is 50% larger when space permits, not a larger hit target',()=>{
 assert.equal(fitLiveAvatarFrame({left:80,top:180,width:40,height:40},{width:320,height:568}).width,60);
 for(const width of [320,412,568,915])for(const height of [320,568,915])for(const diameter of [28,38.6,40,52])for(const left of [0,8,60,width-diameter])for(const top of [0,80,height-diameter]){
  const base={left,top,width:diameter,height:diameter},blocks=[{left:left+diameter+3,top,width:40,height:18},{left,top:top+diameter+2,width:40,height:20}];
  const f=fitLiveAvatarFrame(base,{width,height},blocks);
  assert(f.width>=diameter&&f.width<=diameter*1.5+.001);assert.equal(f.width,f.height);
  assert(f.left>=0&&f.top>=0&&f.left+f.width<=width+.01&&f.top+f.height<=height+.01);
  assert(f.left<=left+.01&&f.top<=top+.01&&f.left+f.width>=left+diameter-.01&&f.top+f.height>=top+diameter-.01);
  assert(blocks.every(b=>overlap(f,b)<=overlap(base,b)+.251));
 }
 assert.match(src,/data-live-avatar-frame="self"/);assert.match(src,/width:\x60\$\{activationRect.width\}px\x60/);
});
test('a narrow Pool control dock avoids shot and actual avatar bounds',()=>{
 for(const [width,height] of [[320,568],[568,320],[412,915],[915,412]]){
  const avatar={left:8,top:height-100,width:60,height:60},shot={left:width/2,top:height/2,width:44,height:24},hud={left:0,top:height-80,width:width-96,height:80};
  const dock=fitLiveAvatarDock({width,height},avatar,[avatar,shot,hud]);
  assert([avatar,shot,hud].every(b=>overlap(dock,b)===0));assert(dock.left>=0&&dock.top>=0&&dock.left+dock.width<=width&&dock.top+dock.height<=height);
 }
});
test('no separate remote visual or guessed Chess/Ludo multiplayer seat',()=>{
 assert.match(src,/const singleRemote = usesOpponentAvatar && opponentRect && liveChat.remotePeers.length === 1/);
 assert.match(src,/remoteHasVideo && opponentRect/);assert.match(src,/data-live-avatar-frame="opponent"/);
 assert.match(src,/remotePeers.map\(peer => <RemoteVideo key=\{peer.socketId\} peer=\{peer\} audioOnly/);
 assert(!src.includes('compactChessFrame'));assert(!src.includes('h-36 w-28'));
 assert(src.includes('Remote video not assigned to a verified avatar; audio remains available.'));
});

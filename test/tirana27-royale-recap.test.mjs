import assert from 'node:assert/strict';
import {test} from 'node:test';
import {royaleRecap} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleRecap.mjs';
import {RoyaleReplay} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleReplay.mjs';

test('recap uses completed match counts without inventing placement on a draw',()=>{
 const end={winnerId:null,remaining:0,result:'Draw',playerEliminated:true,elapsed:71.7};
 assert.equal(royaleRecap(end).placement,null);
 assert.equal(royaleRecap({...end,remaining:9}).placement,10);
 assert.equal(royaleRecap({...end,winnerId:'local',remaining:1,playerEliminated:false}).placement,1);
 assert.equal(royaleRecap({...end,remaining:7,playerEliminated:false,result:'Time limit · draw'}).placement,null);
 assert.equal(royaleRecap(end).time,'1:11');
 assert.equal(royaleRecap(undefined),null);
});

test('can repeat the recorded elimination once, but cannot replay a missing event',()=>{
 const replay=new RoyaleReplay(),player={x:1,y:0,z:1},bot={id:'bot',x:4,y:0,z:7,health:100};
 assert.equal(replay.canReplay(),false);
 assert.equal(replay.replayOnce(),false);
 replay.capture(10,player,[bot]);
 replay.capture(10.2,{...player,x:2},[bot]);
 assert.ok(replay.start(10.4,player,bot));
 const first=replay.frame();
 assert.equal(replay.replayOnce(),false);
 replay.stop(); // same API on natural finish or skip
 assert.equal(replay.canReplay(),true);
 assert.equal(replay.replayOnce(),true);
 assert.deepEqual(replay.frame(),first);
 for(let i=0;i<40;i++)replay.step(.1);
 assert.equal(replay.frame(),undefined);
 assert.equal(replay.canReplay(),false);
 assert.equal(replay.replayOnce(),false);
 assert.equal(replay.start(15,player,bot),false);
});

test('Duo recap counts only opponents and does not claim a Solo placement on defeat',()=>{
 const result=royaleRecap({mode:'duo',winnerId:null,playerEliminated:true,result:null,remaining:9,opponentsRemaining:8,elapsed:58});
 assert.equal(result.survivors,8);assert.equal(result.placement,null);
 assert.equal(royaleRecap({mode:'duo',winnerId:'local',playerEliminated:false,result:'You win',remaining:2,opponentsRemaining:0,elapsed:80}).placement,1);
});

test('recap distinguishes the actual final cause from an unknown cause or victory',()=>{
 const round={winnerId:null,remaining:2,result:null,playerEliminated:true,elapsed:123};
 assert.equal(royaleRecap({...round,playerExit:'zone'}).cause,'Caught outside the safe zone');
 assert.equal(royaleRecap({...round,playerExit:'rival'}).cause,'Eliminated by a rival');
 assert.equal(royaleRecap(round).cause,null);
 assert.equal(royaleRecap({...round,playerEliminated:false,winnerId:'local',playerExit:'zone'}).cause,null);
});

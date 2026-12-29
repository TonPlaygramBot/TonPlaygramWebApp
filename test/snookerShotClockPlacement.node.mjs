import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
import {buildSnookerViewerHud,resolveSnookerShotClockExpiry} from '../webapp/src/pages/Games/snookerRoyalMatchQuality.js';
import {snookerLocalAiRailScope} from '../webapp/src/games/snooker/localAiRailBroadcast.mjs';

const bundle=await build({entryPoints:['src/rules/SnookerRoyalRules.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {SnookerRoyalRules}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const rules=new SnookerRoyalRules('snooker');
const cue=state=>state.balls.find(b=>b.color==='CUE');

test('a free local timeout before placing the white passes placement and four foul points to the AI',()=>{
 const initial=rules.getInitialFrame('Player','AI');
 const old=structuredClone(initial);
 const next=resolveSnookerShotClockExpiry({rules,state:initial,localSeat:'A',retainUnplacedCue:true});
 assert.deepEqual(initial,old);
 assert.equal(next.activePlayer,'B');
 assert.deepEqual(next.foul,{points:4,reason:'shot clock expired'});
 assert.equal(next.players.B.score,4);
 assert.deepEqual(cue(next),cue(initial),'timeout is not a cue-ball pot');
 assert.equal(next.meta.state.ballInHand,true);
 assert.deepEqual(buildSnookerViewerHud(next,{},'A'),{A:0,B:4,turn:1,phase:'reds',next:'red',inHand:true,over:false,power:0});
});

test('a timeout after a committed placement or outside the local free scope retains existing outcomes',()=>{
 const initial=rules.getInitialFrame('Player','AI');
 const next=resolveSnookerShotClockExpiry({rules,state:initial,localSeat:'A'});
 assert.equal(next.meta.state.ballInHand,false);
 assert.equal(next.players.B.score,4);
 const alreadyPlaced={...initial,meta:{...initial.meta,state:{...initial.meta.state,ballInHand:false}}};
 const after=resolveSnookerShotClockExpiry({rules,state:alreadyPlaced,localSeat:'A',retainUnplacedCue:true});
 assert.equal(after.meta.state.ballInHand,false,'do not create a new entitlement from no in-hand state');
 assert.equal(resolveSnookerShotClockExpiry({rules,state:initial,localSeat:'B',retainUnplacedCue:true}),null);
});

test('the existing foul and cue-pot rules still distinguish a physical pot from a time foul',()=>{
 const initial=rules.getInitialFrame('Player','AI');
 const noContact=rules.applyShot(initial,[],{placedFromHand:true,contactMade:false});
 assert.equal(noContact.meta.state.ballInHand,false);
 const potted=rules.applyShot(initial,[{type:'POTTED',ball:'CUE',ballId:'CUE',pocket:'TM'}],{placedFromHand:true,cueBallPotted:true,contactMade:false});
 assert.equal(potted.meta.state.ballInHand,true);
 assert.equal(cue(potted).potted,true);
});

test('a concluded frame is never reopened by retaining an unplaced cue',()=>{
 const state=rules.getInitialFrame('Player','AI');
 const black={...state,phase:'COLORS_ORDER',redsRemaining:0,ballOn:['BLACK'],players:{...state.players,A:{...state.players.A,score:20}},meta:{...state.meta,colorsRemaining:['BLACK'],state:{ballInHand:true}}};
 const next=resolveSnookerShotClockExpiry({rules,state:black,localSeat:'A',retainUnplacedCue:true});
 assert.equal(next.frameOver,true);
 assert.equal(next.meta.state.ballInHand,false);
});

test('the caller scope excludes all paid, online, career, tournament and training modes',()=>{
 const free={mode:'ai',playType:'regular',career:false,tournament:false,tableId:'',stakeAmount:0,hasStakeParam:false};
 assert.equal(snookerLocalAiRailScope(free),true);
 for(const override of [{mode:'online'},{playType:'training'},{career:true},{tournament:true},{tableId:'abcd'},{stakeAmount:1},{hasStakeParam:true}]){
   assert.equal(snookerLocalAiRailScope({...free,...override}),false);
 }
});

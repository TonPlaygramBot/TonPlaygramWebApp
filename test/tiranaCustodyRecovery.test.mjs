import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
const dir=new URL('../webapp/src/games/tiranastreets-november/street-career/',import.meta.url);
const raw=await readFile(new URL('ArrestSimulation.mjs',dir),'utf8');
// Inject existing-city adapters to exercise the custody state machine with an
// exact simulation clock. No GPU, live server, or real-map lookup in this test.
const source=`
const WORLD={buildings:[]}, CITY_PLACES={sites:[
 {x:100,z:200,buildingId:'a',category:'police',name:'Rajoni A'},
 {x:800,z:900,buildingId:'b',category:'police',name:'Rajoni B'}
]};
const roadsidePoint=p=>({x:p.x+3,z:p.z+1}),clearStreetPoint=()=>true;
const nearestNode=()=>0, route=()=>[], emptyInput=()=>({x:0,y:0});
const MOTOR={eye:1.65,standing:1.75};
const cancelActions=(p,b)=>{b.action=null;b.sprint=false;b.interaction='free';p.speed=0;};
const nearestAvailableUnit=()=>null,groundHeight=()=>0,exitPoint=()=>null;
const steerNPC=(_p,q)=>q, trafficLanePoints=x=>x;
const vehicleSeparation=()=>false, trafficDecision=()=>({target:0,gap:0});
`+raw.replace(/^import .*\n/gm,'');
const {ArrestSimulation,gamePrecinctFor}=await import('data:text/javascript,'+encodeURIComponent(source));
function fixture(x=100,z=200){
 const player={id:'local',x,z,health:100,wanted:0,input:{x:.7,y:1},speed:0};
 const officer={x:x+1,z,id:'npc-1',kind:'police',health:100};
 const events=[];
 const sim={player,body:{sprint:true,eye:1.65,interaction:'free'},state:{elapsed:0,npcs:[officer],units:[]},
  hooks:{life:{clear:()=>true}},cars:()=>[],event:(kind,data)=>events.push({kind,data})};
 const arrest=new ArrestSimulation(sim);
 assert(arrest.provoke(officer,'unarmed'));
 return {arrest,player,officer,sim,events};
}
test('spray preserves movement and sprint; a hit on the engaged NPC can end the game encounter',()=>{
 const {arrest,player,officer,sim}=fixture();
 arrest.accept(officer,'spray');
 assert.equal(arrest.movementLocked,false);
 assert.equal(arrest.resisting,true);
 assert.equal(sim.body.sprint,true);
 assert.deepEqual(player.input,{x:.7,y:1});
 sim.state.elapsed=3;arrest.step(1/60);
 assert.equal(player.arrest.phase,'spray');
 assert.equal(arrest.resistHit({id:'other'}),false);
 assert.equal(arrest.resistHit(officer),true);
 assert.equal(player.arrest,undefined);assert.equal(player.wanted,0);
});
test('walking out of the game encounter while sprayed does not teleport or discard player movement',()=>{
 const {arrest,player,officer,sim}=fixture();
 arrest.accept(officer,'spray');player.x+=10;sim.state.elapsed=.8;arrest.step(1/60);
 assert.equal(player.arrest,undefined);assert.equal(player.x,110);
});
test('committed custody without a van releases to the correct in-game precinct with restored controls',()=>{
 const {arrest,player,officer,sim,events}=fixture(800,900);
 arrest.accept(officer,'spray');sim.state.elapsed=4.1;arrest.step(1/60);
 assert.equal(arrest.movementLocked,true);
 assert.deepEqual(player.arrest.destination,gamePrecinctFor(player));
 sim.state.elapsed=6.2;arrest.step(1/60);
 const e=events.filter(e=>e.kind==='arrest-complete');
 assert.deepEqual(e.map(x=>x.data.station),[{x:803,z:901,name:'Rajoni B',buildingId:'b'}]);
 assert.equal(player.arrest,undefined);assert.equal(sim.body.interaction,'free');
 arrest.step(1/60);assert.equal(events.filter(e=>e.kind==='arrest-complete').length,1);
});
for(const phase of ['backup','escort','transport'])
 test('hard custody deadline recovers stalled '+phase,()=>{
  const {arrest,player,officer,sim,events}=fixture();
  arrest.accept(officer,'down');
  arrest.van={id:'van',x:120,z:201,driver:'custody',speed:0};
  arrest.phase(phase);sim.state.elapsed=24;arrest.step(1/60);
  assert.equal(player.arrest,undefined);assert.equal(arrest.van,null);
  assert.equal(events.at(-1).data.station.name,'Rajoni A');
 });

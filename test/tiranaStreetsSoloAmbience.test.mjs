import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {cityAmbience} from '../webapp/src/games/tiranastreets-november/soloCityAmbience.mjs';
import {BRIDGE} from '../webapp/src/games/tirana-tabakeve/quarterCore.mjs';
import {MARKET_DELIVERY} from '../webapp/src/games/tiranastreets-november/street-career/marketDelivery.mjs';
import {environmentAt} from '../webapp/src/games/tirana-environment/weatherCore.mjs';

const seed=231;
const market=MARKET_DELIVERY.pickup;
const quiet={x:-500,z:80};
const atHour=hour=>((hour-environmentAt(seed,0).hour+24)%24)*180;
const hear=(p,time=atHour(9),vehicles=[],id=null,flight=false,height=1.7)=>
  cityAmbience(p,environmentAt(seed,time),vehicles,id,flight,height);

test('market morning detail follows the visual clock without changing generic city hour variation',()=>{
  const activity=hour=>hear(market,atHour(hour)).cityGain-hear(quiet,atHour(hour)).cityGain;
  assert.ok(activity(9)>.018);
  assert.equal(activity(23),0);
  assert.equal(activity(2),0);
});

test('Lana adds its own bed, attenuates with distance, and does not replace old city or vehicle audio',()=>{
  const at=hear(BRIDGE);
  const near=hear({x:BRIDGE.x+55,z:BRIDGE.z});
  const far=hear({x:BRIDGE.x+115,z:BRIDGE.z});
  assert.ok(at.riverGain>near.riverGain&&near.riverGain>far.riverGain);
  assert.equal(far.riverGain,0);
  assert.ok(at.cityGain>0);
});

test('moving nearby vehicles raise city bed; parked, disabled, far and player cars do not',()=>{
  const t=atHour(9), idle=hear(quiet,t).cityGain;
  const car={id:'other',...quiet,speed:10,npcDriver:true};
  assert.ok(hear(quiet,t,[car]).cityGain>idle);
  for(const change of [{destroyed:true},{burning:true},{speed:0},{npcDriver:false},{x:quiet.x+90}]){
    assert.equal(hear(quiet,t,[{...car,...change}]).cityGain,idle);
  }
  assert.deepEqual(hear(quiet,t,[car],'other'),hear(quiet,t,[],'other'));
});

test('cabin, tall roofs and flight damp or remove both outdoor beds',()=>{
  const t=atHour(9), ground=hear(BRIDGE,t), cabin=hear(BRIDGE,t,[],'owned');
  assert.ok(cabin.riverGain<ground.riverGain&&cabin.cityGain<ground.cityGain&&cabin.cityCutoff<ground.cityCutoff);
  assert.ok(hear(BRIDGE,t,[],null,false,25).riverGain<ground.riverGain);
  for(const x of [hear(BRIDGE,t,[],null,false,50),hear(BRIDGE,t,[],null,true)]){
    assert.equal(x.riverGain,0);assert.equal(x.cityGain,0);
  }
});

test('traffic cannot drive the synthesis out of bounded levels',()=>{
  const cars=Array.from({length:400},(_,i)=>({id:String(i),...market,speed:-90,npcDriver:true}));
  const mixed=hear(market,atHour(9),cars);
  assert.ok(mixed.cityGain<.1&&mixed.riverGain<.1);
  assert.deepEqual(mixed,hear(market,atHour(9),cars.slice(0,4)));
});

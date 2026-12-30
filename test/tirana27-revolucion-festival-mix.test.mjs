import assert from 'node:assert/strict';
import test from 'node:test';
import { MarchAudio } from '../webapp/src/games/tiranastreets-november/revolucion/sound.ts';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { startArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { novaPulses, pulseInterval } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

function record(t,rate=48000) {
  const audio=new MarchAudio(), voices=[], buses=[];
  t.after(()=>audio.dispose());
  const createBuffer=(_,size)=>{
    const samples=new Float32Array(size);
    return {getChannelData:()=>samples};
  };
  const noise=createBuffer(1,rate*3);
  let seed=3217;
  noise.getChannelData().forEach((_,i,a)=>{a[i]=2*(seed=16807*seed%2147483647)/2147483647-1;});
  const node=()=>({
    connect(target){return target;},
    disconnect(){assert.ok(!this.disconnected);this.disconnected=true;}
  });
  const ctx={sampleRate:rate,state:'running',currentTime:0,createBuffer,close:async()=>{},suspend:async()=>{},
    createGain:()=>{const bus={...node(),gain:{}};buses.push(bus);return bus;},
    createBufferSource:()=>({...node(),playbackRate:{},
      start(){voices.push(this);},stop(){this.stopped=true;}})};
  Object.assign(audio,{enabled:true,master:{...node(),gain:{}},noise,ctx});
  const frame={player:{x:0,z:0},duel:{player:{facing:0},sounds:[]}};
  function impact(id,kind,x=4) {
    frame.duel.sounds.push({kind,id,material:'shield',author:-1,result:'blocked',x,z:0});
    audio.arcade(frame);
  }
  audio.arcade(frame);
  return {audio,frame,voices,buses,impact,ctx};
}

const rms=wave=>Math.sqrt(wave.reduce((sum,v)=>sum+v*v,0)/wave.length);
const signal=v=>v.buffer.getChannelData();

test('a distant material and bloom share air filtering and pan until their last sample or pause',t=>{
  const {audio,ctx,voices,impact}=record(t);
  const filters=[], pans=[];
  const joint=()=>({
    connect(next){this.next=next;return next;},
    disconnect(){assert.ok(!this.closed);this.closed=true;}
  });
  ctx.createBiquadFilter=()=>{
    const f={...joint(),frequency:{},Q:{}};
    filters.push(f);
    return f;
  };
  ctx.createStereoPanner=()=>{
    const p={...joint(),pan:{}};
    pans.push(p);
    return p;
  };
  impact(1,'flare',1);
  assert.equal(filters.length,0);
  impact(2,'nova',-12);
  impact(3,'flare',19);
  assert.equal(filters.length,2);
  assert.equal(filters[0].type,'lowpass');
  assert.equal(filters[0].next,pans[1]);
  assert.equal(filters[1].next,pans[2]);
  assert.ok(pans[1].pan.value<0 && pans[2].pan.value>0);
  assert.ok(filters[0].frequency.value>filters[1].frequency.value);
  voices[2].onended();
  assert.ok(!filters[0].closed);
  voices[3].onended();
  assert.ok(filters[0].closed && pans[1].closed);
  audio.arcade();
  assert.ok(filters.every(f=>f.closed) && pans.every(p=>p.closed));
});

test('quad launches use one cached short report, distinct from the louder smoke burst at landing',t=>{
  const {audio,frame,voices,buses,impact}=record(t,24000);
  impact(0,'nova',8);
  const pop=voices.at(-1);
  frame.duel.sounds.push({kind:'quadLaunch',result:'chime',material:'',x:8,z:0});
  audio.arcade(frame);
  audio.arcade(frame);
  assert.equal(voices.length,3);
  const launch=voices.at(-1);
  assert.equal(launch.buffer,pop.buffer);
  assert.ok(launch.playbackRate.value<pop.playbackRate.value);
  frame.duel.light={chime:{kind:'flare',x:8,z:0}};
  audio.arcade(frame);
  audio.arcade(frame);
  assert.equal(voices.length,4);
  assert.ok(signal(voices.at(-1)).length>signal(launch).length);
  assert.ok(buses[1].gain.value>0 && buses[1].gain.value<buses[2].gain.value);
  for(let i=0;i<24;i++)frame.duel.sounds.push({kind:'quadLaunch',result:'chime',material:'',x:8,z:0});
  audio.arcade(frame);
  assert.ok(voices.length<=12);
  assert.equal(frame.duel.sounds.length,0);
  audio.arcade();
  assert.ok(voices.every(v=>v.stopped && v.disconnected));
});

test('a bat strike has its own short wooden timbre and reuses that clip',t=>{
  const {impact,voices}=record(t,24000);
  impact(1,'bat');
  impact(2,'staff');
  impact(3,'bat');
  assert.equal(voices[1].buffer,voices[5].buffer);
  const bat=signal(voices[1]),staff=signal(voices[3]);
  assert.ok(rms(bat.subarray(0,960))>.02);
  assert.notDeepEqual(bat.subarray(0,960),staff.subarray(0,960));
  assert.ok(bat.every(n=>Number.isFinite(n) && Math.abs(n)<=1));
});

test('the twin ring answer and descending shimmer have distinct temporal envelopes',t=>{
  const {voices,impact}=record(t,24000);
  for(let i=0;i<3;i++) impact(i,'nova');
  const window=(v,begin,end)=>rms(signal(voices[2*v+1]).subarray(24*begin,24*end));
  assert.ok(window(1,92,115)>window(0,92,115));
  assert.ok(window(2,245,305)>window(0,245,305));
});

test('a full Nova charge alternates four cached whistles and three spatial responses',t=>{
  const {audio,voices,ctx,impact}=record(t);
  const whistles=new Set(), pops=new Set();
  for(let i=0;i<novaPulses;i++){
    ctx.currentTime+=pulseInterval;
    audio.cue('novaPulse');
    const voice=voices.at(-1);
    whistles.add(voice.buffer);
    impact(i,'nova');
    const pop=voices.at(-1);
    pops.add(pop.buffer);
    for(const v of [voice,pop]){
      const wave=signal(v);
      assert.ok(wave.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));
      assert.ok(rms(wave)>.025);
      assert.equal(Math.abs(wave.at(-1)),0);
    }
    for(const source of voices.slice(-3)) source.onended();
  }
  assert.equal(voices.length,3*novaPulses);
  assert.equal(whistles.size,4);
  assert.equal(pops.size,3);
  assert.ok([...pops].every(buf=>!whistles.has(buf)));
});

test('the release has a reserved voice under load and stops with the same pause or restart',t=>{
  const {audio,frame,voices,buses,impact}=record(t);
  frame.duel.player.action={kind:'nova'};
  for(let i=0;i<16;i++) impact(i,'nova');
  assert.equal(voices.length,11);
  audio.cue('novaPulse');
  audio.cue('novaPulse');
  assert.equal(voices.length,12);
  audio.arcade();
  assert.ok(voices.every(v=>v.disconnected&&v.stopped));
  assert.ok(buses.every(v=>v.disconnected));
  audio.arcade(frame);
  audio.cue('novaPulse');
  assert.equal(voices.at(-1).buffer,voices[11].buffer);
  audio.enable(false);
  assert.ok(voices.at(-1).stopped);
  audio.cue('novaPulse');
  assert.equal(voices.length,13);
});

test('Flaka retains a fading reflection and the chalk contact has a short dry tail',t=>{
  const {voices,buses,impact}=record(t,44100);
  impact(1,'flare',3);
  impact(2,'flare',12);
  impact(3,'chalk');
  assert.equal(voices.length,6);
  assert.equal(voices[1].buffer,voices[3].buffer);
  assert.ok(buses[0].gain.value>buses[1].gain.value);
  const boom=signal(voices[1]), chalk=signal(voices[5]);
  const tail=rms(boom.subarray(44100));
  assert.ok(tail>.001 && tail<rms(boom.subarray(0,4410))*.2);
  assert.ok(boom.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
  assert.equal(Math.abs(boom.at(-1)),0);
  assert.ok(rms(chalk.subarray(0,4410))>.053);
  assert.ok(rms(chalk.subarray(13000))<.002);
});

test('the chalk cloud stays on its contact side, holds during pause and respects reduced motion',t=>{
  const fx=createArcadeEffects(),duel=startArcade(null,{officers:[],followers:[],support:[]});
  t.after(()=>fx.dispose());
  const hit={kind:'chalk',id:9,author:-1,age:.14,result:'blocked',material:'shield',
    x:0,y:1,z:-3,dx:0,dz:-1,nx:0,nz:-1};
  duel.effects.push(hit);
  const frame={player:{x:0,z:0},duel};
  fx.update(frame,false);
  const dust=fx.group.getObjectByName('Arcade · colour puffs');
  const before=dust.instanceMatrix.array.slice();
  assert.ok(dust.count>1);
  for(let i=0;i<dust.count;i++){
    assert.ok(before[16*i+14]>=hit.z);
    assert.ok(before[16*i+10]<0);
  }
  fx.update(frame,false);
  assert.deepEqual(dust.instanceMatrix.array,before);
  fx.update(frame,true);
  assert.equal(dust.count,0);
  hit.age=.39;
  fx.update(frame,false);
  assert.equal(dust.count,0);
});

test('kart audio follows forward and reverse speed and uses one pursuit voice across repeated chases',t=>{
  const {audio,frame,voices,buses,ctx}=record(t);
  const param=()=>({changes:[],setTargetAtTime(v,at,lag){this.changes.push({v,at,lag});}});
  const gain=ctx.createGain, source=ctx.createBufferSource;
  ctx.createGain=()=>Object.assign(gain(),{gain:param()});
  ctx.createBufferSource=()=>Object.assign(source(),{playbackRate:param()});
  const ride={active:-1,speed:0,chasers:[]};
  frame.tour={ride};
  audio.arcade(frame);
  assert.equal(voices.length,0);
  ride.active=0;
  audio.arcade(frame);
  const motor=voices[0];
  assert.ok(motor.loop);
  const changes=motor.playbackRate.changes;
  for(const speed of [20,20,-6,6,0]){
    ctx.currentTime+=1;
    ride.speed=speed;
    audio.arcade(frame);
  }
  assert.equal(changes.length,4);
  assert.ok(changes.every(c=>c.lag>0 && c.v>0));
  assert.ok(changes[0].v===changes[3].v && changes[1].v>changes[2].v && changes[2].v>changes[0].v);
  assert.equal(voices.length,1);
  ride.chasers.push({});
  for(let i=0;i<200;i++) audio.arcade(frame);
  ride.chasers.length=0;
  audio.arcade(frame);
  ride.chasers.push({},{});
  audio.arcade(frame);
  assert.equal(voices.length,2);
  assert.ok(voices[1].loop);
  assert.deepEqual(buses[1].gain.changes.map(c=>c.v>0),[true,false,true]);
  for(const voice of voices){
    const wave=signal(voice);
    assert.ok(wave.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
    assert.ok(rms(wave)>.1);
    assert.ok(Math.abs(wave.at(-1)-wave[0])<.06);
  }
  ride.active=-1;
  audio.arcade(frame);
  assert.ok(voices.every(v=>v.stopped&&v.disconnected));
  assert.ok(buses.every(v=>v.disconnected));
  ride.active=3;
  audio.arcade(frame);
  assert.equal(voices.length,4);
  assert.equal(voices[2].buffer,motor.buffer);
  assert.equal(voices[3].buffer,voices[1].buffer);
  audio.enable(false);
  assert.ok(voices.every(v=>v.stopped&&v.disconnected));
  audio.arcade(frame);
  assert.equal(voices.length,4);
});

test('pebbles reuse the chalk contact sound and keep legacy colour pop separate',t=>{
  const {audio,frame,voices,impact}=record(t);
  impact(1,'chalk');
  frame.duel.sounds.push({kind:'ink',pebble:true,id:2,material:'shield',author:-1,result:'blocked',x:4,z:0});
  audio.arcade(frame);
  impact(3,'ink');
  assert.equal(voices.length,6);
  assert.equal(voices[1].buffer,voices[3].buffer);
  assert.notEqual(voices[3].buffer,voices[5].buffer);
});

test('the drone landing makes one spatial clatter, even across repeated draws, mute and district re-entry',t=>{
  const {audio,frame,voices}=record(t);
  frame.duel.drone={x:2,z:-4,landedAt:-Infinity};
  audio.arcade(frame);
  assert.equal(voices.length,0);
  frame.duel.drone.landedAt=4;
  audio.arcade(frame);
  audio.arcade(frame);
  assert.equal(voices.length,1);
  const clip=signal(voices[0]);
  assert.ok(clip.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));
  assert.ok(rms(clip)>.02);
  frame.duel={...frame.duel};
  audio.arcade(frame);
  assert.ok(voices[0].stopped);
  audio.enabled=false;
  frame.duel.drone.landedAt=6;
  audio.arcade(frame);
  audio.enabled=true;
  audio.arcade(frame);
  assert.equal(voices.length,1);
});

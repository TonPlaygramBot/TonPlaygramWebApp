import assert from 'node:assert/strict';
import test from 'node:test';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { gripPoint, kits, startArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { MarchAudio } from '../webapp/src/games/tiranastreets-november/revolucion/sound.ts';

function street() {
  const followers = Array.from({length:8},(_,id)=>({id,faction:'marcher',x:id,z:-2,yaw:0}));
  const duel = startArcade(null,{officers:[],support:[],followers});
  duel.engaged=true;
  return { player:{x:0,z:0}, duel };
}

test('group tokens occupy their wind-up grip and clear on interruption or release',t=>{
  const fx=createArcadeEffects(), s=street();
  t.after(()=>fx.dispose());
  for (const [kind,type] of [['ink','SphereGeometry'],['bloom','LatheGeometry'],['chalk','IcosahedronGeometry']]) {
    const mesh=fx.group.children.find(m=>m.geometry.type===type);
    for (const a of s.duel.actors) {
      a.duel.action={kind,author:a.id,group:true,phase:'wind',age:.14,charge:.42,...kits[kind]};
    }
    fx.update(s,false);
    assert.equal(mesh.count,8);
    for (let i=0;i<8;i++) {
      const a=s.duel.actors[i], point=gripPoint(a,a.duel);
      const [x,y,z]=mesh.instanceMatrix.array.slice(i*16+12,i*16+15);
      assert.ok(Math.hypot(x-point.x,y-point.y,z-point.z)<.00001);
    }
    s.duel.actors[0].duel.action.spent=true;
    s.duel.actors[1].duel.action=null;
    fx.update(s,false);
    assert.equal(mesh.count,6);
    s.duel.shots=Array.from({length:32},(_,i)=>({kind,x:i,y:1,z:-4,age:.12,vx:0,vy:0,vz:-1}));
    fx.update(s,true);
    assert.equal(mesh.count,38);
    assert.equal(mesh.instanceMatrix.array[37*16+12],31);
    s.duel.shots.length=0;
  }
});

test('a block leaves a single short wave at contact for every kit, even in reduced motion',t=>{
  const fx=createArcadeEffects(), s=street();
  t.after(()=>fx.dispose());
  const batch=fx.group.getObjectByName('Arcade · pigment');
  for(const kind of Object.keys(kits)) {
    const impact={kind,material:'shield',result:'blocked',age:.03,x:3,y:1,z:-7,dx:0,dz:-1,nx:0,nz:1,id:1};
    s.duel.effects=[impact];
    fx.update(s,false);
    assert.equal(batch.count,1);
    const small=batch.instanceMatrix.array[0];
    assert.deepEqual([...batch.instanceMatrix.array.slice(12,15)],[3,1,-7]);
    impact.age=.13;
    fx.update(s,false);
    assert.ok(batch.instanceMatrix.array[0]>small);
    fx.update(s,true);
    const still=batch.instanceMatrix.array[0];
    impact.age=.26;
    fx.update(s,true);
    assert.equal(batch.instanceMatrix.array[0],still);
    impact.age=.4;
    fx.update(s,true);
    assert.equal(batch.count,0);
  }
});

function recording(t) {
  const audio=new MarchAudio();
  t.after(()=>audio.dispose());
  const played=[], buses=[], pans=[];
  const buffer=(_,size)=>{
    const samples=new Float32Array(size);
    return {getChannelData:()=>samples};
  };
  const noise=buffer(1,8000);
  noise.getChannelData().forEach((_,i,a)=>{a[i]=Math.sin(i*1.83);});
  const node=()=>({
    disconnected:false,
    connect(target){return target;},
    disconnect(){assert.equal(this.disconnected,false);this.disconnected=true;}
  });
  const ctx={state:'running',currentTime:0,sampleRate:8000,createBuffer:buffer,close:async()=>{},
    createGain(){const bus={...node(),gain:{}};buses.push(bus);return bus;},
    createStereoPanner(){const pan={...node(),pan:{}};pans.push(pan);return pan;},
    createBufferSource:()=>({...node(),playbackRate:{},start(){played.push(this);},stop(){this.stopped=true;}})};
  Object.assign(audio,{ctx,enabled:true,master:node(),noise});
  return {audio,played,buses,pans,ctx};
}

const group={kind:'chalk',id:1,author:3,group:true,x:2,z:-3,result:'blocked',material:'shield'};

test('group contacts play only their spatial material and effect, even after a pause between hits',t=>{
  const s=street(), {audio,played,buses,pans,ctx}=recording(t);
  const body={...group,material:'body',result:'hit',x:-4,id:2};
  s.duel.sounds.push(group,{...group},body);
  audio.arcade(s);
  assert.equal(played.length,4);
  assert.notEqual(played[0].buffer,played[2].buffer);
  assert.equal(played[1].buffer,played[3].buffer);
  assert.ok(pans[0].pan.value>0 && pans[1].pan.value<0);
  assert.ok(buses[0].gain.value>buses[1].gain.value);
  assert.notEqual(played[1].playbackRate.value,played[3].playbackRate.value);
  for(const voice of played) {
    const wave=voice.buffer.getChannelData(0);
    assert.ok(wave.every(v=>Number.isFinite(v) && Math.abs(v)<=1));
    assert.ok(wave.some(v=>Math.abs(v)>.025));
    assert.equal(Math.abs(wave.at(-1)),0);
    voice.onended();
  }
  assert.ok([...played,...buses,...pans].every(n=>n.disconnected));
  s.duel.sounds.push(group,{...group,id:3,material:'',result:'miss'});
  audio.arcade(s);
  assert.equal(played.length,5);
  const miss=played[4].buffer;
  assert.ok(played.slice(0,4).every(source=>source.buffer!==miss));
  assert.ok(miss.getChannelData(0).some(v=>Math.abs(v)>.04));
  ctx.currentTime=1.2;
  s.duel.sounds.push({...group,id:4});
  audio.arcade(s);
  assert.equal(played.length,7);
  assert.equal(played[5].buffer,played[0].buffer);
  assert.equal(played[6].buffer,played[1].buffer);
});

test('a crowded frame reserves direct feedback and retires its voices and buses on a new run',t=>{
  const s=street(), {audio,played,buses,pans}=recording(t);
  for(let id=0;id<24;id++) s.duel.sounds.push({...group,id});
  audio.arcade(s);
  assert.equal(played.length,8);
  s.duel.sounds.push({...group,author:-1,group:false},{...group,group:false,target:-1,author:1});
  audio.arcade(s);
  assert.equal(played.length,12);
  assert.equal(s.duel.sounds.length,0);
  audio.arcade(street());
  assert.ok(played.every(v=>v.stopped));
  assert.ok([...played,...buses,...pans].every(n=>n.disconnected));
});

test('unlock and march cues have no crowd loop or vocal swells, retaining drums, whistle and impact sweep',t=>{
  const original=globalThis.AudioContext;
  const audio=new MarchAudio();
  t.after(()=>{
    audio.dispose();
    if(original) globalThis.AudioContext=original;
    else delete globalThis.AudioContext;
  });
  const sources=[], tones=[], filters=[];
  const param=()=>({
    setValueAtTime(value){this.start=value;},
    exponentialRampToValueAtTime(value){this.end=value;},
    linearRampToValueAtTime(){}
  });
  const node={connect(target){return target;},start(){},stop(){}};
  globalThis.AudioContext=class {
    sampleRate=8000;
    state='running';
    currentTime=0;
    createBuffer(_,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
    createGain(){return {...node,gain:param()};}
    createBufferSource(){const source={...node};sources.push(source);return source;}
    createOscillator(){const tone={...node,frequency:param()};tones.push(tone);return tone;}
    createBiquadFilter(){const band={...node,frequency:param(),Q:{}};filters.push(band);return band;}
    async resume(){}
    async suspend(){}
    async close(){}
  };
  t.mock.method(audio,'loadRecording',async()=>undefined);
  audio.enable(true);
  assert.equal(sources.length,0);
  audio.tick(0,.3);
  assert.equal(tones[0].frequency.start,156);
  audio.cue('lineWarning');
  assert.deepEqual(tones.slice(1).map(t=>t.frequency.start),[1540,1830]);
  for(const cue of ['clashCall','clashBreak','surrender','win','lose'])audio.cue(cue);
  assert.equal(filters.length,0);
  assert.equal(sources.length,1); // clashCall percussion
  assert.ok(!sources[0].loop);
  audio.cue('disoriented');
  assert.equal(filters.length,1);
  assert.equal(filters[0].frequency.start,3800);
  assert.equal(filters[0].frequency.end,2250);
  assert.equal(sources.length,2);
});

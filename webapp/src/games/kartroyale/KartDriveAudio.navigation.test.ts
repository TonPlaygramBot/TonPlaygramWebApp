import { afterEach, describe, expect, it, vi } from 'vitest';
import { KartAudio } from './audio';
import { driveMix, motorFamily, motorWave, rivalMix } from './kartDriveAudio';
import type { Frame } from './renderer';
import type { Racer } from './simulation.mjs';

const track = {surface: 'asphalt'} as Frame['track'];
function racer(fields: Partial<Racer> = {}) {
  return {id:'p', kartId:'apex', speed:23, x:0, z:0, yaw:0, ...fields} as Racer;
}
function frame(fields: Partial<Frame> = {}) {
  return {track, time:1, speed:23, racers:[racer()], throttle:.75, countdown:0,
    powertrain:{rpm:7300, gear:4, shift:0, shiftId:2}, boostEvent:0, impactId:0, ...fields} as Frame;
}

describe('race drivetrain', () => {
  it('assigns a distinct bounded waveform to each kart family', () => {
    const ctx = {createPeriodicWave:(real: Float32Array, imag: Float32Array) =>
      [...real, ...imag]} as unknown as BaseAudioContext;
    const waves = ['apex','ooli','trail-03','ion-02'].map(id => motorWave(ctx, motorFamily(id)));
    expect(new Set(waves.map(w => JSON.stringify(w))).size).toBe(4);
    for (const id of ['photon', 'vortex', 'aegis', 'ion-02', 'forge-06']) expect(motorFamily(id)).toBe('electric');
  });

  it('keeps electric pitch tied to speed across RPM changes and responds to regeneration', () => {
    const player = racer({kartId:'photon'});
    const a = driveMix(frame(), player);
    const b = driveMix(frame({powertrain:{rpm:4200, gear:5, shift:.11, shiftId:3}}), player);
    expect(a.pitch).toBe(b.pitch);
    expect(a.engine).toBe(b.engine);
    expect(a.flutter).toBe(0);
    expect(driveMix(frame({speed:34}), player).pitch).toBeGreaterThan(a.pitch);
    expect(driveMix(frame(), {...player, braking:true}).whine).toBeGreaterThan(a.whine);
    expect(driveMix(frame({speed:0}), player).engine).toBe(0);
  });

  it('shapes exhaust and wind from the grid, gear changes, drafting and manual boost', () => {
    const a = driveMix(frame(), racer());
    const shift = driveMix(frame({powertrain:{rpm:4200, gear:5, shift:.11, shiftId:3}}), racer());
    expect(shift.pitch).toBeLessThan(a.pitch);
    expect(shift.engine).toBeLessThan(a.engine);
    expect(driveMix(frame({throttle:0}), racer()).filter).toBeLessThan(a.filter);
    expect(driveMix(frame({countdown:3}), racer()).engine).toBeGreaterThan(0);
    expect(driveMix(frame({retired:true}), racer()).engine).toBe(0);
    expect(driveMix(frame({slipstream:1.2}), racer()).wind).toBeLessThan(a.wind);
    expect(driveMix(frame(), racer({boosting:true})).wind).toBeGreaterThan(a.wind);
  });

  it('samples puddles only on a wet road, with grounded rear tyres', () => {
    const wet = frame({wetRoad:true});
    // At this pose one rear tyre crosses the shader's first wet patch.
    const through = racer({x:10.5,z:1.5});
    expect(driveMix(wet, through).water).toBeGreaterThan(.6);
    expect(driveMix(frame(), through).water).toBe(0);
    expect(driveMix(wet, through).grit).toBeGreaterThan(driveMix(frame(), through).grit);
    const flight = driveMix({...wet,airborne:true,tireSlip:1},through);
    expect([flight.water,flight.grit,flight.rolling,flight.tire]).toEqual([0,0,0,0]);
  });

  it('follows the fitted wet tyre, speed, slip and engine load independently',()=>{
    const through=racer({x:10.5,z:1.5});
    const wet=frame({wetRoad:true,wetDepth:[0,1]});
    const left=driveMix(wet,through);
    const right=driveMix({...wet,wetDepth:[1,0]},through);
    expect(left.splashPan).toBeLessThan(0);
    expect(right.splashPan).toBeGreaterThan(0);
    expect(right.splash).toBe(left.splash);
    expect(driveMix({...wet,wetDepth:[0,0]},through).splash).toBe(0);
    expect(driveMix({...wet,wetDepth:[1,1]},through).splash).toBeGreaterThan(left.splash);
    expect(driveMix({...wet,wetDepth:[0,.5]},through).splash).toBeLessThan(left.splash);
    expect(driveMix({...wet,speed:8},{...through,speed:8}).splash).toBeLessThan(left.splash);
    expect(driveMix(wet,{...through,drifting:true,velocityYaw:.3}).splash).toBeGreaterThan(left.splash);
    expect(driveMix(wet,{...through,acceleration:17}).intake).toBeGreaterThan(left.intake);
    for(const patch of [{hop:.12},{rollTime:.1},{itemHitImmunity:1.3},{airborne:true}]){
      const airborne=driveMix(wet,{...through,...patch});
      expect([airborne.splash,airborne.grit,airborne.tire,airborne.rolling]).toEqual([0,0,0,0]);
      expect(airborne.wind).toBeGreaterThan(0);
    }
  });

  it('moves a slower rival to the right as we pass on the left, then fades behind',()=>{
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/3]){
      const player=racer({speed:36,yaw});
      const at=(d:number)=>rivalMix(player,racer({yaw,speed:20,
        x:d*Math.sin(yaw)-2*Math.cos(yaw),z:d*Math.cos(yaw)+2*Math.sin(yaw)}));
      expect(at(0).pan).toBeGreaterThan(.65);
      expect(at(7).pan).toBeGreaterThan(0);
      expect(at(-7).pan).toBeGreaterThan(0);
      expect(at(-7).volume).toBeLessThan(at(7).volume);
      expect(at(-12).volume).toBeLessThan(at(-7).volume);
      expect(at(-40).volume).toBe(0);
    }
  });

  it('pans towards the on-screen side and lowers pitch as a rival recedes', () => {
    const player = racer();
    const approach = rivalMix(player,racer({speed:32,x:-1,z:-6}));
    const departing = rivalMix(player,racer({speed:32,x:-1,z:6}));
    expect(approach.pan).toBeGreaterThan(0);
    expect(approach.pitch).toBeGreaterThan(departing.pitch);
    expect(approach.volume).toBe(departing.volume);
    expect(rivalMix(racer({yaw:Math.PI}),racer({x:-1,z:0})).pan).toBeLessThan(0);
    expect(rivalMix(player,racer({x:40})).volume).toBe(0);
  });

  it('loads the intake on the grid, cuts it on a shift and feeds it back before the clutch closes', () => {
    const staged = driveMix(frame({countdown:1}),racer());
    const idle = driveMix(frame({countdown:1,throttle:0}),racer());
    expect(staged.intake).toBeGreaterThan(idle.intake);
    expect(staged.engine).toBeGreaterThan(idle.engine);
    expect(driveMix(frame({countdown:1}),racer({kartId:'photon'})).intake).toBe(0);
    const load = (shift:number) => driveMix(frame({powertrain:{gear:3,shift,shiftId:3,rpm:5500}}),racer()).engine;
    expect(load(.14)).toBeLessThan(load(.04));
    expect(load(.04)).toBeLessThan(load(0));
    expect(driveMix(frame({retired:true}),racer()).intake).toBe(0);
  });

  it('makes a close pass audible on the correct side and respects drift and road height', () => {
    const player = racer(), rival = racer({x:2,speed:39,velocityYaw:0});
    const pass = rivalMix(player,rival);
    expect(pass.pan).toBeLessThan(-.5);
    expect(pass.rush).toBeGreaterThan(.1);
    expect(rivalMix(player,{...rival,z:6}).rush).toBeLessThan(pass.rush);
    expect(rivalMix(player,{...rival,z:-4}).rushHz).toBeGreaterThan(rivalMix(player,{...rival,z:4}).rushHz);
    expect(rivalMix(player,{...rival,groundY:5}).rush).toBe(0);
    expect(rivalMix(player,{...rival,speed:player.speed,yaw:1}).rush).toBe(0);
    expect(rivalMix(player,{...rival,velocityYaw:Math.PI/2}).pitch).toBeLessThan(pass.pitch);
    expect(rivalMix(player,{...rival,kartId:'ooli'}).cutoff).toBeLessThan(pass.cutoff);
    expect(rivalMix(player,{...rival,z:40,speed:60}).rushHz).toBeGreaterThan(0);
  });
});

function param() {
  return {value:0, setValueAtTime:vi.fn(), setTargetAtTime:vi.fn(),
    linearRampToValueAtTime:vi.fn(), exponentialRampToValueAtTime:vi.fn()};
}
function node() {
  return {connect:vi.fn(), disconnect:vi.fn(), stop:vi.fn(), start:vi.fn(), gain:param(),
    frequency:param(), detune:param(), playbackRate:param(), Q:param(), setPeriodicWave:vi.fn(),
    threshold:param(), knee:param(), ratio:param()};
}
class TestAudio {
  // No StereoPanner in this test. A mono-only browser must keep driving audio.
  currentTime=0; sampleRate=12000; state='running';
  sources:ReturnType<typeof node>[]=[];
  createOscillator=()=>{const s=node();this.sources.push(s);return s;};
  createBufferSource=this.createOscillator;
  createBuffer=()=>({getChannelData:()=>new Float32Array(this.sampleRate)});
  createGain=node; createBiquadFilter=node; createDynamicsCompressor=node;
  createPeriodicWave=vi.fn(()=>({}));
  close=vi.fn(async()=>{});
}

afterEach(()=>vi.unstubAllGlobals());

describe('Web Audio lifecycle', () => {
  it('reserves the turbo cue for acceleration and plays the streak once per corner', () => {
    const ctx=new TestAudio();
    vi.stubGlobal('AudioContext', function(){return ctx;});
    const sound = new KartAudio();
    sound.unlock();
    const loops = ctx.sources.length;
    sound.update(frame(),true);
    const award=frame({time:2,boostEvent:1,cornerCue:{count:1,bonus:6}});
    sound.update(award,true);
    sound.update({...award,time:2.1},true);
    expect(ctx.sources).toHaveLength(loops+2);
    expect(ctx.sources[loops].frequency.setValueAtTime).toHaveBeenCalledWith(523,0);
    sound.update({...award,boostEvent:2,time:2.2,turbo:1},true);
    expect(ctx.sources).toHaveLength(loops+5);
    const tier2=frame({time:3,boostEvent:3,cornerCue:{count:2,bonus:9},turbo:.2});
    sound.update(tier2,true);
    expect(ctx.sources).toHaveLength(loops+7);
    expect(ctx.sources[loops+5].frequency.setValueAtTime).toHaveBeenCalledWith(659,0);
    sound.setMuted(true);
    expect(ctx.sources[loops+6].stop).toHaveBeenLastCalledWith(.009);
    sound.update(tier2,false);
    sound.setMuted(false);
    sound.update(tier2,true);
    expect(ctx.sources).toHaveLength(loops+7);
    sound.destroy();
  });

  it('shares two spatial voices through close passes and releases both at teardown', () => {
    const pans:ReturnType<typeof param>[]=[];
    const ctx=Object.assign(new TestAudio(),{createStereoPanner:()=>{
      const pan=param();
      pans.push(pan);
      return {...node(),pan};
    }});
    vi.stubGlobal('AudioContext', function(){return ctx;});
    const sound = new KartAudio();
    sound.unlock();
    const loops=ctx.sources.length;
    const left=racer({x:2,speed:39,id:'left'}), right=racer({x:-3,speed:36,id:'right'});
    for(let i=-5;i<7;i++){
      sound.update(frame({time:2+i/10,racers:[racer(),{...left,z:i},{...right,z:-i*.5}]}),true);
    }
    expect(pans).toHaveLength(3); // two rivals, one shared road noise band
    expect(ctx.sources).toHaveLength(loops);
    expect(pans[0].setTargetAtTime.mock.calls.every(([pan])=>pan>0)).toBe(true);
    expect(pans[1].setTargetAtTime.mock.calls.every(([pan])=>pan<0)).toBe(true);
    // A whole puddle can pass between two HUD frames.
    sound.updateWetContact(racer(),[0,1]);
    sound.updateWetContact(racer(),[1,0]);
    sound.updateWetContact(racer(),[0,0]);
    expect(pans[2].setTargetAtTime.mock.calls.map(([pan])=>Math.sign(pan))).toEqual([-1,1,0]);
    expect(ctx.sources).toHaveLength(loops);
    sound.destroy();
    expect(ctx.sources.every(source=>source.stop.mock.calls.length)).toBe(true);
  });

  it('keeps a fixed driving graph, caps simultaneous effects and suppresses duplicate events across pauses', () => {
    const ctx=new TestAudio();
    vi.stubGlobal('AudioContext', function(){return ctx;});
    const sound = new KartAudio();
    sound.unlock();
    const loops=ctx.sources.length;
    sound.unlock();
    sound.update(frame(),true);
    expect(ctx.sources).toHaveLength(loops);
    const boosted=frame({time:2,boostEvent:1,turbo:1});
    sound.update(boosted,true);
    expect(ctx.sources).toHaveLength(loops+3);
    sound.update(boosted,true);
    expect(ctx.sources).toHaveLength(loops+3);
    for(let i=0;i<25;i++)sound.beep();
    expect(ctx.sources).toHaveLength(loops+12);
    sound.silence();
    sound.update(boosted,true);
    sound.setMuted(true);
    sound.beep();
    expect(ctx.sources).toHaveLength(loops+12);
    expect(ctx.createPeriodicWave).toHaveBeenCalledTimes(1);
    sound.destroy();
    expect(ctx.sources.every(source=>source.stop.mock.calls.length)).toBe(true);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });
});

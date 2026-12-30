// @vitest-environment node
import {readFileSync} from 'node:fs';
import {Group,Mesh,BufferGeometry,MeshBasicMaterial} from 'three';
import {describe,it,expect,vi} from 'vitest';
import {CareerTuriSpeech,canSpeakCareerTuri,type TuriSpeechContext} from './CareerTuriSpeech';
import {parseDialogueManifest} from '../../shared/characterFace/voiceManager';
const path=new URL('../../../../public/assets/character-voice/alignment.json',import.meta.url);
const real=parseDialogueManifest(JSON.parse(readFileSync(path,'utf8')));
const safe:TuriSpeechContext={ready:true,visible:true,solo:true,freeRoam:true,canonical:true,
 calm:true,onFoot:true,grounded:true,unarmed:true,thirdPerson:true,volume:.6};
class FakeAudio extends EventTarget {
 src='';paused=true;ended=false;readyState=1;currentTime=0;preload='';volume=1;playbackRate=1;plays=0;
 get duration(){return real.find(l=>l.audio===this.src)?.duration??0}
 play(){this.paused=false;this.plays++;return Promise.resolve()}
 pause(){this.paused=true}
 removeAttribute(name:string){if(name==='src')this.src=''}
 load(){}
 finish(){this.paused=true;this.ended=true;this.dispatchEvent(new Event('ended'))}
}
function fixture(support=true){
 const root=new Group();const mesh=new Mesh(new BufferGeometry(),new MeshBasicMaterial());
 mesh.morphTargetDictionary=support?{jawOpen:0,mouthClose:1,mouthSmileLeft:2,mouthSmileRight:3,eyeBlinkLeft:4,eyeBlinkRight:5}:{eyeBlinkLeft:0};
 mesh.morphTargetInfluences=support?[0,0,0,0,0,0]:[0];root.add(mesh);
 const audio=new FakeAudio();
 const getAudio=vi.fn(()=>audio as unknown as HTMLAudioElement);
 const load=vi.fn(async(_s:AbortSignal)=>real);
 const sut=new CareerTuriSpeech({makeAudio:getAudio,load});
 return {sut,root,mesh,audio,getAudio,load};
}
describe('Canonical neutral Career Turi speech',()=>{
 it('requires every positive gate and finite nonzero master volume',()=>{
  expect(canSpeakCareerTuri(safe)).toBe(true);
  for(const key of Object.keys(safe).filter(k=>k!=='volume')){
   expect(canSpeakCareerTuri({...safe,[key]:false})).toBe(false);
  }
  for(const volume of [0,-1,NaN,Infinity])expect(canSpeakCareerTuri({...safe,volume})).toBe(false);
 });
 it('preloads only bundled neutral lines, does not autoplay or instantiate audio',async()=>{
  const f=fixture();f.sut.update(f.root,1,safe,.1);await f.sut.prepare();
  expect(f.sut.view().available).toBe(true);
  expect(f.sut.view().lines.map(x=>x.id)).toEqual(['line-01','line-04']);
  expect(f.load).toHaveBeenCalledTimes(1);expect(f.getAudio).not.toHaveBeenCalled();
  expect(f.audio.plays).toBe(0);
  expect(await f.sut.speak('line-03' as any)).toBe(false);
  f.sut.dispose();
 });
 it('real Piper-authored cue timeline from the bundled manifest drives authored morphs; master mute clears',async()=>{
  const f=fixture();f.sut.update(f.root,1,safe,.1);await f.sut.prepare();
  const p=f.sut.speak('line-01');
  // The play call has already been reached in the original user gesture.
  expect(f.audio.plays).toBe(1);expect(await p).toBe(true);
  expect(f.audio.volume).toBe(.6);
  const line=real[0];
  const vowel=line.cues.find(c=>['aa','E','ih','oh','ou'].includes(c.viseme))!;
  f.audio.currentTime=(vowel.start+vowel.end)/2;
  f.sut.update(f.root,1,safe,.2);
  expect(f.mesh.morphTargetInfluences![0]!).toBeGreaterThan(0);
  f.sut.update(f.root,1,{...safe,volume:.35},.3);expect(f.audio.volume).toBe(.35);
  f.sut.update(f.root,1,{...safe,volume:0},.4);
  expect(f.sut.view().playing).toBe(false);expect(f.audio.paused).toBe(true);
  expect(f.mesh.morphTargetInfluences).toEqual([0,0,0,0,0,0]);
  expect(await f.sut.speak('line-01')).toBe(false);f.sut.dispose();
 });
 it('plays an explicit audio-only greeting when speech morphs are absent without faking lip motion',async()=>{
  const f=fixture(false);f.sut.update(f.root,1,safe,.1);await f.sut.prepare();
  expect(f.sut.view().supportedSpeech).toBe(false);
  expect(await f.sut.speak('line-01')).toBe(true);expect(f.audio.plays).toBe(1);f.sut.update(f.root,1,safe,.2);expect(f.mesh.morphTargetInfluences).toEqual([0]);f.sut.dispose();
 });
 it('ends without restoring emotion and cannot speak during hidden pause before next render',async()=>{
  const f=fixture();f.sut.update(f.root,1,safe,.1);await f.sut.prepare();
  expect(await f.sut.speak('line-01')).toBe(true);
  f.audio.finish();expect(f.sut.view().playing).toBe(false);
  expect(f.mesh.morphTargetInfluences).toEqual([0,0,0,0,0,0]);
  f.sut.suspend();expect(await f.sut.speak('line-01')).toBe(false);
  f.sut.dispose();
 });
 it('actor replacement clears previous facial state, canonical guard and disposal prevent speech',async()=>{
  const f=fixture();f.sut.update(f.root,1,safe,.1);await f.sut.prepare();
  expect(await f.sut.speak('line-04')).toBe(true);
  f.sut.update(f.root,2,{...safe,canonical:false},.3);
  expect(f.sut.view().available).toBe(false);expect(f.audio.paused).toBe(true);
  expect(f.mesh.morphTargetInfluences).toEqual([0,0,0,0,0,0]);
  f.sut.dispose();f.sut.update(f.root,3,safe,.4);
  expect(await f.sut.speak('line-01')).toBe(false);
 });
 it('startup fetch cancellation cannot revive a disposed controller',async()=>{
  let resolve!:(value:typeof real)=>void;let signal:AbortSignal|undefined;
  const f=fixture();
  const sut=new CareerTuriSpeech({makeAudio:f.getAudio,load:s=>{signal=s;return new Promise(r=>resolve=r);}});
  sut.update(f.root,1,safe,.1);const prepared=sut.prepare();
  sut.dispose();expect(signal?.aborted).toBe(true);
  resolve(real);await prepared;
  expect(sut.view().available).toBe(false);
  expect(sut.view().lines).toEqual([]);
  expect(f.getAudio).not.toHaveBeenCalled();
 });
});

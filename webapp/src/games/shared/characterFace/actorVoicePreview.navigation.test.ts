// @vitest-environment node
import {Mesh,BoxGeometry,MeshBasicMaterial,Group} from 'three'
import {expect,it} from 'vitest'
import {createActorVoicePreview} from './actorVoicePreview'
import type {DialogueLine} from './voiceManager'
class AudioFixture extends EventTarget{
 currentTime=.2;duration=1;paused=true;ended=false;readyState=1;src='';preload='';playbackRate=1;volume=1
 async play(){this.paused=false}
 pause(){this.paused=true}
 removeAttribute(){this.src=''}
 load(){}
}
const line:DialogueLine={id:'line-01',text:'Test',audio:'/assets/character-voice/line-01.wav',duration:1,cues:[{start:0,end:1,viseme:'aa'}]}
function fixture(){
 const mesh=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
 mesh.morphTargetDictionary={viseme_aa:0,mouthSmileLeft:1,mouthSmileRight:2,unrelated:3}
 mesh.morphTargetInfluences=[0,0,0,.5]
 const audio=new AudioFixture()
 const preview=createActorVoicePreview(mesh,audio as unknown as HTMLAudioElement)
 return {mesh,audio,preview}
}
it('plays and applies only authored named targets, returns to neutral on ending, preserves original unrelated weights',async()=>{
 const {mesh,audio,preview}=fixture()
 expect(preview.api.capabilities.visemeCount).toBe(1)
 await preview.api.play(line,'neutral',.5,1,.6);preview.update(1)
 expect(audio.paused).toBe(false);expect(audio.volume).toBe(.6);expect(mesh.morphTargetInfluences![0]).toBe(1)
 audio.ended=true;audio.dispatchEvent(new Event('ended'));preview.update(1.1)
 expect(mesh.morphTargetInfluences).toEqual([0,0,0,.5])
 preview.api.express('happiness',1);preview.update(2)
 expect(mesh.morphTargetInfluences!.slice(1,3)).toEqual([.55,.55])
 preview.dispose();expect(mesh.morphTargetInfluences).toEqual([0,0,0,.5]);expect(audio.paused).toBe(true)
 await expect(preview.api.play(line,'neutral',1,1,1)).rejects.toThrow('closed')
})
it('exposes audio only on a model with no authored speech targets; never invents mouth motion',async()=>{
 const audio=new AudioFixture(),model=new Group(),preview=createActorVoicePreview(model,audio as unknown as HTMLAudioElement)
 expect(preview.api.capabilities.hasSpeech).toBe(false)
 await preview.api.play(line,'neutral',1,1,.5);preview.update(1)
 expect(audio.paused).toBe(false);expect(model.children).toHaveLength(0)
 preview.api.stop();expect(audio.paused).toBe(true);preview.dispose()
})

it('manual inspection affects only a named authored shape and restores before speaking or disposal',async()=>{
 const {mesh,preview}=fixture();preview.api.inspect('mouthSmileLeft',.75);preview.update(1);
 expect(mesh.morphTargetInfluences).toEqual([0,.75,0,.5]);
 preview.api.inspect('unrelated',1);expect(mesh.morphTargetInfluences![3]).toBe(.5);
 await preview.api.play(line,'neutral',0,1,1);preview.update(2);expect(mesh.morphTargetInfluences).toEqual([1,0,0,.5]);
 preview.dispose();expect(mesh.morphTargetInfluences).toEqual([0,0,0,.5]);
})

import type {Object3D} from 'three';
import {createFacialRig,type Emotion} from '../../shared/characterFace/facialRig';
import {createVoiceManager,loadLocalDialogue,type DialogueLine,type VoiceRig} from '../../shared/characterFace/voiceManager';

// These are manual, neutral free-roam greetings only. Never infer emotion
// from police/protest/combat events, and never activate microphone or camera.
export const TURI_FREE_ROAM_LINES = [
  {id:'line-01',emotion:'happiness',strength:.45},
  {id:'line-04',emotion:'neutral',strength:0}
] as const satisfies ReadonlyArray<{id:string;emotion:Emotion;strength:number}>;
export type TuriFreeRoamLineId=typeof TURI_FREE_ROAM_LINES[number]['id'];

export type TuriSpeechContext={
  ready:boolean;visible:boolean;solo:boolean;freeRoam:boolean;canonical:boolean;
  calm:boolean;onFoot:boolean;grounded:boolean;unarmed:boolean;thirdPerson:boolean;
  volume:number;
};
export function canSpeakCareerTuri(c:TuriSpeechContext):boolean {
  return c.ready===true&&c.visible===true&&c.solo===true&&c.freeRoam===true&&
    c.canonical===true&&c.calm===true&&c.onFoot===true&&c.grounded===true&&
    c.unarmed===true&&c.thirdPerson===true&&Number.isFinite(c.volume)&&c.volume>0;
}

type Face=ReturnType<typeof createFacialRig>;
type Dependencies={
  makeAudio:()=>HTMLAudioElement;
  makeFace:(root:Object3D)=>Face;
  load:(signal:AbortSignal)=>Promise<DialogueLine[]>;
  makeVoice:(audio:HTMLAudioElement,face:VoiceRig)=>ReturnType<typeof createVoiceManager>;
};
const defaults:Dependencies={
  makeAudio:()=>new Audio(),
  makeFace:createFacialRig,
  load:loadLocalDialogue,
  makeVoice:createVoiceManager
};
export type CareerTuriSpeechView={
  available:boolean;playing:boolean;loading:boolean;error:string;
  lines:{id:TuriFreeRoamLineId;text:string}[];supportedSpeech:boolean;
};

/**
 * Renderer-owned dialogue controller. update after local skeletal pose so
 * authored facial morphs win without changing the animation system.
 * canonical must describe the actual authored Turi actor, not a selected
 * custom avatar. A model revision token invalidates a replaced mesh.
 * All play starts synchronously inside speak() from a real user gesture.
 */
export class CareerTuriSpeech {
  private readonly deps:Dependencies;
  private context?:TuriSpeechContext;
  private root?:Object3D;
  private revision:unknown;
  private face?:Face;
  private audio?:HTMLAudioElement;
  private voice?:ReturnType<typeof createVoiceManager>;
  private readonly controller=new AbortController();
  private lines?:Map<string,DialogueLine>;
  private loaded?:Promise<void>;
  private loading=false;
  private active=false;
  private error='';
  private sequence=0;
  private disposed=false;

  constructor(deps:Partial<Dependencies>={}) {this.deps={...defaults,...deps};}
  // Called on safe runtime start/entry; the tiny bundled manifest may be
  // fetched before a tap but no audio is instantiated or played here.
  prepare():Promise<void>{
    if(this.disposed)return Promise.resolve();
    if(this.loaded)return this.loaded;
    this.loading=true;
    this.loaded=this.deps.load(this.controller.signal).then(lines=>{
      if(this.disposed)return;
      this.lines=new Map(lines.filter(l=>TURI_FREE_ROAM_LINES.some(choice=>choice.id===l.id)).map(l=>[l.id,l]));
      if(this.lines.size!==TURI_FREE_ROAM_LINES.length)throw Error('Turi dialogue unavailable.');
    }).catch(e=>{if(!this.disposed){this.error=e instanceof Error?e.message:'Bundled dialogue unavailable.';this.lines=undefined;}})
      .finally(()=>{this.loading=false;});
    return this.loaded;
  }
  private ended=()=>{
    this.active=false;
    this.face?.emotion('neutral',0);
    this.face?.stop();
  };
  private detach(){
    this.stop();
    if(this.audio){
      this.audio.removeEventListener('ended',this.ended);
      this.audio.removeEventListener('error',this.ended);
    }
    this.voice?.dispose();
    this.face?.dispose();
    this.voice=undefined;this.face=undefined;this.audio=undefined;
    this.root=undefined;this.revision=undefined;
  }
  // Every rendered frame, plus explicit lifecycle stop paths in the host.
  update(root:Object3D|null,revision:unknown,context:TuriSpeechContext,seconds:number) {
    if(this.disposed)return;
    this.context=context;
    if(!context.canonical||!root||root!==this.root||revision!==this.revision){
      if(this.root)this.detach();
      // Do not bind noncanonical, absent, hidden or not-yet-imported actors.
      if(!context.canonical||!root)return;
      this.root=root;this.revision=revision;
      this.face=this.deps.makeFace(root);
    }
    if(!canSpeakCareerTuri(context)||!this.face){
      if(this.active)this.stop();
      return;
    }
    void this.prepare();
    if(this.audio)this.audio.volume=Math.min(1,Math.max(0,context.volume));
    // Audio remains available on the canonical model while the facial rig is
    // partial. Missing shapes are never faked.
    // No idle facial layer in this first Career feature; speech alone owns
    // the rig while active, and the shared rig provides the 60Hz/LOD bound.
    if(this.active)this.face.update(seconds,0,true);
  }
  get playing(){return this.active;}
  view():CareerTuriSpeechView{
    const supportedSpeech=!!this.face?.capabilities.hasSpeech;
    return {
      available:!this.disposed&&!!this.context&&canSpeakCareerTuri(this.context)&&!!this.face&&!!this.lines,
      supportedSpeech,playing:this.active,loading:this.loading,error:this.error,
      lines:TURI_FREE_ROAM_LINES.flatMap(choice=>{
        const l=this.lines?.get(choice.id);
        return l?[{id:choice.id,text:l.text}]:[];
      })
    };
  }
  async speak(id:TuriFreeRoamLineId):Promise<boolean>{
    // Explicit call from click/touch only. No queued auto-play after preload.
    if(!this.view().available||!this.face||!this.context)return false;
    const choice=TURI_FREE_ROAM_LINES.find(item=>item.id===id),line=this.lines?.get(id);
    if(!choice||!line)return false;
    if(!this.voice){
      this.audio=this.deps.makeAudio();
      this.voice=this.deps.makeVoice(this.audio,this.face);
      this.audio.addEventListener('ended',this.ended);
      this.audio.addEventListener('error',this.ended);
    }
    const token=++this.sequence;
    this.error='';
    this.active=true;
    this.face.emotion(choice.emotion,choice.strength);
    try {
      await this.voice.speak(line,1,this.context.volume);
      return this.sequence===token&&this.active;
    }catch(e){
      if(this.sequence===token){
        this.error=e instanceof Error?e.message:'Playback failed.';
        this.stop();
      }
      return false;
    }
  }
  stop(){
    ++this.sequence;
    this.active=false;
    this.voice?.stop();
    this.face?.emotion('neutral',0);
    this.face?.stop();
  }
  // Host pause, mission transition, visibility loss and context loss must
  // invalidate the last rendered context immediately, not on the next frame.
  suspend(){this.context=undefined;this.stop();}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    this.controller.abort();
    this.detach();
    this.lines=undefined;this.context=undefined;
  }
}

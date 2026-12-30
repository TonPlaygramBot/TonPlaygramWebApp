import type {Object3D,Mesh} from 'three'
import {visemes,type Viseme,type VisemeCue,sampleVisemes,validateCues} from './visemes'

export const emotions=['neutral','happiness','anger','fear','sadness','surprise','disgust','pain','stress','suspicion','confusion','exhaustion','sarcasm','shouting','whispering','laughing'] as const
export type Emotion=typeof emotions[number]
type Pose=Readonly<Record<string,number>>
const emotionPose:Record<Emotion,Pose>={
 neutral:{},happiness:{mouthSmileLeft:.55,mouthSmileRight:.55,cheekSquintLeft:.25,cheekSquintRight:.25},
 anger:{browDownLeft:.65,browDownRight:.65,eyeSquintLeft:.2,eyeSquintRight:.2,mouthPressLeft:.35,mouthPressRight:.35},
 fear:{browInnerUp:.55,eyeWideLeft:.5,eyeWideRight:.5,mouthStretchLeft:.25,mouthStretchRight:.25},
 sadness:{browInnerUp:.45,mouthFrownLeft:.45,mouthFrownRight:.45},
 surprise:{browInnerUp:.5,browOuterUpLeft:.45,browOuterUpRight:.45,eyeWideLeft:.6,eyeWideRight:.6,jawOpen:.22},
 disgust:{noseSneerLeft:.5,noseSneerRight:.55,mouthUpperUpLeft:.18,mouthUpperUpRight:.18},
 pain:{browDownLeft:.5,browDownRight:.5,eyeSquintLeft:.5,eyeSquintRight:.5,mouthPressLeft:.2,mouthPressRight:.2},
 stress:{browInnerUp:.35,browDownLeft:.25,browDownRight:.25,eyeSquintLeft:.15,eyeSquintRight:.15},
 suspicion:{browDownLeft:.45,browOuterUpRight:.4,eyeSquintLeft:.35},
 confusion:{browInnerUp:.4,browOuterUpLeft:.35,browDownRight:.3},
 exhaustion:{eyeBlinkLeft:.2,eyeBlinkRight:.2,browInnerUp:.1},
 sarcasm:{browOuterUpRight:.4,mouthSmileLeft:.3},
 shouting:{browDownLeft:.38,browDownRight:.38,eyeWideLeft:.2,eyeWideRight:.2},
 whispering:{eyeSquintLeft:.15,eyeSquintRight:.15},
 laughing:{cheekSquintLeft:.45,cheekSquintRight:.45,mouthSmileLeft:.7,mouthSmileRight:.7}
}
// Use authored Oculus targets on equipped models; otherwise translate to
// supported authored ARKit targets only. No guessed bone rotations.
const arkit:Record<Viseme,Pose>={
 sil:{},PP:{mouthClose:.9,mouthPressLeft:.45,mouthPressRight:.45},
 FF:{mouthRollLower:.62,mouthUpperUpLeft:.22,mouthUpperUpRight:.22},
 TH:{jawOpen:.19,tongueOut:.2},DD:{jawOpen:.16,mouthClose:.15},
 kk:{jawOpen:.24},CH:{jawOpen:.19,mouthFunnel:.25},
 SS:{jawOpen:.09,mouthStretchLeft:.3,mouthStretchRight:.3},
 nn:{jawOpen:.13},RR:{jawOpen:.18,mouthFunnel:.12},
 aa:{jawOpen:.62},E:{jawOpen:.30,mouthStretchLeft:.22,mouthStretchRight:.22},
 ih:{jawOpen:.17,mouthStretchLeft:.46,mouthStretchRight:.46},
 oh:{jawOpen:.36,mouthFunnel:.65},ou:{jawOpen:.13,mouthPucker:.75}
}
const unit=(n:number)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0
type Bound={weights:number[];index:number;name:string;original:number}
type Clock={currentTime:number;paused:boolean;ended:boolean;duration:number}
export function createFacialRig(root:Object3D){
 const targets:Bound[]=[]
 const names=new Set<string>()
 root.traverse(obj=>{
   const mesh=obj as Mesh
   if(!mesh.isMesh||!mesh.morphTargetDictionary||!mesh.morphTargetInfluences)return
   for(const [name,index] of Object.entries(mesh.morphTargetDictionary)){
     if(!Number.isInteger(index)||index<0||index>=mesh.morphTargetInfluences.length||
        !(/^(?:mouth|jaw|brow|eye|cheek|nose|tongue|viseme_)/.test(name)))continue
     targets.push({weights:mesh.morphTargetInfluences,index,name,original:unit(mesh.morphTargetInfluences[index])})
     names.add(name)
   }
 })
 const values=Object.create(null) as Record<string,number>
 const blend=new Float32Array(visemes.length)
 let pose:Pose=emotionPose.neutral,intensity=0,source:{clock:Clock;cues:ReadonlyArray<VisemeCue>}|null=null
 let last=0,elapsed=0,blinkAt=2.4,blinkPhase=-1, seed=971,disposed=false
 const owned=new Set<string>()
 const apply=(name:string,value:number)=>{if(names.has(name)){values[name]=Math.min(1,(values[name]??0)+unit(value));owned.add(name)}}
 function clear(){for(const t of targets)if(owned.has(t.name))t.weights[t.index]=t.original;for(const key of owned)values[key]=0;owned.clear()}
 function resetSpeech(){source=null;blend.fill(0)}
 const visemeCount=visemes.filter(v=>v!=='sil'&&names.has('viseme_'+v)).length
 const hasSpeech=visemeCount>0||names.has('jawOpen')||names.has('mouthOpen')
 return {
  capabilities:{morphs:[...names].sort(),visemeCount,hasSpeech},
  emotion(e:Emotion,strength:number){pose=emotionPose[e]??emotionPose.neutral;intensity=unit(strength)},
  speak(clock:Clock,cues:ReadonlyArray<VisemeCue>){validateCues(cues,clock.duration);source={clock,cues:cues.map(c=>({...c}))};last=0},
  stop(){resetSpeech();clear();last=0},
  update(seconds:number,distance=0,visible=true){
   if(disposed||!Number.isFinite(seconds))return
   if(!visible||distance>18){clear();last=0;return}
   const period=distance>6?1/15:1/60
   if(last&&seconds>=last&&seconds-last<period)return
   const dt=last?Math.min(.10,Math.max(0,seconds-last)):period
   last=seconds;elapsed+=dt
   for(const key of owned)values[key]=0
   const active=!!source&&!source.clock.paused&&!source.clock.ended
   if(active) sampleVisemes(source!.cues,source!.clock.currentTime,blend)
   else blend.fill(0)
   let strength=0
   for(let i=1;i<visemes.length;i++)strength+=blend[i]
   for(const [name,v] of Object.entries(pose)){
     const lower=/^(mouth|jaw|tongue)/.test(name)
     apply(name,v*intensity*(lower?1-unit(strength):1))
   }
   for(let i=1;i<visemes.length;i++){
     if(!blend[i])continue
     const v=visemes[i],name='viseme_'+v
     if(names.has(name))apply(name,blend[i])
     else for(const [key,value] of Object.entries(arkit[v])){
       const target=key==='jawOpen'&&!names.has('jawOpen')?'mouthOpen':key
       apply(target,blend[i]*value)
     }
   }
   if(elapsed>=blinkAt&&blinkPhase<0){blinkPhase=0;seed=(Math.imul(seed,1664525)+1013904223)>>>0;blinkAt=elapsed+2.2+seed/4294967296*3.4}
   if(blinkPhase>=0){
    blinkPhase+=dt
    const blink=Math.max(0,1-Math.abs(blinkPhase-.075)/.075)
    apply('eyeBlinkLeft',blink);apply('eyeBlinkRight',blink)
    if(blinkPhase>=.15)blinkPhase=-1
   }
   for(const t of targets)if(owned.has(t.name))t.weights[t.index]=unit((values[t.name]??0)+t.original)
  },
  dispose(){if(disposed)return;disposed=true;resetSpeech();clear()}
 }
}

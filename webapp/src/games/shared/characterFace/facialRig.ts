import type {Object3D,Mesh,SkinnedMesh} from 'three'
import {updateTuriOralVisibility} from './turiOralAnatomy'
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
/** The same resolver drives both actual animation and capability reporting.
 * A directly authored target is distinct from a partial ARKit approximation;
 * neither implies measured lip-sync accuracy, tooth contact or tongue anatomy. */
export type ArticulationProfile='turi-oral-v1'
const turiOral:Partial<Record<Viseme,Pose>>={
 PP:{mouthPressLeft:.45,mouthPressRight:.45},
 TH:{jawOpen:.40},DD:{jawOpen:.22},kk:{jawOpen:.30},
 CH:{jawOpen:.35,mouthPucker:.18},
 SS:{jawOpen:.16,mouthSmileLeft:.17,mouthSmileRight:.17},
 nn:{jawOpen:.20},RR:{jawOpen:.25},
 aa:{jawOpen:.90},
 E:{jawOpen:.50,mouthSmileLeft:.25,mouthSmileRight:.25},
 ih:{jawOpen:.25,mouthSmileLeft:.40,mouthSmileRight:.40},
 oh:{jawOpen:.65,mouthPucker:.55},
 ou:{jawOpen:.25,mouthPucker:.75}
}
export function authoredVisemePose(v:Viseme,names:ReadonlySet<string>,profile?:ArticulationProfile):Pose{
 if(v==='sil')return {}
 const name='viseme_'+v
 if(names.has(name))return {[name]:1}
 const result:Record<string,number>={}
 for(const [key,value] of Object.entries(profile==='turi-oral-v1'?(turiOral[v]??arkit[v]):arkit[v])){
  const target=key==='jawOpen'&&!names.has('jawOpen')?'mouthOpen':key
  if(names.has(target))result[target]=value
 }
 return result
}
export type SpeechCoverage={direct:number;approximate:number;unsupported:number;silence:number;spoken:number}
export function speechCoverage(cues:ReadonlyArray<VisemeCue>,morphs:ReadonlyArray<string>,profile?:ArticulationProfile):SpeechCoverage{
 const names=new Set(morphs),r:SpeechCoverage={direct:0,approximate:0,unsupported:0,silence:0,spoken:0}
 for(const cue of cues){
  const duration=cue.end-cue.start
  if(!Number.isFinite(duration)||duration<=0)continue
  if(cue.viseme==='sil'){r.silence+=duration;continue}
  r.spoken+=duration
  if(names.has('viseme_'+cue.viseme))r.direct+=duration
  else if(Object.keys(authoredVisemePose(cue.viseme,names,profile)).length)r.approximate+=duration
  else r.unsupported+=duration
 }
 return r
}
const unit=(n:number)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0
type Bound={weights:number[];index:number;name:string;original:number}
type Clock={currentTime:number;paused:boolean;ended:boolean;duration:number}
export function createFacialRig(root:Object3D){
 const targets:Bound[]=[]
 const names=new Set<string>(),turiHeads:SkinnedMesh[]=[]
 const syncOralVisibility=()=>{for(const head of turiHeads)updateTuriOralVisibility(head)}
 let articulationProfile:ArticulationProfile|undefined
 root.traverse(obj=>{
   const mesh=obj as Mesh
   if(!mesh.isMesh||!mesh.morphTargetDictionary||!mesh.morphTargetInfluences)return
   if(mesh.geometry.userData.turiOralSlit==='c99d2b79-oral-v1'&&(mesh as SkinnedMesh).isSkinnedMesh){articulationProfile='turi-oral-v1';turiHeads.push(mesh as SkinnedMesh)}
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
 function clear(){for(const t of targets)if(owned.has(t.name))t.weights[t.index]=t.original;for(const key of owned)values[key]=0;owned.clear();syncOralVisibility()}
 function resetSpeech(){source=null;blend.fill(0)}
 const speechPoses=visemes.map(v=>authoredVisemePose(v,names,articulationProfile))
 const lipFamilies=speechPoses.map(p=>p.mouthPucker?'pucker':p.mouthPressLeft||p.mouthPressRight?'press':p.mouthSmileLeft||p.mouthSmileRight?'spread':'none')
 const visemeCount=visemes.filter(v=>v!=='sil'&&names.has('viseme_'+v)).length
 const hasSpeech=visemeCount>0||names.has('jawOpen')||names.has('mouthOpen')
 return {
  syncOralVisibility,
  capabilities:{morphs:[...names].sort(),visemeCount,hasSpeech,articulationProfile},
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
     apply(name,v*intensity*(lower?(articulationProfile&&active?0:1-unit(strength)):1))
   }
   // Turi's localized lip surgery verified individual jaw+lip families.
   // Between opposing lip shapes (e.g. round O to spread I), relax through
   // neutral instead of summing unverified competing offsets. Jaw still
   // blends continuously against the actual audio clock.
   let opposing=false
   if(articulationProfile){
     let family='none'
     for(let i=1;i<visemes.length;i++)if(blend[i]>0&&lipFamilies[i]!=='none'){
       if(family!=='none'&&lipFamilies[i]!==family)opposing=true
       family=lipFamilies[i]
     }
   }
   for(let i=1;i<visemes.length;i++){
     if(!blend[i])continue
     for(const [name,value] of Object.entries(speechPoses[i])){
       const scale=opposing&&name.startsWith('mouth')?Math.max(0,2*blend[i]-1):blend[i]
       apply(name,scale*value)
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
   syncOralVisibility()
  },
  dispose(){if(disposed)return;disposed=true;resetSpeech();clear()}
 }
}

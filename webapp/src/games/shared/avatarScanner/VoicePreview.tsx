import {useEffect,useMemo,useState} from 'react'
import {emotions,speechCoverage,type Emotion,type ArticulationProfile} from '../characterFace/facialRig'
import {loadLocalDialogue,type DialogueLine} from '../characterFace/voiceManager'
import {APPROVED_ADDITIONAL_CIVIC_VOICES,loadCivicVoiceBank,type CivicVoiceProfile} from '../characterFace/civicVoiceBank'

export type VoicePreviewApi={
 capabilities:{morphs:string[];visemeCount:number;hasSpeech:boolean;articulationProfile?:ArticulationProfile}
 play:(line:DialogueLine,emotion:Emotion,intensity:number,rate:number,volume:number)=>Promise<void>
 stop:()=>void
}
export default function VoicePreview({api,controlsFirst=false}:{api:VoicePreviewApi|null;controlsFirst?:boolean}){
 const [banks,setBanks]=useState<Partial<Record<CivicVoiceProfile,DialogueLine[]>>>({})
 const [profile,setProfile]=useState<CivicVoiceProfile>('edon-generic-male'),[id,setId]=useState('line-01')
 const lines=useMemo(()=>banks[profile]??[],[banks,profile])
 const [emotion,setEmotion]=useState<Emotion>('neutral'),[strength,setStrength]=useState(.65)
 const [rate,setRate]=useState(1),[volume,setVolume]=useState(.9)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 const coverage=useMemo(()=>{
  const line=lines.find(l=>l.id===id)
  return line&&api?speechCoverage(line.cues,api.capabilities.morphs,api.capabilities.articulationProfile):null
 },[lines,id,api])
 const pct=(seconds:number)=>coverage?.spoken?Math.round(100*seconds/coverage.spoken):0
 useEffect(()=>{
  if(!api)return
  const abort=new AbortController()
  loadLocalDialogue(abort.signal).then(base=>{if(!abort.signal.aborted)setBanks(prev=>({...prev,'edon-generic-male':base}))}).catch(e=>{if(!abort.signal.aborted)setMessage(e.message)})
  if(APPROVED_ADDITIONAL_CIVIC_VOICES.length)void loadCivicVoiceBank(abort.signal).then(clips=>{
   if(abort.signal.aborted)return
   const extra:Partial<Record<CivicVoiceProfile,DialogueLine[]>>={}
   for(const clip of clips){if(clip.voiceProfile==='edon-generic-male')continue;(extra[clip.voiceProfile]??=[]).push(clip)}
   setBanks(prev=>({...prev,...extra}))
  }).catch(()=>{/* keep existing voice and caption preview */})
  return ()=>abort.abort()
 },[api])
 const play=async()=>{
  const line=lines.find(l=>l.id===id)
  if(!api||!line)return
  setBusy(true);setMessage('')
  try{await api.play(line,emotion,strength,rate,volume);setMessage('Local Albanian audio · model phoneme timing')}
  catch(e){setMessage(e instanceof Error?e.message:'Playback failed.')}
  finally{setBusy(false)}
 }
 const playbackControls=<>
  <div className="tpg-map-tools"><button type="button" disabled={!api||!lines.length||busy} onClick={play}>Play dialogue</button>
  <button type="button" onClick={()=>{api?.stop();setMessage('Stopped.')}} disabled={!api}>Stop</button></div>
  {message&&<small role="status">{message}</small>}
 </>
 return <section className="tpg-expression-preview tpg-voice-preview" aria-label="Albanian voice preview">
  <strong>Voice &amp; facial animation · local test</strong>
  <p>Shqip · prerecorded neural voices, no paid API. Additional profiles appear only when approved and available.</p>
  <label>Voice <select aria-label="Voice" value={profile} disabled={busy} onChange={e=>{
   const next=e.target.value as CivicVoiceProfile
   api?.stop();setProfile(next);setId(banks[next]?.[0]?.id??'');setMessage('')
  }}>{Object.entries(banks).filter(([,bank])=>bank?.length).map(([key])=><option key={key} value={key}>{key==='edon-generic-male'?'Edon · male':key==='arta-generic'?'Arta · female':key==='arben-generic'?'Arben · male':'Dren · male'}</option>)}</select></label>
  <p>{api?.capabilities.hasSpeech?
    (api.capabilities.visemeCount?api.capabilities.visemeCount+' authored speech targets; supported controls only.':'Jaw and supported lip shapes approximate timed phonemes; no directly authored phoneme targets.'):
    'This head has no verified open-mouth speech target. Audio still plays; unsupported motion stays neutral.'}</p>
  {coverage&&coverage.spoken>0&&<small aria-label="Selected line facial articulation coverage">Selected dialogue: {pct(coverage.direct)}% directly authored · {pct(coverage.approximate)}% partial fallback · {pct(coverage.unsupported)}% unsupported. Timing coverage, not anatomical accuracy.</small>}
  {controlsFirst&&playbackControls}
  <label>Dialogue <select aria-label="Dialogue" value={id} onChange={e=>setId(e.target.value)}>{lines.map(line=><option value={line.id} key={line.id}>{line.text}</option>)}</select></label>
  <label>Emotion <select aria-label="Emotion" value={emotion} onChange={e=>setEmotion(e.target.value as Emotion)}>{emotions.map(e=><option key={e}>{e}</option>)}</select></label>
  <label>Intensity <input aria-label="Voice emotion intensity" type="range" min="0" max="1" step=".05" value={strength} onChange={e=>setStrength(Number(e.target.value))}/></label>
  <label>Speed <input aria-label="Voice speed" type="range" min=".8" max="1.25" step=".05" value={rate} onChange={e=>setRate(Number(e.target.value))}/></label>
  <label>Volume <input aria-label="Voice volume" type="range" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label>
  {!controlsFirst&&playbackControls}
  <small>Facial shapes are applied only when the loaded head actually supports them. No microphone or camera access.</small>
 </section>
}

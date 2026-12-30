import {useEffect,useState} from 'react'
import {emotions,type Emotion} from '../characterFace/facialRig'
import {loadLocalDialogue,type DialogueLine} from '../characterFace/voiceManager'

export type VoicePreviewApi={
 capabilities:{morphs:string[];visemeCount:number;hasSpeech:boolean}
 play:(line:DialogueLine,emotion:Emotion,intensity:number,rate:number,volume:number)=>Promise<void>
 stop:()=>void
}
export default function VoicePreview({api,controlsFirst=false}:{api:VoicePreviewApi|null;controlsFirst?:boolean}){
 const [lines,setLines]=useState<DialogueLine[]>([]),[id,setId]=useState('line-01')
 const [emotion,setEmotion]=useState<Emotion>('neutral'),[strength,setStrength]=useState(.65)
 const [rate,setRate]=useState(1),[volume,setVolume]=useState(.9)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
  if(!api)return
  const abort=new AbortController()
  loadLocalDialogue(abort.signal).then(setLines).catch(e=>{if(!abort.signal.aborted)setMessage(e.message)})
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
  <p>Edon · Shqip (one neural voice). Six prerecorded phrases; no paid API.</p>
  <p>{api?.capabilities.hasSpeech?
    api.capabilities.visemeCount+' authored speech targets; supported controls only.':
    'This head has no verified open-mouth speech target. Audio still plays; unsupported motion stays neutral.'}</p>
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

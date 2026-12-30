import {useCallback,useState} from 'react'
import {CAREER_TURI} from '../../../config/playerCharacter.js'
import {PlayerPreview,type PreviewState} from '../../tiranastreets-november/PlayerPreview'
import {emotions,type Emotion} from '../characterFace/facialRig'
import type {ActorVoicePreviewApi} from '../characterFace/actorVoicePreview'
import VoicePreview from './VoicePreview'

/** Actual canonical Turi, never a substituted scanned character. This lab
 * owns one preview only while open; supported controls do not pretend to
 * animate unsupported facial parts. */
export default function TuriVoiceLab(){
 const [voice,setVoice]=useState<ActorVoicePreviewApi|null>(null)
 const [status,setStatus]=useState<PreviewState|null>(null)
 const [shape,setShape]=useState(''),[shapeStrength,setShapeStrength]=useState(1)
 const [retry,setRetry]=useState(0),[emotion,setEmotion]=useState<Emotion>('happiness'),[strength,setStrength]=useState(.75)
 const state=useCallback((value:PreviewState)=>setStatus(value),[])
 return <section className="tpg-studio-result" aria-label="Original Turi facial and voice lab">
  <strong>Turi · original character</strong>
  <p>Original rig, local Albanian synthetic speech. Drag to rotate or pinch out for the full body.</p>
  <div className="tpg-studio-preview"><PlayerPreview key={retry} url={CAREER_TURI.url} label="Turi" onState={state} onVoiceReady={setVoice}/></div>
  <small role="status">{status?.message??'Loading Turi…'}</small>
  {status&&!status.ready&&<button type="button" onClick={()=>setRetry(v=>v+1)}>Retry Turi</button>}
  <p>{voice?voice.capabilities.morphs.length+' authored facial targets · '+(voice.capabilities.articulationProfile?'jaw-based timed articulation (approximate)':' '+voice.capabilities.visemeCount+' directly authored speech targets.'):''}</p>
  <VoicePreview api={voice} controlsFirst/>
  <div className="tpg-expression-preview">
  <label>Expression <select aria-label="Turi expression" value={emotion} onChange={e=>setEmotion(e.target.value as Emotion)}>{emotions.map(v=><option key={v}>{v}</option>)}</select></label>
  <label>Intensity <input aria-label="Turi expression intensity" type="range" min="0" max="1" step=".05" value={strength} onChange={e=>setStrength(Number(e.target.value))}/></label>
  <div className="tpg-map-tools">
   <button disabled={!voice?.capabilities.morphs.length} type="button" onClick={()=>voice?.express(emotion,strength)}>Apply expression</button>
   <button disabled={!voice} type="button" onClick={()=>voice?.stop()}>Neutral / stop</button>
  </div>
  {voice&&voice.capabilities.morphs.length>0&&<>
   <label>Authored facial shape <select aria-label="Turi authored shape" value={voice.capabilities.morphs.includes(shape)?shape:voice.capabilities.morphs[0]} onChange={e=>setShape(e.target.value)}>{voice.capabilities.morphs.map(v=><option key={v}>{v}</option>)}</select></label>
   <label>Shape intensity <input aria-label="Turi shape intensity" type="range" min="0" max="1" step=".05" value={shapeStrength} onChange={e=>setShapeStrength(Number(e.target.value))}/></label>
   <button type="button" onClick={()=>voice.inspect(voice.capabilities.morphs.includes(shape)?shape:voice.capabilities.morphs[0],shapeStrength)}>Inspect authored shape</button>
  </>}
  </div>
 </section>
}

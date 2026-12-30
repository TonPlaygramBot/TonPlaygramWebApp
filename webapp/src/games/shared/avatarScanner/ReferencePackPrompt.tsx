import {useRef,useState} from 'react'
import {FULL_REFERENCE_PACK_PROMPT,REFERENCE_PACK} from './referencePack'

export default function ReferencePackPrompt({disabled=false}:{disabled?:boolean}){
 const box=useRef<HTMLTextAreaElement>(null)
 const [status,setStatus]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(FULL_REFERENCE_PACK_PROMPT);setStatus('All three sheet instructions copied.')}
  catch{box.current?.focus();box.current?.select();setStatus('Select and copy the instructions manually.')}
 }
 return <details className="tpg-ai-reference" open>
  <summary>One photo → three reference images (28 views)</summary>
  <p>Copy once and attach your original photo to your image AI. Save the three resulting images separately. Upload Sheet 1 below; add Sheets 2 and 3 in the head review.</p>
  {REFERENCE_PACK.map(s=><small key={s.name}>{s.name} · {s.columns} × {s.rows} · {s.panels.length} panels</small>)}
  <textarea ref={box} aria-label="Complete three-sheet reference prompt" readOnly rows={6} value={FULL_REFERENCE_PACK_PROMPT}/>
  <button type="button" disabled={disabled} onClick={copy}>Copy all three sheet instructions</button>
  <small role="status">{status}</small>
 </details>
}

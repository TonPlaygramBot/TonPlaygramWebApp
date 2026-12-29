import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react'
import type {Group} from 'three'
import {CAREER_TURI} from '../../../config/playerCharacter.js'
import {availableTuriOutfits,normalizeTuriOutfit,type TuriOutfit} from '../../tiranastreets-november/turiWardrobe.mjs'
import type {PreviewState} from '../../tiranastreets-november/PlayerPreview'
import {createHead,type Hair,type Surface} from './portrait'
import {disposeHead,exportHead,parseHead} from './headModel'
import {avatarScope,readAvatar,removeAvatarHead,saveAvatarHead} from './storage'
import './avatarStudio.css'
const PlayerPreview=lazy(()=>import('../../tiranastreets-november/PlayerPreview').then(m=>({default:m.PlayerPreview})))
const directions=['Front · look straight','Left · turn 30–45°','Right · turn 30–45°']
export default function AvatarStudio({accountId,onClose}:{accountId:string;onClose:()=>void}){
 const scope=avatarScope(accountId)
 const mounted=useRef(true),raw=useRef<Surface|null>(null),owned=useRef<Group|null>(null),revision=useRef(0),retired=useRef<{group:Group;keep?:Surface}[]>([])
 const [fileVersion,setFileVersion]=useState(0)
 const [photos,setPhotos]=useState<(File|null)[]>([null,null,null]),[consent,setConsent]=useState(false)
 const [head,setHead]=useState<Group|null>(null),[busy,setBusy]=useState(false),[reviewed,setReviewed]=useState(false)
 const [message,setMessage]=useState(''),[hair,setHair]=useState<Hair>('short'),[hue,setHue]=useState('#33271e')
 const [outfit,setOutfit]=useState<TuriOutfit>('original'),[useCareer,setUseCareer]=useState(false)
 const onPreview=useCallback((v:PreviewState)=>{if(mounted.current){setReviewed(v.ready);setMessage(v.ready?'Preview ready. Rotate to inspect the face and neck.':v.message)}},[])
 function install(next:Group|null,keep?:Surface){
  const last=owned.current;owned.current=next;setHead(next);setReviewed(false)
  // The preview's effect detaches its actor-private group before disposal.
  if(last)retired.current.push({group:last,keep})
 }
 useEffect(()=>{for(const item of retired.current.splice(0))disposeHead(item.group,item.keep?.face)},[head])
 useEffect(()=>{
  mounted.current=true
  const startingRevision=revision.current
  if(scope)void readAvatar(scope).then(async value=>{
   if(!value||!mounted.current)return
   const result=await parseHead(value.blob)
   if(!mounted.current||scope!==avatarScope(accountId)||revision.current!==startingRevision){disposeHead(result);return}
   install(result);setOutfit(normalizeTuriOutfit(value.outfit));setUseCareer(value.enabled)
   setMessage('Your saved avatar is on this device.')
  }).catch(()=>{if(mounted.current)setMessage('Saved avatar could not be opened. Make a new scan.')})
  return()=>{mounted.current=false;revision.current++;for(const item of retired.current.splice(0))disposeHead(item.group,item.keep?.face);if(owned.current)disposeHead(owned.current,raw.current?.face);raw.current?.face.dispose();owned.current=null;raw.current=null}
 },[scope,accountId])
 const scan=async()=>{
  if(!scope||!consent||!photos.every(Boolean)||busy)return
  revision.current++;setBusy(true);setMessage('Preparing the three photos…')
  try{
   const {scanSet}=await import('./scan')
   const surface=await scanSet(photos as File[],m=>{if(mounted.current)setMessage(m)})
   if(!mounted.current||scope!==avatarScope(accountId)){surface.face.dispose();return}
   const previous=raw.current;raw.current=surface;install(createHead(surface,hair,hue))
   previous?.face.dispose();setPhotos([null,null,null]);setFileVersion(v=>v+1);setMessage('Rotate the model and inspect its neck, face and hair.')
  }catch(error){if(mounted.current)setMessage(error instanceof Error?error.message:'Scan failed. Try three clearer photos.')}
  finally{if(mounted.current)setBusy(false)}
 }
 const save=async()=>{
  if(!scope||!head||!reviewed||busy)return
  setBusy(true)
  try{
   const blob=await exportHead(head)
   if(!mounted.current||scope!==avatarScope(accountId))return
   await saveAvatarHead(scope,{blob,outfit,enabled:useCareer})
   if(mounted.current)setMessage('Saved on this device. Career uses it only when enabled.')
  }catch(e){if(mounted.current)setMessage(String(e))}
  finally{if(mounted.current)setBusy(false)}
 }
 return <div className="tpg-studio-overlay" role="dialog" aria-modal="true" aria-labelledby="tpg-studio-title"><main className="tpg-studio">
  <header><div><small>TONPLAYGRAM · AVATAR LAB</small><h2 id="tpg-studio-title">Create your 3D avatar</h2></div><button onClick={onClose} aria-label="Close avatar studio">×</button></header>
  <p>Three photos create the face. We reuse the existing Turi body and skeleton, with outfit choices. Hair and back of head are approximate.</p>
  <label className="tpg-studio-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> These are my own photos. The scan runs on this device; no photographs are uploaded.</label>
  <div className="tpg-studio-photos">{directions.map((direction,i)=><label key={direction}><strong>{i+1}. {direction}</strong><input key={fileVersion} aria-label={direction} type="file" accept="image/*" disabled={!consent||busy} onChange={e=>setPhotos(prev=>prev.map((f,j)=>j===i?e.target.files?.[0]??null:f))}/><small>{photos[i]?'Photo ready':'Choose photo'}</small></label>)}</div>
  <button className="tpg-studio-primary" disabled={!scope||!consent||!photos.every(Boolean)||busy} onClick={scan}>{busy?'Working…':'Scan 3 photos'}</button>
  {head&&<><div className="tpg-studio-preview"><Suspense fallback={<p>Loading existing body…</p>}><PlayerPreview url={CAREER_TURI.url} label="Your personal avatar" outfit={outfit} personalHead={head} onState={onPreview}/></Suspense></div>
   {raw.current&&<div className="tpg-studio-style"><label>Hair <select value={hair} disabled={busy} onChange={e=>setHair(e.target.value as Hair)}><option value="short">Short</option><option value="crop">Crop</option><option value="bare">Shaved</option></select></label><label>Hair color <input type="color" value={hue} disabled={busy} onChange={e=>setHue(e.target.value)}/></label><button disabled={busy} onClick={()=>{if(raw.current)install(createHead(raw.current,hair,hue),raw.current)}}>Apply hair</button></div>}
   <div className="tpg-studio-style"><label>Existing outfit <select value={outfit} disabled={busy} onChange={e=>setOutfit(normalizeTuriOutfit(e.target.value))}>{availableTuriOutfits().map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label></div>
   <label className="tpg-studio-consent"><input type="checkbox" checked={useCareer} disabled={busy} onChange={e=>setUseCareer(e.target.checked)}/> Use my avatar in local Tirana Career (not shared online).</label>
   <button className="tpg-studio-primary" disabled={!reviewed||busy} onClick={save}>Save on this device</button>
  </>}
  <p role="status">{message||(!scope?'Sign in to your account before saving an avatar.':'Choose three well-lit photographs of your own face.')}</p>
  {scope&&<button disabled={busy} onClick={async()=>{try{revision.current++;await removeAvatarHead(scope);if(mounted.current){install(null);raw.current?.face.dispose();raw.current=null;setMessage('Personal avatar removed. Turi is restored for the next game.')}}catch(e){setMessage(String(e))}}}>Remove saved avatar</button>}
 </main></div>
}

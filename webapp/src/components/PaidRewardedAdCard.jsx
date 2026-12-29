import { useEffect, useRef, useState } from 'react';
import { FiVideo } from 'react-icons/fi';
import { post } from '../utils/api.js';

// TonPlaygramBot's publisher dashboard issued this exact HTTPS SDK host. Load only
// after explicit consent and a verified server reservation; no auto ad format.
const SDK_URL = 'https://libtl.com/sdk.js';
const sdkPromises = new Map();
const zoneValid = zone => typeof zone==='string' && /^[1-9][0-9]{0,14}$/.test(zone);

function loadRewardedSdk(zone,url){
 if(!zoneValid(zone)||url!==SDK_URL)return Promise.reject(new Error('Unsupported advertising configuration'));
 if(sdkPromises.has(zone))return sdkPromises.get(zone);
 const name='show_'+zone;
 const promise=new Promise((resolve,reject)=>{
  if(typeof window[name]==='function'){reject(new Error('Existing SDK requires review'));return;}
  const script=document.createElement('script');
  script.src=url;script.dataset.zone=zone;script.dataset.sdk=name;script.async=true;
  const timer=window.setTimeout(()=>fail('Advertising service not available'),15000);
  function fail(message){
   clearTimeout(timer);script.remove();reject(new Error(message));
  }
  script.onerror=()=>fail('Advertising service not available');
  script.onload=()=>{
   clearTimeout(timer);
   if(typeof window[name]!=='function'){fail('Advertising service not available');return;}
   resolve(options=>window[name](options));
  };
  document.head.appendChild(script);
 });
 sdkPromises.set(zone,promise);
 promise.catch(()=>sdkPromises.delete(zone));
 return promise;
}

export default function PaidRewardedAdCard(){
 const [status,setStatus]=useState(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [adult,setAdult]=useState(false);
 const [consent,setConsent]=useState(false);
 const lock=useRef(false);
 const alive=useRef(true);
 const lastCredited=useRef(null);
 const pendingRef=useRef(false);
 const latestRequest=useRef(null);
 async function refresh(){
  const data=await post('/api/ads/paid/status',{});
  if(!alive.current||data?.error)return null;
  if(lastCredited.current!==null&&data.credited>lastCredited.current){
   setMessage('Reward verified and added to pending Earn TPG.');
   window.dispatchEvent(new Event('tasksUpdated'));
  }
  lastCredited.current=data.credited??null;
  pendingRef.current=Boolean(data.pending);
  setStatus(data);
  return data;
 }
 useEffect(()=>{
  alive.current=true;
  void refresh();
  const id=setInterval(()=>{if(pendingRef.current&&document.visibilityState==='visible')void refresh();},8000);
  const focus=()=>void refresh();
  window.addEventListener('focus',focus);
  return ()=>{alive.current=false;clearInterval(id);window.removeEventListener('focus',focus);};
 },[]);
 async function watch(){
  if(lock.current||!adult||!consent||!status?.enabled||status.attempts>=status.limit)return;
  lock.current=true;setBusy(true);setMessage('Preparing your sponsored ad…');
  try{
   if(!window.Telegram?.WebApp?.initData)throw new Error('Open Earn in Telegram.');
   // The same request ID survives a network uncertainty, so a retry does not
   // reserve two attempts. Once a response is received, this click is consumed.
   const requestId=latestRequest.current??globalThis.crypto.randomUUID();
   latestRequest.current=requestId;
   const ticket=await post('/api/ads/paid/start',{requestId,adult:true,consent:true});
   if(ticket?.error){
    await refresh();
    if(['daily_attempt_limit','attempt_already_used','eligibility_and_consent_required','telegram_sign_in_required','account_unavailable','paid_ads_disabled'].includes(ticket.error))latestRequest.current=null;
    throw new Error(ticket.error==='daily_attempt_limit'?'Today’s advertising attempt limit has been reached.':'Could not reserve a sponsored ad.');
   }
   latestRequest.current=null;
   if(!ticket?.ymid||!/^[a-f0-9]{32}$/.test(ticket.ymid)||ticket.placement!=='earn_rewarded')throw new Error('Could not verify ad reservation.');
   pendingRef.current=true;
   if(alive.current)setStatus(ticket);
   const show=await loadRewardedSdk(ticket.zoneId,ticket.sdkUrl);
   if(!alive.current)return;
   // Do not call a reward endpoint from the SDK result. It is only UI
   // feedback. The provider confirmation arriving on the server is authoritative.
   try{
    await show({type:'end',ymid:ticket.ymid,requestVar:ticket.placement});
    if(alive.current)setMessage('Waiting for the advertising provider to confirm this view.');
   }catch{
    if(alive.current)setMessage('Ad unavailable or closed. No reward unless the provider confirms it.');
   }
   await refresh();
  }catch(e){
   if(alive.current)setMessage(e instanceof Error?e.message:'Sponsored ad unavailable.');
  }finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 if(!status)return <li className="lobby-tile w-full text-sm">Checking sponsored ads…</li>;
 if(!status.enabled)return <li className="lobby-tile w-full text-sm">Sponsored ads are temporarily unavailable.</li>;
 return (
  <li className="lobby-tile w-full space-y-2">
   <div className="flex items-center gap-2">
    <FiVideo className="w-5 h-5 text-yellow-500" />
    <div className="flex-1">
     <span className="text-sm font-semibold">Watch &amp; Earn</span>
     <p className="text-xs text-subtext">{status.attempts} / {status.limit} daily attempts · {status.credited} verified</p>
    </div>
    <span className="text-sm font-semibold">{status.reward} TPG</span>
   </div>
   <p className="text-xs text-subtext">Optional sponsored full-screen ad (video or other eligible creative). Verified paid impressions add pending Earn TPG, available through Claim. No clicks are required. Unavailable or unpaid attempts may consume a daily slot.</p>
   <label className="flex gap-2 items-start text-xs"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)} disabled={busy}/> I am 18 or older.</label>
   <label className="flex gap-2 items-start text-xs"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/> I agree to optional Monetag advertising and its processing of advertising data. <a href="https://monetag.com/privacy/" target="_blank" rel="noopener noreferrer" className="underline">Privacy</a></label>
   <button type="button" onClick={watch} disabled={busy||!adult||!consent||status.attempts>=status.limit} className="px-3 py-2 bg-primary hover:bg-primary-hover text-white-shadow text-sm rounded w-full disabled:opacity-50">
    {busy?'Loading / verifying…':status.attempts>=status.limit?'Daily limit reached':'Watch sponsored ad'}
   </button>
   {!!status.pending&&<p className="text-xs text-subtext">{status.pending} awaiting provider confirmation.</p>}
   {message&&<p role="status" className="text-xs text-subtext">{message}</p>}
  </li>
 );
}

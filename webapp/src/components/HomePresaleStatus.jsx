import { useEffect, useRef, useState } from 'react';
import { useTonConnectUI } from '@tonconnect/ui-react';
import { API_BASE_URL } from '../utils/api.js';
import { loadGoogleCredential } from '../utils/google.js';

const telegram = () => Boolean(window.Telegram?.WebApp?.initData ||
  /(?:^|[?#&])tgWebApp(?:Data|Version|Platform)=/.test(window.location.href));
const id = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
function price(units) {
  const n=BigInt(units);
  return String(n/1_000_000_000n)+'.'+String(n%1_000_000_000n).padStart(9,'0').replace(/0+$/,'').padEnd(2,'0');
}

async function checkout(path, body, signal) {
  if (telegram()) return {status:'closed'};
  const credential = path==='availability' ? '' : loadGoogleCredential();
  if (path!=='availability' && !credential) return {status:'authentication_required'};
  const response=await fetch(API_BASE_URL+'/api/presale/'+path,{method:'POST',signal,cache:'no-store',
    credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json',
      ...(credential?{'X-Google-Id-Token':credential}:{})},body:JSON.stringify(body)});
  if (!response.headers.get('content-type')?.includes('application/json')) return {status:'closed'};
  const result=await response.json();
  return credential&&loadGoogleCredential()!==credential ? {status:'authentication_required'} : result;
}

const messages={
  authentication_required:'Sign in on this website with the Google account already linked to your TonPlayGram account.',
  wallet_proof_invalid:'This wallet could not be verified. Connect the wallet already linked to your account.',
  linked_wallet_required:'Connect the TON wallet already linked to your TonPlayGram account.',
  existing_order_locked:'An order already exists on this account. Check its status before sending any TON.',
  allocation_unavailable:'No more orders are available.',
  checkout_unavailable:'Checkout is temporarily unavailable. If you already sent TON, do not pay again.',
  late_payment_requires_review:'Your payment arrived late and needs review. Do not pay again.',
  payment_lookup_requires_review:'This payment needs review. Do not pay again.',
  provider_unavailable:'Payment verification is temporarily unavailable. Do not pay again.',
};

export default function HomePresaleStatus() {
  const [ton]=useTonConnectUI();
  const [open,setOpen]=useState(false), [quantity,setQuantity]=useState('10000');
  const [order,setOrder]=useState(null), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  const operation=useRef(false), challenge=useRef(null);
  const amount=/^[1-9][0-9]{0,4}$/.test(quantity)&&Number(quantity)<=10000 ? Number(quantity) : null;
  const checkOrder=async (orderId=undefined) => {
    const result=await checkout('check',orderId?{orderId}:{});
    if (result.status==='credited') {
      setOrder({...result,orderId:result.orderId||orderId});setMessage(result.tokenUnits+' TPG credited to your WebApp Wallet.');
    } else if (id(result.orderId) && /^\d+$/.test(result.tokenUnits??'') && /^\d+$/.test(result.paymentUnits??'')) {
      setOrder(result);
      setMessage(messages[result.status]||(result.paymentPresented ? 'Waiting for on-chain confirmation. Do not pay again.' : ''));
    } else if (orderId) setMessage(messages[result.status]||'Unable to verify this order yet. Do not send TON again.');
    return result;
  };
  useEffect(() => {
    if (telegram()) return undefined;
    const controller=new AbortController();
    checkout('availability',{},controller.signal).then(async data=>{
      if (!controller.signal.aborted) setOpen(data.status==='open');
    }).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  useEffect(() => {
    const controller=new AbortController();
    const sync=()=>checkout('check',{},controller.signal).then(result=>{
      if (controller.signal.aborted || operation.current || !id(result.orderId)) return;
      setOrder(result);
      if (result.status==='credited') setMessage(result.tokenUnits+' TPG credited to your WebApp Wallet.');
      else if (messages[result.status]) setMessage(messages[result.status]);
    }).catch(()=>{});
    if (open || loadGoogleCredential()) void sync();
    const reset=()=>{challenge.current=null;ton.setConnectRequestParameters(null);setOrder(null);setMessage('');void sync();};
    window.addEventListener('social-auth-changed',reset);
    return ()=>{controller.abort();window.removeEventListener('social-auth-changed',reset);};
  },[open,ton]);
  useEffect(() => {
    const stop=ton.onStatusChange(wallet=>{
      const pending=challenge.current;
      const item=wallet?.connectItems?.tonProof;
      if (!pending || !item || !('proof' in item) || item.proof.payload!==pending.payload || operation.current) return;
      operation.current=true;challenge.current=null;setBusy(true);
      ton.setConnectRequestParameters(null);
      checkout('order',{account:wallet.account,proof:item.proof,quantity:pending.quantity}).then(result=>{
        if (result.status==='awaiting_payment' && id(result.orderId)) {setOrder(result);setMessage('Review the amount, then approve in your wallet.');}
        else setMessage(messages[result.status]||'No payment was requested. Check your order.');
      }).catch(()=>setMessage(messages.checkout_unavailable)).finally(()=>{operation.current=false;setBusy(false);});
    });
    return ()=>{stop();if(challenge.current)ton.setConnectRequestParameters(null);challenge.current=null;};
  },[ton]);
  useEffect(() => {
    if (!order?.paymentPresented || order.status==='credited') return undefined;
    const timer=setInterval(()=>{if(!operation.current&&document.visibilityState==='visible')
      void checkOrder(order.orderId).catch(()=>{});},15_000);
    return ()=>clearInterval(timer);
  },[order?.orderId,order?.paymentPresented,order?.status]);

  async function prepare() {
    if (!open||!amount||operation.current||telegram()) return;
    operation.current=true;setBusy(true);setMessage('');challenge.current=null;
    try {
      const data=await checkout('challenge',{});
      if (data.status!=='proof_required'||!id(data.payload)) {
        setMessage(messages[data.status]||'Presale is not open.');return;
      }
      if (ton.connected) await ton.disconnect();
      challenge.current={payload:data.payload,quantity:amount};
      ton.setConnectRequestParameters({state:'ready',value:{tonProof:data.payload}});
      setMessage('Choose the wallet that is already linked to your account.');
      void ton.openModal().catch(()=>{challenge.current=null;ton.setConnectRequestParameters(null);});
    } catch {setMessage(messages.checkout_unavailable);}
    finally {operation.current=false;setBusy(false);}
  }
  async function pay() {
    if (!order?.paymentAllowed||!id(order?.orderId)||operation.current||order.paymentPresented||telegram()) return;
    if (!ton.connected) {setMessage('Connect the verified wallet before requesting payment.');return;}
    operation.current=true;setBusy(true);
    try {
      const result=await checkout('payment',{orderId:order.orderId});
      if (result.status!=='approve_in_wallet') {
        await checkOrder(order.orderId);return;
      }
      setOrder({...order,paymentPresented:true});
      if (ton.wallet?.account?.address!==result.transaction.from || ton.wallet.account.chain!=='-239') {
        setMessage('Wallet changed. No payment was requested. Check the order before sending any TON.');return;
      }
      await ton.sendTransaction(result.transaction);
      setMessage('Payment submitted. Checking on-chain confirmation. Do not pay again.');
      await checkOrder(order.orderId);
    } catch {setMessage('Payment was not confirmed here. Check your order before trying anything else.');}
    finally {operation.current=false;setBusy(false);}
  }

  return <section id="tpg-presale" aria-labelledby="tpg-presale-title"
    className="w-full rounded-2xl border border-sky-400/20 bg-surface/60 px-4 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="tpg-presale-title" className="text-base font-bold">TPG presale</h2>
      <span className="rounded-full border border-amber-400/40 px-2.5 py-1 text-xs font-semibold">
        {open?'Open':'Not open'}
      </span>
    </div>
    {open&&!order&&<div className="mt-3 space-y-2">
      <label className="block text-sm" htmlFor="presale-tpg-quantity">WebApp TPG (1–10,000)</label>
      <input className="w-full rounded-lg border bg-surface px-3 py-2" id="presale-tpg-quantity"
        type="number" inputMode="numeric" min="1" max="10000" step="1" value={quantity} disabled={busy}
        onChange={e=>{challenge.current=null;ton.setConnectRequestParameters(null);setQuantity(e.target.value);}}/>
      {amount&&<p className="text-sm">{price(BigInt(amount)*500_000n)} TON + wallet network fee</p>}
      <button type="button" disabled={busy||!amount} onClick={prepare} className="rounded-lg bg-sky-600 px-4 py-2 text-white disabled:opacity-50">Buy TPG</button>
    </div>}
    {order&&order.status!=='credited'&&<div className="mt-3 space-y-2">
      <p className="text-sm">{order.tokenUnits} TPG for {price(order.paymentUnits)} TON + wallet network fee</p>
      {order.paymentAllowed&&!order.paymentPresented&&<button disabled={busy} type="button" onClick={pay}
        className="rounded-lg bg-sky-600 px-4 py-2 text-white disabled:opacity-50">Approve in wallet</button>}
      <button disabled={busy} type="button" className="block text-sm underline"
        onClick={()=>void checkOrder(order.orderId).catch(()=>setMessage(messages.provider_unavailable))}>Check order status</button>
    </div>}
    {!open&&!order&&<p className="mt-2 text-sm text-subtext">Purchases are not available here. Do not send funds for a TPG purchase.</p>}
    {open&&<p className="mt-2 text-xs text-subtext">This purchase credits the WebApp Wallet, not an on-chain TPG token.</p>}
    <p className="mt-2 text-sm" role="status">{message}</p>
  </section>;
}

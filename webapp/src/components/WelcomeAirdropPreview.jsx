import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { get, post } from '../utils/api.js';

const path='/api/welcome-bonus';
const positive=v=>Number.isSafeInteger(v)&&v>0;
const openCampaign=entry=>entry?.state==='open'&&positive(entry.joinAmount)&&positive(entry.inviteAmount);

export default function WelcomeAirdropPreview({ compact=false }) {
  const [campaign,setCampaign]=useState(undefined);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [inviteLink,setInviteLink]=useState('');
  const request=useRef(0), locked=useRef(false);
  useEffect(()=>{
    const accountChanged=()=>{request.current++;locked.current=false;setBusy(false);setMessage('');setInviteLink('');};
    let active=true;
    void get(path+'/status').then(value=>{if(active)setCampaign(value);},()=>{if(active)setCampaign(null);});
    const storage=e=>{if(!e.key||['accountId','googleId','googleProfile','telegramId'].includes(e.key))accountChanged();};
    window.addEventListener('accountUpdated',accountChanged);
    window.addEventListener('storage',storage);
    return()=>{active=false;request.current++;window.removeEventListener('accountUpdated',accountChanged);window.removeEventListener('storage',storage);};
  },[]);
  const open=openCampaign(campaign);
  async function claim() {
    if (!open || locked.current || compact) return;
    const id=++request.current;
    locked.current=true;setBusy(true);setMessage('');
    try{
      const result=await post(path+'/claim',{});
      if(id!==request.current)return;
      if(result?.status==='claimed'&&positive(result.credited)){
        setMessage(`${result.credited.toLocaleString()} TPG added to your WebApp Wallet.`);
        window.dispatchEvent(new Event('tpgBalanceUpdated'));
      }else if(result?.status==='up_to_date'&&result.credited===0){
        setMessage('No new bonus to claim right now.');
      }else if(result?.error==='welcome_bonus_closed'){
        setCampaign({state:'closed'});setMessage('Claims are closed.');
      }else if(result?.error==='welcome_bonus_eligibility_unverified'){
        setMessage('Your eligibility hasn’t been verified yet.');
      }else{
        setMessage('The bonus couldn’t be claimed. Check your Wallet or try again.');
      }
    }catch{
      if(id===request.current)setMessage('The claim didn’t complete. Check your Wallet or try again.');
    }finally{
      if(id===request.current){locked.current=false;setBusy(false);}
    }
  }
  async function invite() {
    if(!open||!campaign.invitesAvailable||locked.current||compact)return;
    const id=++request.current;
    locked.current=true;setBusy(true);setMessage('');
    try{
      const response=await post(path+'/invite',{});
      if(id!==request.current)return;
      const link=new URL(response?.link);
      if(link.origin!=='https://t.me'||link.username||link.password||
        !/^\/[A-Za-z][A-Za-z0-9_]{4,31}$/.test(link.pathname)||
        !/^welcome_w2_[A-Za-z0-9_-]{32}$/.test(link.searchParams.get('startapp')||''))throw Error('invalid invite');
      setInviteLink(link.href);
      try{await navigator.clipboard.writeText(link.href);if(id===request.current)setMessage('Invite link copied.');}
      catch{if(id===request.current)setMessage('Your invite link is ready to copy.');}
    }catch{
      if(id===request.current)setMessage('The invite link isn’t available for this account.');
    }finally{
      if(id===request.current){locked.current=false;setBusy(false);}
    }
  }
  return (
    <section id={compact?undefined:'airdrop'} className="hub-section app-theme-panel" aria-label="Welcome Bonus">
      <div className="hub-section-title"><Gift size={20} aria-hidden="true" /><div>
        <h2>Welcome Bonus</h2>
        {open?<p>Claim rewards in your WebApp Wallet.</p>:campaign===undefined?<p>Checking claim availability…</p>:
          campaign?.state==='closed'?<p><strong>Not open yet.</strong> Bonus claims are not available.</p>:<p>Can’t check claim availability right now.</p>}
      </div></div>
      {compact?(
        <nav className="hub-jump-links" aria-label="Welcome Bonus details"><Link to="/earn#airdrop">See campaign details</Link></nav>
      ):(
        <>
          {open?<p>{campaign.joinAmount.toLocaleString()} TPG for {campaign.includeExisting?'eligible new and existing users':'eligible new users'}. Another {campaign.inviteAmount.toLocaleString()} TPG after one invited friend actually joins and qualifies.</p>:
            <p>Sending an invite alone doesn’t earn a bonus. Final reward amounts will appear when claims open.</p>}
          <p>Rewards are in-app TPG.</p>
          {open&&<button type="button" disabled={busy} onClick={()=>void claim()}>{busy?'Claiming…':'Claim Welcome Bonus'}</button>}
          {open&&campaign.invitesAvailable&&<button type="button" disabled={busy} onClick={()=>void invite()}>Create invite link</button>}
          {open&&inviteLink&&<p><label>Welcome Bonus invite link <input type="url" readOnly value={inviteLink} onFocus={event=>event.currentTarget.select()}/></label></p>}
          {message&&<p role="status">{message}</p>}
          <nav className="hub-jump-links" aria-label="Explore Earn"><a href="#tasks">Explore Tasks</a><a href="#mining">Explore Mining</a></nav>
        </>
      )}
    </section>
  );
}

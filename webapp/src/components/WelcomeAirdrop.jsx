import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Gift, Users } from 'lucide-react';
import { get, post } from '../utils/api.js';

const path = '/api/airdrop/welcome';
const format = n => new Intl.NumberFormat().format(n);
const campaignMessage = {
  reauthentication_required: 'Open TonPlayGram through Telegram or sign in with Google.',
  not_eligible: 'This account was not created during the welcome period.',
  invalid_invite: 'This invitation is not valid for this account.',
  campaign_budget_reached: 'The campaign’s reward pool is exhausted.',
  verified_task_required: 'Complete a task that TonPlayGram can verify, then try again.',
  link_telegram: 'Link Telegram to complete a verified task.',
  campaign_closed: 'Reward claims are not available.',
};

export default function WelcomeAirdrop({ compact=false }) {
  const location=useLocation();
  const invite=new URLSearchParams(location.search).get('invite')||'';
  const [info,setInfo]=useState(null), [account,setAccount]=useState(null);
  const [busy,setBusy]=useState(false), [note,setNote]=useState(''), [omitInvite,setOmitInvite]=useState(false);
  useEffect(()=>{
    let cancelled=false;
    get(path).then(value=>{if(!cancelled)setInfo(value);});
    return()=>{cancelled=true;};
  },[]);
  useEffect(()=>{
    if(compact||!info?.redeemable)return;
    let cancelled=false;
    const read=()=>get(path+'/self').then(value=>{if(!cancelled)setAccount(value);});
    void read();
    window.addEventListener('focus',read);
    window.addEventListener('welcomeAirdropUpdated',read);
    return()=>{cancelled=true;window.removeEventListener('focus',read);window.removeEventListener('welcomeAirdropUpdated',read);};
  },[compact,info]);
  useEffect(()=>{setOmitInvite(false);setNote('');},[invite]);
  useEffect(()=>{
    if(!compact&&info?.redeemable&&location.hash==='#airdrop'){
      const frame=requestAnimationFrame(()=>document.getElementById('airdrop')?.scrollIntoView());
      return()=>cancelAnimationFrame(frame);
    }
  },[compact,info,location.hash]);
  if(!info?.redeemable||(compact&&!info.active))return null;
  const claim=async(stage='signup')=>{
    setBusy(true);setNote('');
    try{
      const result=await post(path+'/claim',{stage,invite:stage==='signup'&&!omitInvite?invite||undefined:undefined});
      if(result.status==='claimed'){
        const updated=await get(path+'/self');
        setAccount(updated);
        setNote(stage==='first_task'?'First-task TPG credited.':'Signup TPG credited. Complete a verified task to earn the next reward.');
      }else setNote(campaignMessage[result.error]||'Could not finish this claim. Please try again.');
    }finally{setBusy(false);}
  };
  const copy=async()=>{
    if(!account?.inviteCode)return;
    const url=new URL('/earn',window.location.origin);
    url.searchParams.set('invite',account.inviteCode);url.hash='airdrop';
    try{await navigator.clipboard.writeText(url.href);setNote('Invite link copied.');}
    catch{setNote('Copy this link: '+url.href);}
  };
  if(compact)return (
    <section className="hub-section app-theme-panel" aria-label="Welcome airdrop">
      <div className="hub-section-title"><Gift /><div><h2>Welcome Airdrop</h2>
        <p>{format(info.signup+info.task)} TPG for new accounts. Invite a friend before 22 December.</p></div></div>
      <Link className="hub-jump-links" to="/earn#airdrop">See rewards <ArrowRight size={16}/></Link>
    </section>
  );
  return (
    <section id="airdrop" className="hub-section" style={{scrollMarginTop:'5rem'}}>
      <div className="hub-section-title"><Gift/><div><h2>Welcome Airdrop</h2>
        <p>{info.active?'Join by the end of 21 December, Tirana time.':'New registrations are closed.'}</p></div></div>
      <p>Eligible new accounts receive {format(info.signup)} TPG at signup and {format(info.task)} TPG after their first verified task. Earn {format(info.referral)} TPG and boost your mining rate when a friend who joined through your invite completes that verified step.</p>
      <p>Rewards are credited in TonPlayGram, not sent to a blockchain wallet.</p>
      <ol>
        <li><a href="#tasks">Start with Tasks</a> to find your first quest and check available rewards.</li>
        <li><a href="#mining">Open Mining</a> to start a cycle and see your current mining rate.</li>
        <li>Share your personal invite with friends and show them where to get started.</li>
      </ol>
      {!account&&<p>Checking your account…</p>}
      {account?.error&&<p>{campaignMessage[account.error]||'Account status is temporarily unavailable.'}</p>}
      {account?.signupPaid&&<p>Signup bonus credited.</p>}
      {account?.taskPaid&&<p>First verified task bonus credited.</p>}
      {account?.eligible&&account?.signupPaid&&!account?.taskPaid&&(account.needsTelegram?
        <p>Link Telegram from your account to access verified tasks.</p>:
        <button type="button" disabled={busy} onClick={()=>claim('first_task')}>Check verified task bonus</button>)}
      {account?.eligible&&!account.signupPaid&&(
        <div className="hub-jump-links">
          <button type="button" disabled={busy} onClick={()=>claim('signup')}>{busy?'Checking…':'Retry signup bonus'}</button>
          {invite&&!omitInvite&&<button type="button" disabled={busy} onClick={()=>setOmitInvite(true)}>Continue without invite</button>}
        </div>
      )}
      {account?.redeemable&&!account.eligible&&!account.claimed&&<p>Your account is outside the welcome period.</p>}
      {info.active&&account?.inviteCode&&<button type="button" onClick={copy}><Users size={16}/> Copy invite link</button>}
      {note&&<p role="status" style={{overflowWrap:'anywhere'}}>{note}</p>}
    </section>
  );
}

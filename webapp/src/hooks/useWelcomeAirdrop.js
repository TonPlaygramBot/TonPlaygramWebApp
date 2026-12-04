import { useEffect } from 'react';
import { get, post } from '../utils/api.js';
import { loadGoogleCredential } from '../utils/google.js';

const endpoint='/api/airdrop/welcome';
export default function useWelcomeAirdrop(){
  useEffect(()=>{
    let cancelled=false,running=false,redeemable,attemptedAuth=null,completedAuth=null;
    let pendingInvite=new URLSearchParams(window.location.search).get('invite')||'';
    if(!/^[A-Za-z0-9_-]{1,100}$/.test(pendingInvite))pendingInvite='';
    const sync=async()=>{
      if(cancelled||running||redeemable===false)return;
      const auth=window.Telegram?.WebApp?.initData||loadGoogleCredential()||null;
      if(!auth||auth===completedAuth)return;
      running=true;
      try{
        if(redeemable==null){
          const info=await get(endpoint);
          if(cancelled||info?.error)return;
          redeemable=!!info?.redeemable;
        }
        if(!redeemable)return;
        let state=await get(endpoint+'/self');
        if(cancelled||!state?.eligible)return;
        let changed=false;
        if(!state.signupPaid&&attemptedAuth!==auth){
          const result=await post(endpoint+'/claim',{stage:'signup',invite:pendingInvite||undefined});
          if(cancelled)return;
          if(result.status==='claimed'){
            pendingInvite=''; changed=true;
            state=await get(endpoint+'/self');
          }else if(result.error==='invalid_invite'){
            attemptedAuth=auth; // Earn offers an explicit no-invite fallback.
          }
        }
        if(!cancelled&&state.signupPaid&&state.taskReady&&!state.taskPaid){
          const result=await post(endpoint+'/claim',{stage:'first_task'});
          if(result.status==='claimed'){changed=true;completedAuth=auth;}
        }else if(state.taskPaid){completedAuth=auth;}
        if(!cancelled&&changed)window.dispatchEvent(new Event('welcomeAirdropUpdated'));
      }finally{running=false;}
    };
    const events=['focus','telegramAuthUpdated','social-auth-changed','welcomeTaskCompleted'];
    for(const name of events)window.addEventListener(name,sync);
    const timers=[100,2000,8000].map(ms=>setTimeout(sync,ms));
    return()=>{cancelled=true;for(const t of timers)clearTimeout(t);for(const name of events)window.removeEventListener(name,sync);};
  },[]);
}

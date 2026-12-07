import {useEffect,useState} from 'react';
import {loadPlatformTpgBalance} from '../weaponStoreApi';

export function PlatformTpgReadout() {
  const [balance,setBalance]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let sequence=0,disposed=false;
    const refresh=async(reset=false)=>{
      if(reset){sequence++;setBalance(null);setLoading(true);}
      if(document.hidden)return;
      const request=++sequence;
      try{
        const value=await loadPlatformTpgBalance();
        if(!disposed&&request===sequence)setBalance(value);
      }catch{
        if(!disposed&&request===sequence)setBalance(null);
      }finally{
        if(!disposed&&request===sequence)setLoading(false);
      }
    };
    const active=()=>{void refresh();};
    const account=()=>{void refresh(true);};
    const storage=(event:StorageEvent)=>{
      if(!event.key||['accountId','googleId','googleProfile','telegramId'].includes(event.key))account();
    };
    active();
    window.addEventListener('focus',active);
    window.addEventListener('accountUpdated',account);
    window.addEventListener('tpgBalanceUpdated',active);
    window.addEventListener('storage',storage);
    document.addEventListener('visibilitychange',active);
    return()=>{
      disposed=true;sequence++;
      window.removeEventListener('focus',active);
      window.removeEventListener('accountUpdated',account);
      window.removeEventListener('tpgBalanceUpdated',active);
      window.removeEventListener('storage',storage);
      document.removeEventListener('visibilitychange',active);
    };
  },[]);
  const value=balance?.toLocaleString();
  return <strong aria-label={value!==undefined?`WebApp TPG balance: ${value}`:loading?'Loading WebApp TPG balance':'WebApp TPG balance unavailable'}>{value??'—'} TPG</strong>;
}

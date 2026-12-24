import {useEffect,useId,useState} from 'react';
import {PlayerPicker} from '../../games/tiranastreets-november/PlayerPicker';
import {Link} from 'react-router-dom';
import '../../games/tirana-street-detail/lobby.css';
import {canWarmCareer} from '../../games/blackwater-november/careerWarmupPolicy.mjs';
import {loadStreetCareer} from '../../games/blackwater-november/streetCareerEntry';
import {ROYALE_VS_AI_URL,royaleVsAiEnabled} from '../../games/tiranastreets-november/battle-royale/royaleBetaEntry.mjs';
const royaleVsAi = royaleVsAiEnabled(import.meta.env);
export default function TiranaStreetsLobby(){
  const [playerReady,setPlayerReady]=useState(true);
  const [showRoyaleModes,setShowRoyaleModes]=useState(false);
  const royaleModesId=useId();
  useEffect(()=>{
    if(!playerReady||!canWarmCareer(navigator.connection,document.visibilityState))return;
    let cancelled=false;
    const warm=()=>{
      if(!cancelled&&canWarmCareer(navigator.connection,document.visibilityState))
        void loadStreetCareer().catch(()=>{});
    };
    const idle=typeof window.requestIdleCallback==='function';
    const ticket=idle?window.requestIdleCallback(warm,{timeout:450}):window.setTimeout(warm,180);
    return ()=>{
      cancelled=true;
      if(idle)window.cancelIdleCallback(ticket);else window.clearTimeout(ticket);
    };
  },[playerReady]);
  if(!playerReady)return <PlayerPicker onStart={()=>setPlayerReady(true)} onBack={()=>setPlayerReady(true)}/>;
  return <main className="tsl-root">
    <section className="tsl-careers">
      <Link className="tsl-back" to="/games">← Games</Link>
      <p className="tsl-eyebrow">ONE CITY. YOUR STORY.</p>
      <h1>Tirana 27</h1>
      <button className="tsl-back" onClick={()=>{setShowRoyaleModes(false);setPlayerReady(false);}}>Change player</button>
      <div className="tsl-modes">
        <article className="tsl-card tsl-revolucion">
          <span className="tsl-tag"><img width="32" height="32" src="/assets/tirana-streets/revolucion/crest.svg" alt="" /> FREE PROTEST</span>
          <h2>Revolucion</h2>
          <p>Explore Tirana as Turi. Join the crowd and move freely between seven protest areas.</p>
          <Link className="tsl-launch" to="/games/tiranastreets?mode=revolucion">Play Revolucion</Link>
        </article>
        <article className="tsl-card">
          <h2>TonPlayGram Festival</h2>
          <p>Visit the separate seasonal 3D venue and find all 15 game pavilions. No Career session is loaded.</p>
          <Link className="tsl-launch" to="/games/tiranastreets/festival">Visit Festival</Link>
        </article>
        <article className="tsl-card tsl-featured">
          <h2>Career</h2>
          <p>Take on story jobs and district operations, or explore the city at your own pace.</p>
          <Link className="tsl-launch" to="/games/tiranastreets?mode=ai&activity=street-career">Play / Continue Career</Link>
          <small>Campaign progress saves on this device.</small>
        </article>
        <article className="tsl-card tsl-battle">
          <h2>Battle Royale</h2>
          <p>Drop into Tirana. The last player standing wins.</p>
          <button className="tsl-launch tsl-choose-royale" type="button"
            aria-expanded={showRoyaleModes} aria-controls={royaleModesId}
            onClick={()=>setShowRoyaleModes(open=>!open)}>Choose Battle Royale Mode</button>
          <div id={royaleModesId} hidden={!showRoyaleModes}>
            {royaleVsAi
              ? <Link className="tsl-secondary" to={ROYALE_VS_AI_URL}>VS AI</Link>
              : <button className="tsl-secondary tsl-mode-unavailable" type="button" disabled>VS AI · Unavailable in this build</button>}
            <button className="tsl-secondary tsl-mode-unavailable" type="button" disabled>Online · Unavailable</button>
          </div>
        </article>
      </div>
    </section>
  </main>;
}

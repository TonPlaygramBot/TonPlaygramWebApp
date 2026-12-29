import {useEffect,useId,useRef,useState} from 'react';
import {careerCharacter,careerCharacters} from '../../games/tiranastreets-november/street-career/careerCast';
import {lastCareerChoice} from '../../games/tiranastreets-november/street-career/careerChoice';
import {PlayerPicker} from '../../games/tiranastreets-november/PlayerPicker';
import {Link,useLocation} from 'react-router-dom';
import '../../games/tirana-street-detail/lobby.css';
import {canWarmCareer} from '../../games/blackwater-november/careerWarmupPolicy.mjs';
import {loadStreetCareer} from '../../games/blackwater-november/streetCareerEntry';
import {ROYALE_VS_AI_URL,royaleVsAiEnabled} from '../../games/tiranastreets-november/battle-royale/royaleBetaEntry.mjs';
const royaleVsAi = royaleVsAiEnabled(import.meta.env);

// One local 7 × 3 strip rendered from the fitted Career GLBs. Index by ID
// so regrouping the visiting pairs never swaps their pictures in the lobby.
const portraits = ['turi', ...Array.from({length:16}, (_,i)=>`venue-guest-${i+1}`),
  'media-ergi','media-norest','media-turi','media-ali'];

const choices=[{id:'',label:'My avatar / Turi'},...careerCharacters];

function CareerPicker({character,onChange}){
  const rail=useRef(null);
  useEffect(()=>{
    // Recenter the selected tile after a name pick or a club return without
    // moving the page or taking focus from the native mobile select.
    const row=rail.current;
    const tile=row?.querySelector('[aria-pressed="true"]');
    if(tile)row.scrollLeft=tile.offsetLeft-(row.clientWidth-tile.offsetWidth)/2;
  },[character]);
  return <div className="tsl-character">
    <label>Career character
      <select value={character} onChange={event=>onChange(event.target.value)}>
        {choices.map(({id,label})=><option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <div className="tsl-faces" ref={rail} role="group" aria-label="Choose by portrait">
      {choices.map(({id,label})=>{
        const index=portraits.indexOf(id);
        return <button key={id} type="button" aria-label={label} title={label}
          aria-pressed={character===id} onClick={()=>onChange(id)}>
          {index>=0 ? <span aria-hidden="true" className={character===id?'tsl-face tsl-portrait':'tsl-face'}
            style={{backgroundPosition:`${(index%7)*100/6}% ${Math.floor(index/7)*50}%`}}/>
           : <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.8">
               <circle cx="16" cy="10" r="5.5"/><path d="M5 28v-2a11 8 0 0 1 22 0v2"/>
             </svg>}
        </button>;
      })}
    </div>
  </div>;
}

export default function TiranaStreetsLobby(){
  const [playerReady,setPlayerReady]=useState(true);
  const [showRoyaleModes,setShowRoyaleModes]=useState(false);
  const royaleModesId=useId();
  const previous=useLocation().state?.careerCharacter;
  const [character,setCharacter]=useState(()=>(careerCharacter(previous)??lastCareerChoice())?.id??'');
  const careerPath='/games/tiranastreets?mode=ai&activity=street-career';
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
  if(!playerReady)return <PlayerPicker onStart={()=>{setCharacter('turi');setPlayerReady(true);}} onBack={()=>setPlayerReady(true)}/>;
  return <main className="tsl-root">
    <section className="tsl-careers">
      <Link className="tsl-back" to="/games">← Games</Link>
      <p className="tsl-eyebrow">ONE CITY. YOUR STORY.</p>
      <div className="tsl-title">
        <h1>Tirana 27</h1>
        <button className="tsl-back" onClick={()=>{setShowRoyaleModes(false);setPlayerReady(false);}}>Turi outfits</button>
      </div>
      <div className="tsl-modes">
        <article className="tsl-card tsl-featured">
          <h2>Career</h2>
          <p>Explore Tirana, take on jobs and play at local clubs. Walk into a protest to join it or leave at any time.</p>
          <CareerPicker character={character} onChange={setCharacter}/>
          <Link className="tsl-launch" to={character?careerPath+'&character='+encodeURIComponent(character):careerPath}>Play / Continue Career</Link>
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

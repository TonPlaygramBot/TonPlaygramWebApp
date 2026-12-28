import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {ORIGINAL_TURI_URL,PLAYER_CATALOG,playerAssetFor,selectPlayerAsset} from './playerCatalog.mjs';
import {availableTuriOutfits,selectedTuriOutfit,selectTuriOutfit,type TuriOutfit} from './turiWardrobe.mjs';
import type {PreviewState} from './PlayerPreview';
import {DEFAULT_LOADOUT,STARTING_WEAPON_CHOICES,validStartingLoadout,selectedStartingLoadout,selectStartingLoadout,sharesStartingWeaponFamily} from './startingLoadout.mjs';
import {WEAPON_BY_ID} from './shared/weapons.mjs';
import {GameModeBoundary} from '../shared/GameModeBoundary';
import './player-picker.css';
const PlayerPreview=lazy(()=>import('./PlayerPreview').then(m=>({default:m.PlayerPreview})));
type Manifest={players:Record<string,unknown>};
export function PlayerPicker({onStart,onBack,chooseWeapons=false}:{onStart:()=>void;onBack:()=>void;chooseWeapons?:boolean}) {
  const [step,setStep]=useState<'character'|'weapons'>('character');
  const scrollArea=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(scrollArea.current)scrollArea.current.scrollTop=0;},[step]);
  const [loadout,setLoadout]=useState<string[]>(()=>[...(selectedStartingLoadout()||DEFAULT_LOADOUT)]);
  const [outfit,setOutfit]=useState<TuriOutfit>(selectedTuriOutfit);
  const [message,setMessage]=useState('');
  const [manifest,setManifest]=useState<Manifest>({players:{}});
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  const [preview,setPreview]=useState<PreviewState>({url:'',ready:false,message:''});
  const [useOriginal,setUseOriginal]=useState(false);
  const onPreview=useCallback((state:PreviewState)=>{
    setPreview(state);
    if(state.assetFailed&&state.url!==ORIGINAL_TURI_URL)setUseOriginal(true);
  },[]);
  const retry=()=>{setUseOriginal(false);setAttempt(n=>n+1);};
  useEffect(()=>{
    const abort=new AbortController();let active=true;const timer=setTimeout(()=>abort.abort(),10000);
    setLoading(true);setError('');
    const loadManifest=(url:string)=>fetch(url,{signal:abort.signal}).then(response=>{
      if(!response.ok)throw Error('Turi’s asset information could not be loaded.');
      return response.json();
    });
    // The old global manifest is immutable in returning players' caches.
    loadManifest('/assets/tirana-streets/players/manifest-tirana27-c99d2b79.json')
      .catch(error=>{
        if(abort.signal.aborted)throw error;
        return loadManifest('/assets/tirana-streets/players/manifest.json');
      })
      .then(value=>{if(active)setManifest(value);})
      .catch(()=>{if(active)setError('Could not load Turi. Check your download or connection and retry.');})
      .finally(()=>{clearTimeout(timer);if(active)setLoading(false);});
    return ()=>{active=false;clearTimeout(timer);abort.abort();};
  },[attempt]);
  const character=PLAYER_CATALOG[0];
  const preferred=playerAssetFor(character.id,manifest);
  const asset=preferred&&useOriginal?{...preferred,url:ORIGINAL_TURI_URL}:preferred;
  const ready=!loading&&!error&&asset&&preview.url===asset.url&&preview.ready;
  const toggle=(id:string)=>{
    setMessage('');
    if(loadout.includes(id))setLoadout(loadout.filter(w=>w!==id));
    else if(loadout.some(w=>sharesStartingWeaponFamily(w,id)))setLoadout(loadout.map(w=>sharesStartingWeaponFamily(w,id)?id:w));
    else if(loadout.length<3)setLoadout([...loadout,id]);
    else setMessage('Remove one selected weapon to choose another.');
  };
  const start=()=>{
    if(!ready||!asset||(chooseWeapons&&!validStartingLoadout(loadout)))return;
    selectPlayerAsset(asset);
    if(chooseWeapons)selectStartingLoadout(loadout);
    onStart();
  };
  return <GameModeBoundary onBack={onBack}><main className="tirana-player-picker" aria-label="Play Tirana 27 as Turi">
    <div ref={scrollArea} className="player-picker-scroll"><div className="player-picker-shell">
      <button className="player-back" onClick={step==='weapons'?()=>setStep('character'):onBack}>← Back</button>
      <p className="player-eyebrow">TIRANA 27</p>
      <h1>{step==='character'?'Turi':'Choose three weapons'}</h1>
      <section hidden={step!=='character'} aria-label="Turi preview">
      <div className="player-stage">
        <Suspense fallback={<p role="status">Loading character preview…</p>}>
          <PlayerPreview key={`${character.id}-${attempt}`} url={loading?null:asset?.url||null} label={character.label} outfit={outfit} onState={onPreview}/>
        </Suspense>
        <span className="player-stage-label">{character.label}</span>
      </div>
      <p className="player-status" role="status">{loading?'Loading Turi…':error||(!asset?'Turi is missing from the game download.':preview.url===asset.url?preview.message:'Loading preview…')}</p>
      {!loading&&!ready&&<button className="player-retry" onClick={retry}>Retry</button>}
      <section className="turi-wardrobe" aria-labelledby="turi-wardrobe-title">
        <h2 id="turi-wardrobe-title">Turi’s outfit</h2>
        <div className="turi-wardrobe-options">
          {availableTuriOutfits().map(choice=><button key={choice.id} type="button" aria-pressed={choice.id===outfit}
            onClick={()=>setOutfit(selectTuriOutfit(choice.id))}>
            <span aria-hidden="true" style={{background:`linear-gradient(155deg,${choice.topSwatch} 49%,${choice.bottomSwatch} 50%)`}} />
            {choice.label}
          </button>)}
        </div>
      </section>
      <details className="player-credits"><summary>Character credits</summary>
        <p>{character.source?<a href={character.source} target="_blank" rel="noreferrer">{character.label}</a>:character.label} by {character.author} · {character.licenceUrl?<a href={character.licenceUrl} target="_blank" rel="noreferrer">{character.licence}</a>:character.licence}. {character.changes||'Texture sizes optimized for mobile; body rig adapted for gameplay.'}</p>
      </details>
      </section>
      {step==='weapons'&&<section aria-label="Choose starting weapons">
        <div className="loadout-slots" aria-label="Three selected weapons">{[0,1,2].map(i=><button key={i} disabled={!loadout[i]} onClick={()=>toggle(loadout[i])} aria-label={loadout[i]?`Remove ${WEAPON_BY_ID.get(loadout[i])!.label}`:`Empty weapon slot ${i+1}`}><span>0{i+1}</span><strong>{WEAPON_BY_ID.get(loadout[i])?.label||'Choose weapon'}</strong>{loadout[i]&&<span aria-hidden="true">×</span>}</button>)}</div>
        <p className="loadout-count" role="status">{message||`${loadout.length} of 3 weapons selected`}</p>
        <div className="loadout-weapons">{STARTING_WEAPON_CHOICES.map(id=>{const w=WEAPON_BY_ID.get(id)!,selected=loadout.includes(id);return <button key={id} className="loadout-weapon" aria-label={`Choose ${w.label}`} aria-pressed={selected} onClick={()=>toggle(id)}>
          <img src={`/assets/tirana-streets/weapon-thumbnails/${id}.webp`} alt="" loading="lazy"/>
          <span><strong>{w.label}</strong><small>{w.category} · {w.magazine} rounds</small></span><span className="loadout-check" aria-hidden="true">{selected?'✓':'+'}</span>
        </button>;})}</div>
        <details className="player-credits"><summary>Weapon credits</summary><p>Original creator and license details are included with each weapon in the <a href="/assets/tirana-streets/weapons/manifest.json" target="_blank" rel="noreferrer">asset credits</a>.</p></details>
      </section>}
    </div></div>
    <footer className="player-picker-footer"><div className="player-picker-shell">
      <button className="player-continue" disabled={!ready||(step==='weapons'&&!validStartingLoadout(loadout))} onClick={chooseWeapons&&step==='character'?()=>setStep('weapons'):start}>{!chooseWeapons?`Continue as ${character.label}`:step==='character'?'Next · Choose weapons':`Continue as ${character.label} · ${loadout.length}/3`}</button>
    </div></footer>
  </main></GameModeBoundary>;
}

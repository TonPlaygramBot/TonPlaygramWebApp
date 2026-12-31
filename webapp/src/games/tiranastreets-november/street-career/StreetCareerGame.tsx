import {careerGear} from './careerLoadout.mjs';
import type {BusinessDoor} from '../../tirana-street-life/businessDoor.mjs';
import {useCallback} from 'react';
import TiranaLive from './city/TiranaLive';
import {CityAppBoundary, retryableApp} from './city/CityAppBoundary';
import {MessagesSquare, RadioTower} from 'lucide-react';
import type {CareerPeer} from './city/CareerConnections';
import {MarchBanner, MarchControls, MarchGear, MarchPrimary} from './city/MarchHud';
import {streetVenue,visitingVenue,entranceStation,returningTable,type CityVenue} from './city/venues.mjs';
import {TerrainCredit} from '../../tirana-east/TerrainMap';
import {DispatchBoard,DispatchStatus,DispatchResult} from './DispatchBoard';
import {armorCapacity} from '../shared/equipment.mjs';
import {streetOpticalView} from './streetOpticalView.mjs';
import {operationTarget} from './operationRoute.mjs';
import {RadioControls} from '../radio/RadioControls';
import {firstShiftPrompt} from './firstShiftPrompt.mjs';
import {MissionReadout} from '../MissionReadout';
import {GraphicsControl} from '../GraphicsControl';
import {WEST_COURT_CAST} from './city/venueGuestPolicy.mjs';
import {NEUTRAL_DETAIL_PROFILES} from './neutralDetailRoster.mjs';
import {neutralDetailPairPartner,browserNeutralDetailPairAllowed} from './neutralDetailPairPolicy.mjs';
import {MovementStick} from '../MovementStick';
import {DrivingPedals} from '../DrivingControlIcons';
import {CameraFrame,StreetLook,cameraViewLabel} from '../CameraSurface';
import {DEFAULT_SETTINGS} from './settings';
import {CityStatusHud} from './CityStatusHud';
import {ArrowDown, ArrowUp, Crosshair, Hand, Camera as CameraIcon, Map as MapIcon, Smartphone, BriefcaseBusiness, Settings as SettingsIcon, LayoutGrid, ChevronLeft, RotateCw, Shield, Zap} from 'lucide-react';
import {CameraOverlay} from '../OpticalSight';
import {touchAction} from '../touchActions';
import {menuClickAction} from '../menuClickAction';
import {useStreetButtons} from './useStreetButtons';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties
} from 'react';
import {
  StreetCareerRuntime,
  campaign,
  type StreetView
} from './StreetCareerRuntime';
import { CityMap } from '../map/MapPanel';
import { NavigationGuidance } from '../map/NavigationGuidance';
import { StreetArsenal } from './StreetArsenal';
import { PropertyBankPanel } from './PropertyBankPanel';
import {CarriedWeaponHud,actionStatus} from '../CarriedWeaponHud';
import {FrameRateControl} from '../FrameRateControl';
import {CAREER_FRAME_RATES} from './careerFrameBenchmark.mjs';
import { difficultyOf, WEAPON_BY_ID } from '../shared/weapons.mjs';
import { wantedStars } from '../shared/cityLife.mjs';
import { MISSION_REQUIREMENTS } from './campaignCore.mjs';
import {selectedCareerAccount} from './careerStorage.mjs';
import {missionElapsed} from '../shared/engine.mjs';
import {LegacyStoryHistory} from './LegacyStoryHistory';
import {loadLegacyStoryHistory} from './legacyStoryHistory.mjs';
import {AccessEquipmentControls} from './AccessEquipmentControls';
import {FlightControls,FlightInstruments} from './FlightControls';
import { readReturnPreview, returnWorldStorage, saveReturnPreview, stepReturnPreview } from './storyReturnPreview.mjs';
import { readMissingFriendPreview, saveMissingFriendPreview, stepMissingFriendPreview } from './storyMissingFriendPreview.mjs';
import { readSilentPhonePreview, saveSilentPhonePreview, stepSilentPhonePreview } from './storySilentPhonePreview.mjs';
import { FREE_ROAM, MISSIONS } from '../shared/engine.mjs';
const previewCourierStops = MISSIONS.find(m=>m.id==='first-shift')?.stops ?? [];
const returnStops = previewCourierStops.slice(1,3);
const friendStop = previewCourierStops[0] ?? null;
const phoneStop = returnStops[0] ?? null;
import '../city.css';
import './street-career.css';
// The phone must open without a second stylesheet request from a cached
// Career session. Both the hall and the phone render the same VenuePanel.
import './city/venue.css';
import './city/tiranaLive.css';
import './city/clubVisit.css';
import '../../tirana-social/explore.css';
import './city/careerConnections.css';
const neutralProfileLabel=(identity:string)=>identity==='Tirana-Civilian-Standard-PBR-Finish-Pilot'?'Civilian male':identity==='TPG-Civilian-Female-Standard'?'Civilian female':identity.replace(/^adult-/,'').replace(/-/g,' ').replace(/^\w/,s=>s.toUpperCase());
const neutralDetailStageText:Record<string,string>={unavailable:'Unavailable in this mode.',closed:'Detail admission has ended for this session.',mounted:'One detailed civilian is mounted in the scene, not necessarily in view.',unpinned:'Waiting for an eligible ordinary civilian.',failed:'Detail model could not load. Original civilians are retained.',waiting:'Model ready; waiting for a normal civilian mount.',loading:'Model queued or loading.'};
const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};
const BusinessVisit = retryableApp(()=>import('./city/BusinessVisit'));
const ClubVisit = retryableApp(()=>import('./city/ClubVisit'));
const Connections = retryableApp(()=>import('./city/CareerConnections'));
type Panel = 'journal' | 'arsenal' | 'map' | 'economy' | null;
const actionIcons: Record<string, typeof ArrowUp> = {
  jump: ArrowUp, rest: ArrowDown, rise: ArrowUp, crouch: ArrowDown, vault: ArrowUp, interact: Hand,
  aim: Crosshair, guard: Shield, reload: RotateCw, kick: Zap, holster: Hand
};
export function StreetCareerGame({ onExit, initialOperation, initialDifficulty='normal', storyPreview=false, careerAppearance=false, characterId }: { onExit: () => void; initialOperation?:string; initialDifficulty?:string; storyPreview?:boolean; careerAppearance?:boolean; characterId?:string }) {
  const root = useRef<HTMLDivElement>(null),
    runtime = useRef<StreetCareerRuntime>(),
    modal = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<StreetView | null>(null),
    [panel, setPanel] = useState<Panel>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState('Loading Tirana'),
    [difficulty, setDifficulty] = useState(initialDifficulty);
  const [session, setSession] = useState(0);
  const [story,setStory]=useState(()=>storyPreview?readReturnPreview(storage()):readReturnPreview());
  const [storySaved,setStorySaved]=useState(true);
  const [friend,setFriend]=useState(()=>storyPreview?readMissingFriendPreview(storage(),story):null);
  const [friendSaved,setFriendSaved]=useState(true);
  const [phone,setPhone]=useState(()=>storyPreview?readSilentPhonePreview(storage(),friend):null);
  const [phoneSaved,setPhoneSaved]=useState<boolean|null>(null);
  const [phoneHint,setPhoneHint]=useState(false);
  const storyRouteLocked=storyPreview&&(phone?phone.stage==='travel':friend?.stage==='drive'||(!friend&&story.stage==='drive'));
  useEffect(()=>{
    if(storyPreview&&phone){
      const saved=saveSilentPhonePreview(storage(),phone);
      if(phone.stage==='complete')setPhoneSaved(saved);
    }
  },[storyPreview,phone]);
  useEffect(()=>{
    if(storyPreview&&friend)setFriendSaved(saveMissingFriendPreview(storage(),friend));
  },[storyPreview,friend]);
  const [legacyHistory]=useState(()=>loadLegacyStoryHistory(storyPreview?undefined:storage()));
  useEffect(()=>{
    if(storyPreview)setStorySaved(saveReturnPreview(storage(),story));
  },[storyPreview,story]);
  useEffect(()=>{
    if(!storyPreview||!view?.ready)return;
    const player=view.state.players.local;
    if(phone?.stage==='travel'){
      setPhone(previous=>stepSilentPhonePreview(previous,{type:'position',x:player.x,z:player.z,grounded:!!player.carId||view.body.grounded,flying:!!player.aircraftId},friend,phoneStop));
      return;
    }
    if(phone)return;
    if(friend?.stage==='drive'){
      setFriend(previous=>stepMissingFriendPreview(previous,{type:'position',x:player.x,z:player.z,driving:!!player.carId},story,friendStop));
      return;
    }
    if(friend)return;
    setStory(previous=>stepReturnPreview(previous,{type:'position',x:player.x,z:player.z,driving:!!player.carId},returnStops));
  },[storyPreview,view,phone?.stage,friend,story]);
  useEffect(()=>{
    if(!storyPreview||!view?.ready)return;
    const stop=phone?phone.stage==='travel'?phoneStop:null:friend?friend.stage==='drive'?friendStop:null:story.stage==='drive'?returnStops[story.stop]:null;
    runtime.current?.setDestination(stop?{...stop,name:phone?'Pika e zarfit':friend?'Pika e kujtimeve':story.stop===0?'Pika e takimit':'Pika e shënimit'}:null);
  },[storyPreview,view?.ready,story.stage,story.stop,friend?.stage,phone?.stage,session]);
  const [journalPage, setJournalPage] = useState<'home' | 'live' | 'jobs' | 'operations' | 'settings'>('home');
  const [connections,setConnections] = useState<'off'|'open'|'dock'>('off');
  type Visit = {place:CityVenue; index:number; fromStreet?:boolean};
  const [business,setBusiness] = useState<BusinessDoor|null>(null);
  const [club,setClub] = useState<Visit|null>(null);
  const requestRead=useRef(false);
  const peers=useCallback((posts:CareerPeer[])=>runtime.current?.renderer.peers.receive(posts),[]);
  useEffect(() => {
    setConnections('off');
    setBusiness(null);
    setClub(null);
    setError('');
    setView(null);
    setPanel(null);
    setLoading('Loading Tirana');
    let g: StreetCareerRuntime | undefined,
      cancelled = false;
    try {
      if (root.current) {
        g = new StreetCareerRuntime(
          root.current,
          (v) => {
            if (!cancelled) setView({ ...v });
          },
          storyPreview?returnWorldStorage(storage()):storage(),
          (p) => {
            if (!cancelled) setPanel(storyPreview?'journal':p);
          },
          storyPreview,
          false,
          careerAppearance,
          characterId
        );
        runtime.current = g;
        void g
          .load((m) => {
            if (!cancelled) setLoading(m);
          }, careerAppearance)
          .then(() => {
            if (!cancelled) {
              const params = new URLSearchParams(window.location.search);
              const entered = !storyPreview && !requestRead.current;
              requestRead.current = true;
              if (entered && g && params.has('returnVenue') &&
                  visitingVenue(g.state.players.local)?.id===params.get('returnVenue')) {
                const table = g.canVisit && returningTable(g.state.players.local, params);
                g.pause();
                if (table) setClub({...table,fromStreet:true});
                else {
                  setJournalPage('live');
                  setPanel('journal');
                }
              } else if (entered && /^[a-f0-9]{24}$/i.test(params.get('careerGroup')||'')) {
                g?.pause();
                setConnections('open');
              } else if (document.hidden) setPanel('journal');
              else { if(entered && initialOperation && !g?.profile.active)g?.start(initialOperation,initialDifficulty);g?.resume();setPanel(null); }
            }
          })
          .catch((e) => {
            if (!cancelled) setError(String(e));
          });
      }
    } catch (e) {
      setError(String(e));
    }
    const changeAccount=()=>{
      if(g&&!cancelled&&selectedCareerAccount(storage())!==g.owner)setSession(s=>s+1);
    };
    const changedInTab=(event:StorageEvent)=>{
      if(!event.key||event.key==='accountId')changeAccount();
    };
    if(!storyPreview){
      window.addEventListener('accountUpdated',changeAccount);
      window.addEventListener('googleProfileUpdated',changeAccount);
      window.addEventListener('focus',changeAccount);
      window.addEventListener('storage',changedInTab);
    }
    return () => {
      cancelled = true;
      window.removeEventListener('accountUpdated',changeAccount);
      window.removeEventListener('googleProfileUpdated',changeAccount);
      window.removeEventListener('focus',changeAccount);
      window.removeEventListener('storage',changedInTab);
      g?.dispose();
      runtime.current = undefined;
    };
  }, [session,initialOperation,initialDifficulty,storyPreview,careerAppearance,characterId]);
  useEffect(() => {
    const d = modal.current;
    if (panel && d && !d.open) d.showModal();
    if (!panel) d?.close();
    return () => {
      d?.close();
    };
  }, [panel,club,connections]);
  // The launcher unmounts when an app opens. Restore keyboard/screen-reader
  // focus to the app heading, not to the game underneath the native modal.
  useEffect(() => {
    const d = modal.current;
    if (panel === 'journal' && d?.open && d.classList.contains('tsc-phone-dialog'))
      d.querySelector<HTMLElement>('h2')?.focus();
  }, [panel, journalPage]);
  const reset = () => runtime.current?.input.releaseAll();
  const open = (p: Panel) => {
    runtime.current?.pause();
    reset();
    if (p === 'journal') setJournalPage('home');
    setPanel(p);
  };
  const resume = () => {
    const g = runtime.current;
    if (!g?.ready || g.state.phase === 'finished') return;
    setPanel(null);
    g.resume();
  };
  const start = (id: string) => {
    if (storyPreview) return;
    if (runtime.current?.start(id, difficulty)) setPanel(null);
  };
  const failure = error || view?.graphicsError;
  const pointer = useStreetButtons(view?.ready && !view.paused && !panel && !failure
    ? runtime.current?.input : undefined);
  const board=runtime.current?.simulation.dispatch;
  const dispatchTask=runtime.current?.simulation.dispatchTask?.();
  const arrival=runtime.current?.simulation.dispatchArrival;
  const marketTask=runtime.current?.simulation.marketDeliveryTask();
  const skiTask=runtime.current?.simulation.lanaSkiMapTask();
  const context = view?.actions.find(a=>a.id==='interact'&&a.visible);
  const rest = view?.actions.find(a=>(a.id==='rest'||a.id==='rise')&&a.visible&&a.enabled);
  const primary = view?.actions.find(
    (a) => a.id === 'fire' || a.id === 'punch'
  );
  const p = view?.state.players.local,
    flying = !!p?.aircraftId,
    aircraft = flying ? (p?.aircraftId === view?.state.jet?.id ? view?.state.jet : view?.state.helicopters?.find(a=>a.id===p?.aircraftId)) : undefined,
    driving = !!p?.carId,
    riding = !!runtime.current?.simulation.lanaSki?.current,
    mission = campaign.chapters.find((m) => m.id === view?.state.missionId),
    target = operationTarget(mission, runtime.current?.simulation.job.director, view?.state.objectiveRemaining ?? mission?.enemies ?? 0) || mission?.stops[p?.index || 0];
  const recovery = !storyPreview && panel === 'journal' && view?.ready &&
    view.state.phase === 'finished' && mission;
  const canRetryCheckpoint = !!recovery && view?.profile.active?.id === view?.state.missionId;
  const gearDisabled = !view?.ready || view.paused || !!panel || !!failure || storyPreview || !p ||
    p.health<=0 || !!p.finished || !!p.failed || !!p.arrest && p.arrest.phase!=='pursuit';
  const status = view && !gearDisabled && !driving && !flying && !riding
    ? actionStatus(view.body.action,view.state.elapsed) : undefined;
  const actionButton = (id: string, slot: string) => {
    const a = view?.actions.find((a) => a.id === id && a.visible);
    const Icon = actionIcons[id];
    return a ? (
      <button
        key={slot}
        className={'tsc-action tsc-slot-' + slot}
        aria-label={a.label}
        aria-disabled={!a.enabled}
        title={a.disabledReason || a.label}
        data-action={a.id}
        data-enabled={a.enabled}
        {...touchAction(() => { runtime.current?.action(a.id, a.targetId); }, a.enabled)}
      >
        {Icon && <Icon aria-hidden="true" className="tsc-action-icon" />}
        <span>{a.label}</span>
        {!status && !a.enabled && a.disabledReason && <small>{a.disabledReason}</small>}
      </button>
    ) : null;
  };
  const notice = view?.body.notice || (!status && context && !context.enabled ? context.disabledReason : '');
  const sight = streetOpticalView(p,view?.body,runtime.current?.simulation.access,driving||flying||riding);
  const objective = view && firstShiftPrompt({
    missionId: mission?.id,
    finished: view.state.phase === 'finished',
    objective: view.objective,
    mode: driving ? 'driving' : flying ? 'flying' : 'walking',
    learned: view.body.tutorial
  });
  const march = !storyPreview && !mission && !view?.paused && !club && !view?.economy.robbery
    ? view?.march : undefined;
  const participating = march?.joined && !gearDisabled && !driving && !riding && !flying ? march : undefined;
  const streetBag=!gearDisabled && !riding && !driving && !flying && !club ? view?.streetBag : undefined;
  const carried=participating ?? streetBag;
  // The map always advertises the market pickup. Only a leg currently
  // tracked by the HUD occupies the street prompt.
  const trackingJob = (dispatchTask && view?.destination?.id===dispatchTask.followStopId) ||
    (marketTask?.point && marketTask.phase!=='pickup' && view?.destination?.id===marketTask.followStopId);
  const entrance = !participating && !gearDisabled && !club && !mission && !p?.arrest && !trackingJob
    ? streetVenue(p) : null;
  // Re-check the live player on tap. A prompt can outlast a turn, a closing
  // shutter or a new mission by one HUD refresh.
  const findBusiness = () => {
    const g=runtime.current, person=g?.state.players.local;
    if(!careerAppearance || !g || !person || g.paused || person.carId || person.aircraftId ||
       person.arrest || person.health<=0 || person.failed || person.finished)return;
    const door=g.renderer.details.nearbyBusiness(person);
    return door && g.canVisit && !streetVenue(person) ? door : undefined;
  };
  const shopDoor= !entrance && !business && !club && !mission && !trackingJob && !gearDisabled &&
    !participating && !march?.joined && !driving && !flying && !riding && !view?.economy.robbery ? findBusiness() : undefined;
  const enterShop=()=>{
    const actual=findBusiness();
    if(!actual || actual.id!==shopDoor?.id)return;
    runtime.current!.pause();
    setBusiness(actual);
  };
  const leaveShop=()=>{setBusiness(null);resume();};
  const enterFromStreet = () => {
    const g = runtime.current;
    if (!g?.canVisit || g.paused || !entrance || streetVenue(g.state.players.local) !== entrance) return;
    g.pause();
    setClub({place:entrance,index:entranceStation(entrance,g.state.players.local),fromStreet:true});
  };
  const leaveClub = () => {
    setClub(null);
    if (club?.fromStreet) { resume(); return; }
    setJournalPage('live');
    setPanel('journal');
  };
  const connect = () => {
    runtime.current?.pause();
    setPanel(null);
    setConnections('open');
  };
  return (
    <main
      className={`tsc ${(club||business)&&!failure?'is-club ':''}${driving?'is-driving':flying?'is-flying':'is-on-foot'}${driving&&view?.settings.drivingView==='cockpit'?' is-driver-view':''}${view?.settings.leftHanded?' is-left-handed':''}${mission?' has-mission':''}`}
      style={
        {
          '--action-size': `${view?.settings.buttonSize || 54}px`,
          '--control-opacity': view?.settings.opacity || 0.85
        } as CSSProperties
      }
      aria-label="Tirana 27 city campaign"
    >
      {!storyPreview && p && connections!=='off' &&
        <CityAppBoundary name="Connections" docked={connections==='dock'} onBack={()=>{setConnections('off');resume();}}>
          <Connections key={session} open={connections==='open'} player={{x:p.x,z:p.z,yaw:p.heading}} onOpen={connect}
            pending={connections==='open'?<button className="tsc-loading" onClick={()=>{setConnections('off');resume();}}>Loading connections · Back</button>:null}
            onPeers={peers} onClose={()=>{setConnections('dock');resume();}}/>
        </CityAppBoundary>}
      {business && runtime.current && !failure &&
        <CityAppBoundary name="Dyqani" onBack={leaveShop}>
          <BusinessVisit door={business} game={runtime.current} onClose={leaveShop}
            pending={<button className="tsc-loading" onClick={leaveShop}>Duke hapur ambientin · Kthehu</button>}/>
        </CityAppBoundary>}
      {club && runtime.current && !failure &&
        <CityAppBoundary name="Game hall" onBack={()=>{setClub(null);resume();}}>
          <ClubVisit place={club.place} initialStation={club.index} game={runtime.current} onClose={leaveClub}
            pending={<button className="tsc-loading" onClick={leaveClub}>Opening club · Back</button>}/>
        </CityAppBoundary>}
      <CameraFrame mount={root}>
        {view?.ready&&!view.paused&&!panel&&!failure&&view.arcadeCue&&
          <span key={view.arcadeCue.id} className={`tsc-arcade-cue tsc-arcade-cue-${view.arcadeCue.kind}`} aria-hidden="true"/>}
        {view?.ready&&!view.paused&&!panel&&!failure&&runtime.current&&<StreetLook
          input={runtime.current.input}
          mode={flying?'aircraft-'+runtime.current.simulation.flight.view:riding?'ski':
            driving?'drive-'+view.settings.drivingView:view.settings.walkingView}
          reset={()=>runtime.current?.levelCamera()}/>}
        {view?.ready&&p&&objective&&!view.paused&&!panel&&!failure&&!riding&&
          <CameraOverlay view={carried ? streetOpticalView() : sight}/>}
      </CameraFrame>
      <header className="tsc-header">
        <strong>TIRANA 27<small>{storyPreview?'STORY PREVIEW':mission?.operation?'CITY OPERATION':'CITY CAMPAIGN'}</small></strong>
        <nav className="tsc-header-actions" aria-label="City controls">
          <button type="button" className="tsc-map-button" aria-label="Open city map" {...menuClickAction(() => open('map'))}><MapIcon size={16} aria-hidden="true"/><span>MAP</span></button>
          <button type="button" className="tsc-menu-button" aria-label="Open game phone" {...menuClickAction(() => open('journal'))}><Smartphone size={21} aria-hidden="true"/></button>
        </nav>
      </header>
      {failure && (
        <div className="tsc-error" role="alert">
          {failure}
          <button onClick={() => { reset(); setSession(s => s + 1); }}>RETRY</button>
          <button onClick={onExit}>RETURN TO GAMES</button>
        </div>
      )}
      {!view?.ready && !failure && <div className="tsc-loading" role="status">{loading}…</div>}
      {view?.ready && p && objective && !panel && !failure && (
        <>
          <CityStatusHud health={participating?.health ?? p.health} armor={p.armor} maxArmor={armorCapacity(p)}
            tpg={runtime.current?.wallet?.balanceTPG} pursuit={wantedStars(p.wanted)} />
          <div className="tsc-overview">
            <NavigationGuidance route={view.route} player={p} destination={view.destination}
              onClear={storyRouteLocked?undefined:() => runtime.current?.setDestination(null)}/>
            {storyPreview && !friend && <section className="tsc-objective" aria-label="Rikthimi, preview i historisë">
              <small>BLOOD, LOYALTY &amp; POWER · 01</small>
              <strong>Rikthimi</strong>
              {story.stage==='call'&&<>
                <p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>Turi sapo është kthyer nga Rinasi. Ka një mesazh nga miku i tij i fëmijërisë, Dreni.</p>
                <button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setStory(s=>stepReturnPreview(s,{type:'listen'},returnStops))}>Hap mesazhin</button>
              </>}
              {story.stage==='drive'&&<p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>
                {story.stop===0?'“Turi, duhet të flasim. Takohemi në qytet.” Hip në makinë dhe ndiq itinerarin.':'Dreni nuk është këtu. Makina ka një shënim: ndiq pikën tjetër.'} · {story.stop+1}/2
              </p>}
              {story.stage==='choice'&&<>
                <p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>Mesazhi i dytë mbeti pa përgjigje. Në pikën e takimit është një shënim me emrin e Drenit.</p>
                <button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setStory(s=>stepReturnPreview(s,{type:'choose',outcome:'call-back'},returnStops))}>Telefono Drenin</button>
                <button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setStory(s=>stepReturnPreview(s,{type:'choose',outcome:'read-note'},returnStops))}>Lexo shënimin</button>
              </>}
              {story.stage==='complete'&&<><p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>{story.outcome==='call-back'?'Asnjë përgjigje. Turi vendos ta kërkojë Drenin.':'“Mos prit te vendi i parë.” Turi mban shënimin e Drenit.'} {storySaved?'Zgjedhja u ruajt në këtë pajisje.':'Zgjedhja nuk mundi të ruhej.'}</p>
                <button disabled={!friendStop} style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setFriend(s=>stepMissingFriendPreview(s,{type:'continue'},story,friendStop))}>Vazhdo: Miku i zhdukur</button>
              </>}
            </section>}
            {storyPreview && friend && !phone && <section className="tsc-objective" aria-label="Miku i zhdukur, preview i historisë">
              <small>BLOOD, LOYALTY &amp; POWER · 02</small>
              <strong>Miku i zhdukur</strong>
              <p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>
                {friend.stage==='briefing'?(friend.branch==='call-back'?'Dreni nuk u përgjigj, por la një kujtim në vendin ku takoheshit si fëmijë.':'Në anën tjetër të shënimit, Turi njeh shenjën e vendit ku takoheshin si fëmijë.'):
                 friend.stage==='drive'?'Hip në makinë dhe ndiq itinerarin deri te pika e kujtimeve.':
                 friend.stage==='arrival'?'Turi mbërrin te vendi i takimit. Kujtimi i lënë aty mund të tregojë pse Dreni është larguar.':
                 friend.clue==='recording'?'Turi lexon transkriptin e një regjistrimi të shkurtër: “Mos u shqetëso. Kërko kujtimin tonë të fundit.”':'Turi gjen një kartolinë me datën e takimit të tyre të fundit.'}
                {friend.stage==='complete'&&(friendSaved?' Prova u ruajt në këtë pajisje.':' Prova nuk mundi të ruhej.')}
              </p>
              {friend.stage==='briefing'&&<button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setFriend(s=>stepMissingFriendPreview(s,{type:'accept'},story,friendStop))}>Ndiq kujtimin</button>}
              {friend.stage==='arrival'&&<button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setFriend(s=>stepMissingFriendPreview(s,{type:'inspect'},story,friendStop))}>{friend.branch==='call-back'?'Hap regjistrimin':'Lexo kartolinën'}</button>}
              {friend.stage==='complete'&&<button disabled={!phoneStop} style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setPhone(old=>stepSilentPhonePreview(old,{type:'continue'},friend,phoneStop))}>Vazhdo: Telefoni i heshtur</button>}
            </section>}
            {storyPreview && phone && <section className="tsc-objective" aria-label="Telefoni i heshtur, preview i historisë">
              <small>BLOOD, LOYALTY &amp; POWER · 03</small>
              <strong>Telefoni i heshtur</strong>
              <p style={{fontSize:12,margin:'4px 0',lineHeight:1.3}}>
                {phone.stage==='briefing'?(phone.clue==='recording'?'Në transkript, Dreni përmendte fillimisht orën, pastaj vendin. Te pika e takimit ka lënë një zarf.':'Kartolina e Drenit shënon fillimisht vendin, pastaj orën. Te pika e takimit ka lënë një zarf.'):
                 phone.stage==='travel'?'Ndiq shenjën në hartë. Afrohu te pika e zarfit në këmbë ose me makinë.':
                 phone.stage==='review'?'Në zarf, Turi gjen dy fletë. Cila ishte renditja në kujtimin e Drenit?':
                 'Fletët përputhen: Dreni ka lënë një shënim nga takimi i tyre i fundit. Turi e fut në dosje.'}
                {phone.stage==='complete' && (phoneSaved===true?' Shënimi u ruajt në këtë pajisje.':phoneSaved===false?' Shënimi nuk mundi të ruhej.':'')}
              </p>
              {phone.stage==='briefing'&&<button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>setPhone(old=>stepSilentPhonePreview(old,{type:'accept'},friend,phoneStop))}>Gjej zarfin</button>}
              {phone.stage==='review'&&<>
                <button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>{setPhoneHint(phone.clue!=='recording');setPhone(old=>stepSilentPhonePreview(old,{type:'match',order:'time-place'},friend,phoneStop));}}>Ora, pastaj vendi</button>
                <button style={{pointerEvents:'auto',minHeight:44}} onClick={()=>{setPhoneHint(phone.clue!=='postcard');setPhone(old=>stepSilentPhonePreview(old,{type:'match',order:'place-time'},friend,phoneStop));}}>Vendi, pastaj ora</button>
                {phoneHint&&<p role="status">{phone.clue==='recording'?'Kontrollo transkriptin: ora përmendej e para.':'Kontrollo kartolinën: vendi ishte i pari.'}</p>}
              </>}
            </section>}
            {view.economy.robbery && <section className="tsc-objective" aria-label="Bank job">
              <strong>{objective.title}</strong><span>{objective.detail}</span>
            </section>}
            {mission && objective.training && view.state.phase !== 'finished' ? <section className="tsc-objective tsc-training" aria-label="First shift controls" role="status">
              <span>FIRST SHIFT · CONTROLS</span>
              <strong>{objective.title}</strong><span>{objective.detail}</span>
            </section> : mission && <section className="tsc-objective">
              <MissionReadout label="Current mission" eyebrow={mission.title}
                title={view.state.phase === 'finished' ? view.state.message : objective.title}
                detail={objective.detail}
                remaining={Math.max(0, mission.time * difficultyOf(view.state.difficulty).time - missionElapsed(view.state))}
                progress={objective.progress ?? p.index / Math.max(1, mission.stops.length)}
                meta={[`Stage ${objective.stage ?? Math.min(p.index + 1, mission.stops.length)} / ${objective.stages ?? mission.stops.length}`,
                  ...(objective.integrity !== undefined ? [`Condition ${Math.ceil(objective.integrity)}%`] : []),
                  ...(view.state.objectiveRemaining !== undefined && mission.type === 'combat' ? [`${view.state.objectiveRemaining} opponents`] : []),
                  ...(objective.remaining !== undefined ? [`${objective.phase === 'recover' ? 'Recover in' : 'Hold'} ${Math.ceil(objective.remaining)}s`] : [])]}/>
            </section>}
            {!mission&&!storyPreview&&!view.paused&&!view.economy.robbery&&dispatchTask&&
              view.destination?.id===dispatchTask.followStopId&&
              <DispatchStatus task={dispatchTask} riding={driving||riding||flying} player={p} route={view.route}
                hint={arrival?.id===dispatchTask.followStopId?arrival.hint:undefined}
                exitBlocked={context?.kind==='exit'&&!context.enabled}
                ready={context?.enabled&&context.targetId===dispatchTask.followStopId}/>}
            {!mission&&!storyPreview&&!view.paused&&!view.economy.robbery&&board?.receipt&&
              !board.active&&view.state.elapsed<board.receipt.until&&p.health>0&&!p.arrest&&
              <DispatchResult receipt={board.receipt} onNext={()=>open('journal')}/>}
            {!mission&&!storyPreview&&!view.paused&&marketTask?.point&&view.destination?.id===marketTask.followStopId&&
              marketTask.phase!=='pickup'&&<section className="tsc-objective" aria-label="Dërgesë te Lana" role="status">
              <strong>{marketTask.phase==='park'?(driving?'Parko dhe dil nga makina':'Gjej një makinë'):'Dorëzo porosinë në këmbë'}</strong>
              <span>{Math.round(Math.hypot(p.x-marketTask.point.x,p.z-marketTask.point.z))} m deri te pika</span>
            </section>}
            {march && runtime.current && (participating || !trackingJob) &&
              <MarchBanner key={march.serial} game={runtime.current} march={march}
                hall={entrance && runtime.current.canVisit ? {name:entrance.name, enter:enterFromStreet} :
                  shopDoor ? {name:shopDoor.name||'Dyqan',enter:enterShop,shop:true} : undefined}/>}
            {shopDoor && !march && (
              <button type="button" className="tsc-club-entry" {...menuClickAction(enterShop)}>
                <LayoutGrid size={18} aria-hidden="true"/><span>Hyr · {shopDoor.name||'Dyqan'}</span>
              </button>
            )}
            {entrance && !march && runtime.current?.canVisit && (
              <button type="button" className="tsc-club-entry" {...menuClickAction(enterFromStreet)}>
                <LayoutGrid size={18} aria-hidden="true"/><span>{entrance.outdoor && p
                  ? 'Play ' + entrance.games[entranceStation(entrance,p)].name
                  : 'Enter ' + entrance.name}</span>
              </button>
            )}
            {notice && <p className="tsc-notice" role="status">{notice}</p>}
            {view.civicDialogue&&!view.officerNotice&&!gearDisabled&&<p className="tsc-civic-dialogue" role="status"
              aria-label="Fictional character dialogue"><strong>{view.civicDialogue.speaker}: </strong>{view.civicDialogue.text}</p>}
            {view.officerNotice&&!view.paused&&<p className="tsc-civic-dialogue" role="status"
              aria-label="Fictional officer announcement"><strong>{view.officerNotice.speaker}: </strong>{view.officerNotice.text}</p>}
          </div>
          {(driving||riding) && <output className="tsc-speedometer" aria-label="Vehicle speed"><strong>{Math.round(Math.abs(p.speed)*3.6)}</strong><span>km/h</span><small>{p.speed<-.5?'R':Math.abs(p.speed)<.5?'N':'D'}</small></output>}
          <nav className="tsc-tools" aria-label="Camera controls">
            {!riding&&<button type="button" aria-keyshortcuts="N" aria-label={flying?'Change aircraft camera view':driving?'Change driving camera view':'Change walking camera view'} {...menuClickAction(()=>runtime.current?.cycleCamera())}>
              {driving?<CameraIcon size={18} aria-hidden="true"/>:'CAMERA · '}{cameraViewLabel(flying?runtime.current?.simulation.flight.view||'pilot':driving?view.settings.drivingView:view.settings.walkingView)}
            </button>}
          </nav>
          {flying&&aircraft&&runtime.current&&<FlightInstruments aircraft={aircraft} lock={runtime.current.simulation.flight.lock}/>}
          {driving && <RadioControls radio={view.radio} onAction={action=>runtime.current?.radioAction(action)}
            onVolume={value=>runtime.current?.setRadioVolume(value)}/>}
          {!participating&&!driving&&!flying&&!riding&&<AccessEquipmentControls actions={view.actions} onAction={id=>{runtime.current?.action(id);}}/>}
          {participating?.escorted ? null : carried && runtime.current ?
            <MarchGear game={runtime.current} march={carried} street={!participating}/> :
            !storyPreview && view.playerWeaponsBlocked ? !gearDisabled && !club && !driving && !flying && !riding && (view.kitAvailable || status) &&
              <div className="ts-weapon-switcher ts-weapon-quickhud tsc-carried-gear">
                <section className="tsc-carried-panel" aria-label="Street gear">
                  {status && <strong key={status.key} className="tsc-carried-count tsc-action-status" role="progressbar"
                    aria-label={status.label} aria-valuenow={Math.floor(status.fraction*100)}>
                    {status.label}<i aria-hidden="true" style={{transform:'scaleX('+status.fraction+')'}}/>
                  </strong>}
                  {view.kitAvailable && <div className="ts-weapon-rail">
                    <button type="button" aria-label="Use Revolucion gear" aria-keyshortcuts="Q H"
                      {...touchAction(()=>runtime.current?.toggleStreetKit())} className="ts-weapon-all tsc-switch-kit">
                      <span aria-hidden="true">⇄</span><small>Gear</small>
                    </button>
                  </div>}
                </section>
              </div> :
            !driving && !flying && !riding && !club && <CarriedWeaponHud quickSwap={!storyPreview}
            status={status} slots={p.carriedSlots || []} active={p.weapon || ''}
            disabled={gearDisabled}
            onStreetKit={!storyPreview && view.kitAvailable ? ()=>runtime.current?.toggleStreetKit() : undefined}
            items={Object.entries(storyPreview ? p.inventory : careerGear(p.inventory)).flatMap(([id, ammo]) => {
              const w = WEAPON_BY_ID.get(id);
              return w && id!=='fpsGunAttack' && w.category!=='equipment' ? [{id, label: w.label, icon:({punch:'✊',egg:'🥚',tomato:'🍅'} as Record<string,string>)[id], category:w.category, thumbnail: `/assets/tirana-streets/weapon-thumbnails/${id}.webp`,
                ammo: w.category === 'melee' ? undefined : ammo.ammo, reserve: ammo.reserve}] : [];
            })}
            onSelect={id => runtime.current?.action(`equip:${id}`) ?? false}
            onAssign={(index,id)=>runtime.current?.carryWeapon(index,id)??false}
          />}
          <MovementStick fastInput steering={driving&&!riding&&!flying} className={driving&&!riding&&!flying?"tsc-stick tsc-steering-wheel":"tsc-stick"}
            label={riding ? 'Drejto jet ski: përpara ose mbrapa me levën' : flying ? 'Aircraft steering and throttle' : driving ? 'Steer left or right' : 'Movement joystick'}
            disabled={view.paused || !view.ready || !!failure}
            deadzone={view.settings.joystickDeadzone}
            claim={(id,x,y)=>runtime.current?.input.pointerDown(id,'move',x,y) ?? false}
            release={id=>runtime.current?.input.pointerUp(id)}
            move={(x,y)=>{if(runtime.current){runtime.current.input.touch.x=x;runtime.current.input.touch.y=y;}}}>
            {!driving && !flying && !riding && <button className="ts-joystick-sprint" aria-label="Toggle sprint" aria-pressed={view.body.sprint}
              {...touchAction(()=>{runtime.current?.action('sprint');})}>SPRINT {view.body.sprint?'ON':'OFF'}</button>}
            {flying&&<small className="tsc-flight-stick-hint">STEER · {aircraft?.kind==='jet'?'THROTTLE':'FORWARD / BACK'}</small>}
          </MovementStick>
          {p.arrest && p.arrest.phase!=='pursuit' && <div className={'tsc-custody tsc-custody-'+p.arrest.phase} role="status">
            <strong>{view.body.notice}</strong><span>{p.arrest.phase==='spray'?'Mund të lëvizësh ose të përdorësh grushtin dhe shkelmin':p.arrest.destination?.name??'Rajoni i zonës'}</span>
            <progress aria-label="Arrest sequence" max="5" value={['spray','down','backup','escort','transport'].indexOf(p.arrest.phase)+1}/>
          </div>}
          {p.arrest?.phase==='pursuit' && p.arrest.reason==='unarmed' && !driving && !flying
            ? <div className="tsc-context-action">{actionButton('surrender','context')}</div>
            : context && <div className="tsc-context-action">{actionButton('interact','context')}</div>}
          <div className="tsc-actions" aria-label={riding?'Kontrollet e jet ski':driving?'Driving pedals':flying?'Flight controls':'Combat and movement controls'}>
            {riding ? <button className="tsc-slot-jump" {...pointer('brake')}>FRENO</button> : flying ? (
              aircraft&&runtime.current&&<FlightControls aircraft={aircraft} lock={runtime.current.simulation.flight.lock}
                held={pointer} onAssist={action=>runtime.current?.simulation.flight.assist(action)}
                onLock={()=>runtime.current?.action('flight-lock')}/>
            ) : driving ? (
              <DrivingPedals held={pointer}/>
            ) : participating?.escorted ? null : (
              <>
                {participating && runtime.current ? <MarchControls key={participating.serial} game={runtime.current} march={participating}/> : streetBag ? null : <>
                  {actionButton(p.weapon && p.weapon!=='punch' ? 'aim' : 'guard', 'aim')}
                  {actionButton(p.weapon && p.weapon!=='punch' ? 'reload' : 'kick', 'secondary')}
                </>}
                {actionButton(rest?.id ?? 'jump', 'jump')}
                {carried ? <MarchPrimary march={carried} pointer={pointer}/> : primary && (
                  <button
                    className="tsc-slot-primary"
                    aria-label={primary.label}
                    aria-disabled={!primary.enabled}
                    data-action={primary.id}
                    data-enabled={primary.enabled}
                    {...pointer('fire', primary.enabled)}
                  >
                    {primary.id==='punch' ? <Hand aria-hidden="true" className="tsc-action-icon"/> : <Crosshair aria-hidden="true" className="tsc-action-icon"/>}
                    <span>{primary.label}</span>
                    {!status&&<small>{primary.enabled ? 'hold + drag' : primary.disabledReason}</small>}
                  </button>
                )}
                {actionButton('crouch', 'crouch')}

                {!participating && actionButton(view.actions.some(a=>a.id==='detonate'&&a.visible)?'detonate':view.actions.some(a=>a.id==='vault'&&a.visible)?'vault':'holster', 'vault')}
              </>
            )}
          </div>
          <footer>
            {!driving && !flying && <meter min={0} max={100} value={participating?.stamina ?? view.body.stamina} aria-label="Stamina"/>}
            {view.settings.showPerformance ? <output className="tsc-performance" aria-label="Performance statistics" style={view.metrics.benchmark?{whiteSpace:"normal"}:undefined}>~{view.fps} FPS · p95 {view.metrics.p95} ms{view.metrics.gpuMs != null && ` · GPU ${view.metrics.gpuMs.toFixed(1)} ms`} · {view.metrics.drawCalls} draws · {Math.round(view.metrics.triangles/1000)}k tris{view.metrics.benchmark && <><br/>{view.metrics.benchmark.phase==="progress"?`60s test: ${view.metrics.benchmark.seconds}/60s`:<>{(view.metrics.benchmark.durationMs/1000).toFixed(1)}s render avg {view.metrics.benchmark.fps.toFixed(2)} FPS · {view.metrics.benchmark.samples} intervals<br/>p50/p95/p99 {view.metrics.benchmark.p50.toFixed(2)}/{view.metrics.benchmark.p95.toFixed(2)}/{view.metrics.benchmark.p99.toFixed(2)} ms · max {view.metrics.benchmark.longestMs.toFixed(2)} ms<br/>Slow intervals &gt;16.67 ms: {view.metrics.benchmark.overBudget}{view.metrics.benchmark.callbackHz!==undefined&&` · rAF ${view.metrics.benchmark.callbackHz.toFixed(2)} Hz`}</>}</>}</output> : flying ? `${aircraft?.kind === 'jet' ? 'Fighter jet' : 'Helicopter'} · ${Math.round(aircraft?.y || 0)} m · ${Math.round(p.speed * 3.6)} km/h` : driving
              ? `Steer: ${view.settings.leftHanded?'right':'left'} stick · Pedals: ${view.settings.leftHanded?'left':'right'}`
              : `Move: ${view.settings.leftHanded?'right':'left'} stick · Look: drag the view`}
            {storyPreview && !carried && !driving && !flying && p.weapon && (
              <small>
                {WEAPON_BY_ID.get(p.weapon)?.label} ·{' '}
                {p.inventory[p.weapon]?.ammo || 0}/
                {p.inventory[p.weapon]?.reserve || 0}
              </small>
            )}
          </footer>
        </>
      )}
      {panel && !failure && !club && !business && connections!=='open' && (
        <dialog
          ref={modal}
          className={`tsc-dialog${panel === 'journal' && !recovery && !storyPreview ? ' tsc-phone-dialog' : ''}`}
          aria-label={
            recovery ? 'Career mission recovery' :
            panel === 'journal'
              ? (storyPreview ? 'Career journal' : 'Tirana game phone')
              : panel === 'arsenal'
                ? 'Street arsenal'
                : panel === 'economy'
                  ? 'City property and banking'
                : 'Tirana city map'
          }
          onCancel={(e) => {
            e.preventDefault();
            resume();
          }}
        >
          {panel==='journal' && !recovery && !storyPreview && <div className="tsc-phone-status" aria-hidden="true"><span>TPG · GAME PHONE</span><i/><span>● ▰</span></div>}
          <header>
            <h2 tabIndex={panel==='journal' && !recovery && !storyPreview ? -1 : undefined}>
              {recovery ? 'Mission ended' : panel === 'journal'
                ? (storyPreview ? 'Your name in Tirana' : journalPage==='live' ? 'Tirana Live' : journalPage==='home' ? 'Tirana 27' : journalPage==='jobs' ? 'Jobs & progress' : journalPage==='settings' ? 'Settings' : 'Operations')
                : panel === 'arsenal'
                  ? 'Arben · Arsenal'
                  : panel === 'economy'
                    ? 'City services'
                  : 'Tirana city map'}
            </h2>
            {!recovery && <button
              disabled={!view?.ready || view.state.phase === 'finished'}
              onClick={resume}
            >
              RESUME
            </button>}
          </header>
          {recovery ? (
            <section className="tsc-recovery" aria-label="Mission result">
              <small>{recovery.title}</small>
              <p role="status">{view?.state.message || 'This run has ended.'}</p>
              <div className="tsc-recovery-actions">
                {canRetryCheckpoint && <button type="button" className="tsc-primary" onClick={() => {
                  if (runtime.current?.retry()) {
                    setJournalPage('jobs');
                    setPanel(null);
                  }
                }}>RETRY CHECKPOINT</button>}
                <button type="button" onClick={() => {
                  runtime.current?.explore();
                  setJournalPage('jobs');
                  setPanel(null);
                }}>RETURN TO FREE ROAM</button>
              </div>
            </section>
          ) : !view?.ready || !objective ? (
            <p role="status">{loading}…</p>
          ) : (
            view &&
            p && (
              <>
                {storyPreview && panel==='journal' ? (
                  <section className="tsc-briefing" aria-label="Rikthimi, preview">
                    <strong>{phone?'TELEFONI I HESHTUR':friend?'MIKU I ZHDUKUR':'RIKTHIMI'} · STORY PREVIEW</strong>
                    <p>Progresi ruhet veçmas. Punët e Career, dyqanet dhe portofoli nuk janë pjesë e këtij versioni.</p>
                    <button onClick={onExit}>KTHEHU NË LOBBY</button>
                  </section>
                ) : panel === 'journal' ? (
                  <>
                    <div className="tsc-phone-app" key={journalPage}>
                    {journalPage === 'home' && <nav className="tsc-journal-tabs tsc-phone-grid" aria-label="Career menu">
                      <button className="tl-launch" onClick={()=>setJournalPage('live')}><RadioTower aria-hidden="true"/><span>TIRANA LIVE</span></button>
                      <button className="tl-connect" onClick={connect}><MessagesSquare aria-hidden="true"/><span>CONNECTIONS</span></button>
                      <button onClick={() => setJournalPage('jobs')}><BriefcaseBusiness aria-hidden="true"/><span>JOBS & PROGRESS</span></button>
                      <button onClick={() => setJournalPage('operations')}><LayoutGrid aria-hidden="true"/><span>OPERATIONS</span></button>
                      <button onClick={() => setJournalPage('settings')}><SettingsIcon aria-hidden="true"/><span>SETTINGS</span></button>
                    </nav>}
                    {journalPage==='live' && runtime.current && <CityAppBoundary name="Tirana Live" inline onBack={resume}>
                      <TiranaLive game={runtime.current} onResume={resume} march={view.march} onEnter={v=>{setPanel(null);setClub({place:v,index:entranceStation(v,view.state.players.local)});}} onConnect={connect}/>
                    </CityAppBoundary>}
                    {journalPage === 'settings' && <section aria-label="Graphics and performance">
                      <a href="/assets/tirana-streets/environment/tirana-clock-portal-credits.html" target="_blank" rel="noopener noreferrer">Tirana photo credits</a>
                      <h3>Graphics & performance</h3>
                      <FrameRateControl rates={storyPreview?undefined:CAREER_FRAME_RATES} value={view.settings.targetFps} onChange={targetFps => runtime.current?.setSettings({targetFps})}/>
                      <GraphicsControl value={view.settings.quality} resolved={runtime.current?.renderer.quality} onChange={quality=>runtime.current?.setSettings({quality})} />
                      {runtime.current&&(()=>{
                         const humans=runtime.current.renderer.humans;
                         const detail=humans.neutralDetailStatus;
                         const pair=humans.neutralDetailPairStatus;
                         const eligiblePair=!!neutralDetailPairPartner(view.settings.neutralDetailPreference)&&view.settings.quality==='high'&&browserNeutralDetailPairAllowed();
                         return <div className="ts-graphics-control"><label>Detailed civilian <select aria-label="Detailed civilian appearance" value={view.settings.neutralDetailPreference??''} disabled={detail.stage==='unavailable'} onChange={e=>runtime.current?.setSettings({neutralDetailPreference:e.target.value||null})}>
                           <option value="">Automatic selection</option>{NEUTRAL_DETAIL_PROFILES.map(profile=><option key={profile.identity} value={profile.identity}>{neutralProfileLabel(profile.identity)}</option>)}
                         </select></label>
                         {pair?<div role="status">{pair.map(p=><small key={p.profile} style={{display:'block'}}>{neutralProfileLabel(p.profile??'Automatic')}: {p.stage==='mounted'?'mounted, may be out of view':p.stage==='unpinned'?'waiting for an eligible civilian':p.stage==='waiting'?'model ready, waiting for a normal mount':neutralDetailStageText[p.stage]}</small>)}{view.paused&&<small style={{display:'block'}}>Resume play for civilian admission to continue.</small>}</div>:<>{detail.identity&&['loading','waiting','mounted','failed'].includes(detail.stage)&&<small style={{display:'block'}}>Current reserved profile: {neutralProfileLabel(detail.identity)}</small>}
                         <small role="status" style={{display:"block"}}>{detail.stage==='unpinned'&&view.settings.quality!=='high'?'Select manual High graphics to enable this optional model.':neutralDetailStageText[detail.stage]} {view.paused&&'Resume play for civilian admission to continue.'}</small></>}
                         <label style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>Two detailed civilians (next visit) <input aria-label="Two detailed civilians next visit" type="checkbox" checked={view.settings.neutralDetailPair} disabled={!eligiblePair&&!view.settings.neutralDetailPair} onChange={e=>runtime.current?.setSettings({neutralDetailPair:e.target.checked})}/></label>
                         {!eligiblePair&&<small style={{display:'block'}}>Two-profile mode requires an eligible formal profile, manual High, reported 8 GB memory and 6 CPU threads without data saver. Otherwise one profile stays available.{view.settings.neutralDetailPair&&' The saved pair choice is not active on this device or quality setting.'}</small>}
                         <small style={{display:"block",marginTop:4}}>{pair||detail.locked?'The current profile stays reserved; your selection applies on the next visit when device storage is available.':'Choose before resuming play; the selection can be changed until a profile is reserved.'} {pair?'This visit has two bounded ordinary civilian slots.':'One profile and one ordinary civilian per session by default.'} Turi is unchanged.{!view.storageOK&&' Device storage is unavailable; the next-visit choice may not be saved.'}</small></div>;
                       })()}
                       <div className="ts-graphics-control"><label>West Court cast (optional) <select aria-label="Peaceful civic cast" value={view.settings.peacefulCastPreference??''} onChange={e=>runtime.current?.setSettings({peacefulCastPreference:e.target.value||null})}>
                         <option value="">Automatic rotation</option>{WEST_COURT_CAST.map(p=><option value={p.id} key={p.id}>{p.label}</option>)}
                       </select></label>
                       <small style={{display:'block'}}>The fictional square cast appears automatically in calm solo free roam: 16 registered identities at fixed sites, streaming up to two or four nearby models, not during an active encounter. This separate selection applies only at West Court (Laguna). One guest or complete pair at a time, only in calm solo free roam. Selection applies after resuming play. Automatic rotation visits the existing groups before repeating; Andrea is a separate explicit choice at West Court only. Requires manual and resolved High, browser memory ≥8 GB, ≥6 CPU threads, and no data saver.</small>
                       <small role="status" style={{display:'block'}}>{view.settings.quality!=='high'?'Manual High is required.':runtime.current?.renderer.quality!=='high'?'Effective High is not active.':Number((navigator as Navigator & {deviceMemory?:number}).deviceMemory)>=8&&navigator.hardwareConcurrency>=6&&!(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData?'Device admission requirements met; appearance also requires a calm, clear site.':'Browser memory/CPU requirements or data saver prevent admission.'}</small>
                       </div>
                       <p>{view.fps} FPS · {view.metrics.p95} ms frame time (95th percentile)</p>
                      {!storyPreview&&view.metrics.startup?.readyMs!==undefined&&<small>Runtime load to ready: {(view.metrics.startup.readyMs/1000).toFixed(2)} s{view.metrics.startup.firstActiveDrawMs!==undefined&&` · First active draw CPU/driver: ${view.metrics.startup.firstActiveDrawMs.toFixed(1)} ms`}. GPU present time is not measured here.</small>}
                      <label>Blood traces <input type="checkbox" checked={view.settings.bloodEffects} onChange={e=>runtime.current?.setSettings({bloodEffects:e.target.checked})}/></label>
                      <label>Show performance <input type="checkbox" checked={view.settings.showPerformance} onChange={e=>runtime.current?.setSettings({showPerformance:e.target.checked})}/></label>
                      {!storyPreview&&<small>With 60 FPS selected, keep the game visible and active for one uninterrupted minute. Pause, resize, graphics changes or a lost context restart the measurement. The render rate measures completed-render spacing, not GPU-presented frames. Slow intervals are counted once each, not as missed refreshes. rAF reports observed callback frequency, not the device display refresh rate.</small>}
                    </section>}
                    {journalPage !== 'settings' && journalPage !== 'home' && journalPage !== 'live' && <>
                    {mission && <section className="tsc-briefing" aria-label="Mission briefing">
                      <small>CURRENT JOB · {mission.title}</small>
                      <h3>{objective.title}</h3>
                      <p>{objective.detail}</p>
                      {objective.optionalObjective && <p className="tsc-bonus">Optional: {objective.optionalObjective}</p>}
                      <progress aria-label="Job completion" max={1} value={objective.progress ?? p.index / Math.max(1, mission.stops.length)}/>
                      <button onClick={() => setPanel('map')}>SHOW ROUTE</button>
                    </section>}
                    <p>{journalPage==='operations'?'Use Revolucion gear on foot during district operations. Travel to each target with your existing vehicle.':'Walk, drive, fly and build your story. Jobs and district operations share one character, inventory and city.'}</p>
                    {journalPage==='jobs'&&board&&!mission&&!view.profile.active&&!view.economy.robbery&&
                      <DispatchBoard board={board} player={p} onSelect={choice=>{
                        if(!runtime.current?.dispatchAction(choice))return false;
                        if(choice!=='cancel')setPanel(null);
                        return true;
                      }}/>}
                    {journalPage==='jobs'&&board?.active&&mission&&<p>Courier route on hold. Returns in free roam.</p>}
                    {view.lastResult && <p role="status" className="tsc-result"><strong>{view.lastResult.title} complete.</strong> Progress saved. Continue from your current position or choose your next job.</p>}
                    <p>
                      <strong>
                        {view.profile.completed.length}/
                        {campaign.chapters.length} jobs & operations
                      </strong>{' '}
                      · {runtime.current?.wallet?.balanceTPG.toLocaleString() ?? '—'} TPG · {p.cash} local mission points
                    </p>
                    {journalPage==='jobs'&&<LegacyStoryHistory history={legacyHistory}/>}
                    {view.state.phase === 'finished' && (
                      <p role="status">
                        {view.state.message}
                        {p.finished && !p.failed
                          ? ' Completion saved. Replays do not pay a second reward.'
                          : ''}
                      </p>
                    )}
                    {view.profile.active && (
                      <>
                        <p>
                          Checkpoint:{' '}
                          {
                            campaign.chapters.find(
                              (m) => m.id === view.profile.active?.id
                            )?.title
                          }
                          . Continue from the latest saved stage, position and
                          loadout.
                        </p>
                        <button
                          onClick={() => {
                            if (runtime.current?.retry()) setPanel(null);
                          }}
                        >
                          RETRY CHECKPOINT
                        </button>
                      </>
                    )}
                    <button
                      className="tsc-primary"
                      onClick={() => {
                        runtime.current?.explore();
                        setPanel(null);
                      }}
                    >
                      {view.profile.active
                        ? 'END JOB & FREE ROAM'
                        : 'FREE ROAM'}
                    </button>
                    <label>
                      Difficulty{' '}
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value)}
                      >
                        <option value="easy">Explorer</option>
                        <option value="normal">Street</option>
                        <option value="hard">Veteran</option>
                      </select>
                    </label>
                    {!view.profile.active && <section aria-label="Available jobs">
                      <h3>{journalPage==='operations'?'District operations':'Next story jobs'}</h3>
                      <div className="tsc-chapters">
                        {campaign.chapters.filter(m=>!!m.operation===(journalPage==='operations')&&campaign.available(view.profile,m.id)&&!view.profile.completed.includes(m.id)).sort((a,b)=>Number(!!b.approach)-Number(!!a.approach)).slice(0,journalPage==='operations'?6:3).map(m=><button key={m.id} onClick={()=>start(m.id)}>
                          <strong>{m.title}</strong><span>{m.description}</span>
                          <small>${Math.round(m.reward*difficultyOf(difficulty).reward)} · {m.approach ? '3 stages · drive / secure / escape' : `${m.stops.length} stops`}</small>
                        </button>)}
                        {view.profile.completed.length===campaign.chapters.length&&<p>All jobs completed. Explore freely or replay a chapter below.</p>}
                      </div>
                    </section>}
                    {view.profile.active&&<p>Finish or end your current job to choose another.</p>}
                    <details><summary>All jobs & replays</summary>
                    <div className="tsc-chapters">
                      {campaign.chapters.filter(m=>!!m.operation===(journalPage==='operations')).map((m, i) => (
                        <button
                          key={m.id}
                          disabled={!!view.profile.active || !campaign.available(view.profile,m.id)}
                          onClick={() => start(m.id)}
                        >
                          <strong>
                            {i + 1}. {m.title}
                          </strong>
                          <small>
                            {!campaign.available(view.profile,m.id)
                              ? `Requires: ${(MISSION_REQUIREMENTS[m.id]||[]).map(id=>campaign.chapters.find(c=>c.id===id)?.title).join(' + ')}`
                              : view.profile.completed.includes(m.id)
                                ? `Completed${view.profile.records[m.id] ? ` · ${view.profile.records[m.id].grade.toUpperCase()}` : ''} · Replay without duplicate payout`
                                : `${m.type} · $${Math.round(m.reward * difficultyOf(difficulty).reward)} first completion`}
                          </small>
                          <span>{m.description}</span>
                        </button>
                      ))}
                    </div>
                    </details>
                    </>}
                    {journalPage === 'settings' && <details>
                      <summary>World sources & models</summary>
                      <TerrainCredit/>
                      <p>Map data © OpenStreetMap contributors · ODbL. Terrain: Mapzen; Europe terrain produced using Copernicus data and information funded by the European Union – EU-DEM layers; SRTM/GMTED2010 courtesy of USGS. Buildings: original Blender models informed by public photographs. The urban boundary and terrain are adapted for gameplay.</p>
                    </details>}
                    {journalPage === 'settings' && <section aria-label="Controls and comfort">
                      <h3>Controls & comfort</h3>
                      <p>Drag the view to look around. Double-tap the scenery to level the camera without changing direction.</p>
                      <p>Explore urban Tirana, from the center to Blloku, Ali Demi, Kinostudio and the western neighborhoods. Jobs, traffic and combat share this city.</p>
                      <p>
                        WASD / arrows · Mouse drag to look · F fire, use gear or punch · Space jump · X vault / climb
                        · C crouch · Shift sprint · V kick · B guard · E interact · Q switch Revolucion gear
                        · N camera · [ / ] radio station · M radio on/off · Esc pause.
                        Aircraft: steering stick controls direction and speed. UP climbs,
                        DOWN descends. Land and stop to exit.
                      </p>
                      <p>Outside active protests, use Bag to choose Battle Royale weapons. Press 1–3 to equip, H to draw or holster, Z to aim and R to reload. Entering a protest puts your weapon away until you leave.</p>
                      <p>Join Revolucion on foot from the street or Tirana Live. Use 1–6 for gear, F to use it, T to rally or push and G to guard. Leave to return to Career controls.</p>
                      <label>Control layout <select aria-label="Control layout" value={view.settings.leftHanded?'left':'standard'} onChange={e=>runtime.current?.setSettings({leftHanded:e.target.value==='left'})}>
                        <option value="standard">Move left · Actions right</option><option value="left">Move right · Actions left</option>
                      </select></label>
                      <button onClick={()=>runtime.current?.setSettings({...DEFAULT_SETTINGS})}>Reset settings</button>
                      {(
                        [
                          'fov',
                          'sensitivity',
                          'aimSensitivity',
                          'joystickDeadzone',
                          'buttonSize',
                          'opacity',
                          'shake',
                          'volume'
                        ] as const
                      ).map((key) => {
                        const names = {
                          fov: 'Field of view',
                          sensitivity: 'Look sensitivity',
                          aimSensitivity: 'Aim sensitivity',
                          joystickDeadzone: 'Joystick dead zone',
                          headBob: 'Head bob',
                          shake: 'Camera shake',
                          buttonSize: 'Button size',
                          opacity: 'Control opacity',
                          volume: 'Sound volume'
                        };
                        const bounds = {
                          fov: [60, 90, 1],
                          sensitivity: [0.4, 2, 0.1],
                          aimSensitivity: [0.2, 1.2, 0.05],
                          joystickDeadzone: [0, 0.25, 0.01],
                          headBob: [0, 1, 0.1],
                          shake: [0, 1, 0.1],
                          buttonSize: [48, 64, 2],
                          opacity: [0.3, 1, 0.05],
                          volume: [0, 1, 0.1]
                        }[key];
                        return (
                          <label key={key}>
                            <span>{names[key]} <output>{key === 'buttonSize' ? `${view.settings[key]} px` : key === 'fov' ? `${view.settings[key]}°` : view.settings[key].toFixed(2)}</output></span>
                            <input
                              aria-label={names[key]}
                              type="range"
                              min={bounds[0]}
                              max={bounds[1]}
                              step={bounds[2]}
                              value={view.settings[key]}
                              onChange={(e) =>
                                runtime.current?.setSettings({
                                  [key]: Number(e.target.value)
                                })
                              }
                            />
                          </label>
                        );
                      })}
                      <label>
                        Light aim assist
                        <input
                          type="checkbox"
                          checked={view.settings.aimAssist}
                          onChange={(e) =>
                            runtime.current?.setSettings({
                              aimAssist: e.target.checked
                            })
                          }
                        />
                      </label>
                    </section>}
                    </div>
                    <nav className="tsc-phone-nav" aria-label="Phone navigation">
                      <button type="button" aria-label="Back to phone home" disabled={journalPage==='home'} onClick={()=>setJournalPage('home')}><ChevronLeft aria-hidden="true"/></button>
                      <button type="button" aria-label="Phone home" onClick={()=>setJournalPage('home')}><span className="tsc-phone-home-glyph" aria-hidden="true"/></button>
                      <button type="button" aria-label="Close game phone" disabled={!view.ready || view.state.phase === 'finished'} onClick={resume}><Smartphone aria-hidden="true"/></button>
                    </nav>
                  </>
                ) : !storyPreview && panel === 'arsenal' ? (
                  <StreetArsenal
                    player={p}
                    state={view.state}
                    onAction={(a) => runtime.current?.action(a)}
                    owner={runtime.current?.owner}
                    onOwned={(ids,accountId) => runtime.current?.grantWeapons(ids,accountId)}
                    onPack={(pack,accountId) => runtime.current?.receivePack(pack,accountId) ?? false}
                    canSave={view.storageOK&&!view.profile.active&&view.state.missionId===FREE_ROAM.id}
                  />
                ) : !storyPreview && panel === 'economy' ? (
                  <PropertyBankPanel game={runtime.current} economy={view.economy}
                    onAction={(action,id,amount,weapon) => runtime.current?.economyAction(action,id,amount,weapon) || false}
                    onWallet={() => runtime.current?.openWallet()} onClose={resume}/>
                ) : (
                  <CityMap
                    player={p}
                    state={view.state}
                    route={view.route}
                    large
                    destination={view.destination}
                    onDestination={storyRouteLocked?undefined:(place,followStopId) => runtime.current?.setDestination(place,followStopId)}
                    routeNotice={view.routeNotice}
                    jobs={storyPreview?[]:campaign.chapters.map(m => ({id:m.id,name:m.title,detail:m.description,available:campaign.available(view.profile,m.id),completed:view.profile.completed.includes(m.id),active:view.state.phase!=='finished'&&m.id===view.state.missionId,point:m.stops[0]}))}
                    onStartJob={start}
                    task={mission
                      ? {name:objective.title,detail:objective.detail,point:target}
                      : storyPreview ? undefined : runtime.current?.simulation.civicWalkTask()}
                    extraTasks={!mission&&!storyPreview?[dispatchTask,marketTask,skiTask].filter((v):v is NonNullable<typeof v>=>!!v):undefined}
                  />
                )}
                {!view.storageOK && (
                  <p role="alert">
                    Device storage unavailable. Progress is session-only.
                  </p>
                )}
                {!!view.assetErrors.length && (
                  <details>
                    <summary>
                      Asset problems ({view.assetErrors.length})
                    </summary>
                    {view.assetErrors.map((s, i) => (
                      <p key={i}>{s}</p>
                    ))}
                  </details>
                )}
              </>
            )
          )}
          <button onClick={onExit}>RETURN TO LOBBY</button>
        </dialog>
      )}
    </main>
  );
}


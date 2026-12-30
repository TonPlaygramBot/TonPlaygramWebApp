import {useCallback, useEffect, useRef, useState, type PointerEvent} from 'react';
import {LayoutGrid, Megaphone, Navigation, Shield} from 'lucide-react';
import {touchAction} from '../../touchActions';
import {careerItems as items, careerSwapOrder as swapOrder} from '../../revolucion/arcadeItems';
import {captureCityPointer} from '../../captureCityPointer';
import {menuClickAction} from '../../menuClickAction';
import type {StreetCareerRuntime, StreetView} from '../StreetCareerRuntime';
import type {useStreetButtons} from '../useStreetButtons';
import './marchHud.css';

type March = NonNullable<StreetView['march']>;
type Props = {game: StreetCareerRuntime; march: March};
type Command = 'action' | 'guard';
type Contact = PointerEvent<HTMLButtonElement>;

export function MarchBanner({game, march, hall}: Props & {hall?:{name:string;enter:()=>void;shop?:boolean}}) {
  const [failed, setFailed] = useState(false);
  const {joined, name, loading, canJoin, phase, target, targetDistance} = march;
  const title = phase === 'gathering' ? 'Gathering' : phase === 'recovery' ? 'Recovery' : 'Revolucion';
  const result = game.profile.city.results?.find(r=>r?.serial===march.serial) ?? game.profile.city.last;
  const settled = result?.serial===march.serial && phase==='recovery';
  const hint = settled ? result.owner==='marchers' ? 'The march took the square' : 'The crowd dispersed' :
    loading ? 'Preparing the crowd…' : march.hint ||
    (joined ? march.near ? 'Tap Rally' : 'Reach the rally point' :
      phase==='recovery' ? 'Traffic is returning' : phase==='gathering' ? 'Crowd forming' :
      canJoin ? 'Join on foot or pass by' : 'Approach on foot');
  return <section aria-label="Revolucion" className="tsc-march">
    <div>
      <strong>{title} · {name}{joined && march.rounds>0 && ' · ×'+march.rounds}</strong>
      <span>{!joined && Math.ceil(march.distance) + ' m · '}{failed && canJoin && !joined ?
        'Event unavailable. Try again.' : hint}</span>
      {joined && march.protection && <div className="tsc-protection" aria-label="Pajisjet mbrojtëse">
        <span data-equipped={march.protection.mask==='✓'}>Maskë {march.protection.mask}</span>
        <span data-equipped={march.protection.goggles==='✓'}>Syze {march.protection.goggles}</span>
        <span data-equipped={march.protection.gloves==='✓'}>Dorashka {march.protection.gloves}</span>
      </div>}
      {joined && <progress aria-label="Rally progress" max={1} value={march.progress ?? 0}/>}
    </div>
    {!joined && hall &&
      <button type="button" aria-label={(hall.shop?"Hyr · ":"Enter ")+hall.name} title={hall.name} {...menuClickAction(hall.enter)}>
        <LayoutGrid size={15} aria-hidden="true"/>{hall.shop?'Hyr':'Club'}
      </button>}
    {joined && !march.escorted && target && !march.near &&
      <button type="button" aria-label="Route to rally point" {...menuClickAction(()=>game.setDestination(target))}>
        <Navigation size={14} aria-hidden="true"/>
        {targetDistance != null && <span>{Math.ceil(targetDistance)} m</span>}
      </button>}
    {joined ? <button type="button" aria-label="Leave Revolucion"
      {...menuClickAction(()=>game.leaveDistrict())}>Leave</button> :
      canJoin && !loading && <button type="button" className="tsc-march-join" aria-label="Join Revolucion"
        {...menuClickAction(()=>setFailed(!game.joinDistrict(march.serial)))}>Join</button>}
  </section>;
}

type Bag=Pick<March,'kit'|'ammo'|'busy'|'throwSeconds'>;
const count = (march:Bag, kind:March['kit']) => kind === 'pad' ? '∞' :
  (kind === 'staff' || kind === 'bat') ? (march.ammo[kind] ? '∞' : 'Merr') : march.ammo[kind];

// Reuse Career's quick rail and thumb layout. The event inventory belongs to
// the current simulation and is never sent to the Career loadout or wallet.
export function MarchGear({game, march, street=false}: {game:StreetCareerRuntime;march:Bag;street?:boolean}) {
  useEffect(()=>{
    const select=(e:KeyboardEvent)=>{
      const slot=/^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if (!slot || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey ||
          e.target instanceof Element && e.target.closest('input,textarea,select,dialog,[contenteditable=true]')) return;
      game.selectMarchKit(swapOrder[Number(slot[1])-1]);
      e.preventDefault();
    };
    window.addEventListener('keydown',select);
    return ()=>window.removeEventListener('keydown',select);
  },[game]);
  const ready = count(march, march.kit) !== 0;
  return <div className="ts-weapon-switcher ts-weapon-quickhud tsc-carried-gear">
    <section aria-label="Revolucion gear" className="tsc-carried-panel tsc-march-gear">
      <strong className="tsc-carried-count">
        {items[march.kit].title} · {count(march, march.kit)} · {march.throwSeconds ? `Lësho · ${march.throwSeconds}s` : march.busy ? 'In use' : ready ? 'Hold + drag' : 'Switch gear'}
      </strong>
      <div className="ts-weapon-rail" role="group" aria-label="Revolucion quick select">
        {street && <button type="button" aria-label="Return to Career gear" className="ts-weapon-all tsc-switch-kit"
          {...touchAction(()=>game.toggleStreetKit())}><span aria-hidden="true">⇄</span><small>Back</small></button>}
        {swapOrder.map((kind, i)=>{
          const {icon: Icon, title} = items[kind];
          const ammo = count(march, kind);
          return <button key={kind} type="button" data-kit={kind} aria-keyshortcuts={String(i+1)}
            title={title} aria-label={title+' · '+ammo} aria-pressed={march.kit===kind}
            {...touchAction(()=>game.selectMarchKit(kind))}>
            <Icon size={21}/>
            <span className="ts-weapon-slot-number" aria-hidden="true">{i+1}</span>
            <small className="ts-weapon-slot-ammo" aria-hidden="true">{ammo}</small>
          </button>;
        })}
      </div>
    </section>
  </div>;
}

export function MarchPrimary({march, pointer}: {march: Bag; pointer:ReturnType<typeof useStreetButtons>}) {
  const {icon: Icon, title} = items[march.kit];
  const ammo = count(march, march.kit);
  return <button type="button" data-action="march-fire" className="tsc-slot-primary"
    aria-label={'Use '+title+' · '+ammo} aria-keyshortcuts="F" {...pointer('fire')}
    onContextMenu={e=>e.preventDefault()}>
    <Icon size={21}/><small>{ammo}</small>
  </button>;
}

// Each gesture has its own owner. A keyboard release must not cancel a touch,
// and switching from Push to Rally must not replace a captured button.
export function MarchControls({game, march}: Props) {
  const held = useRef({action:new Set<string|number>(), guard:new Set<string|number>()});
  const [guard, setGuard] = useState(false);
  const change = useCallback((command:Command, id:string|number, down:boolean)=>{
    const sources = held.current[command], wasHeld = !!sources.size;
    if (down) sources.add(id);
    else sources.delete(id);
    if (!!sources.size === wasHeld) return;
    game.marchInput(command, !wasHeld);
    if (command==='guard') setGuard(!wasHeld);
  },[game]);
  useEffect(()=>{
    const reset = ()=>{
      for (const kind of ['action','guard'] as const) {
        if (held.current[kind].size) game.marchInput(kind, false);
        held.current[kind].clear();
      }
    };
    const keys = (e:KeyboardEvent)=>{
      const command = e.code==='KeyT' ? 'action' : e.code==='KeyG' ? 'guard' : undefined;
      if (e.type==='keyup') {
        if (command) change(command,e.code,false);
        return;
      }
      if (e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
          e.target instanceof Element && e.target.closest('input,textarea,select,dialog,[contenteditable=true]')) return;
      if (!command) return;
      change(command,e.code,true);
      e.preventDefault();
    };
    window.addEventListener('keydown',keys);
    window.addEventListener('keyup',keys);
    const blur = ()=>{reset();setGuard(false);};
    const hidden = ()=>{if(document.hidden) blur();};
    window.addEventListener('blur',blur);
    window.addEventListener('pagehide',blur);
    document.addEventListener('visibilitychange',hidden);
    return ()=>{
      window.removeEventListener('keydown',keys);
      window.removeEventListener('keyup',keys);
      window.removeEventListener('blur',blur);
      window.removeEventListener('pagehide',blur);
      document.removeEventListener('visibilitychange',hidden);
      reset();
    };
  },[game,change]);
  const bind = (command:Command)=>{
    const end = (e:Contact)=>change(command,e.pointerId,false);
    return {
      onPointerDown(e:Contact) {
        if (e.pointerType==='mouse' && e.button!==0) return;
        e.preventDefault();
        if (captureCityPointer(e.currentTarget,e.pointerId,endId=>change(command,endId,false)))
          change(command,e.pointerId,true);
      },
      onPointerUp:end, onPointerCancel:end, onLostPointerCapture:end,
      onClick(e:{detail:number}) {
        // A switch device cannot hold a captured pointer. A second
        // keyboard/assistive click releases its own guard only.
        if (e.detail!==0) return;
        if (command==='guard') change(command,'click',!held.current.guard.has('click'));
        else {
          change(command,'click',true);
          change(command,'click',false);
        }
      }
    };
  };
  const action = march.near ? 'Rally' : 'Push';
  return <>
    <button type="button" className="tsc-slot-aim" data-action="march-guard" aria-label="Guard"
      aria-keyshortcuts="G" title="Hold to guard · G" aria-pressed={guard} {...bind('guard')}>
      <Shield aria-hidden="true" className="tsc-action-icon"/><span>Guard</span>
    </button>
    <button type="button" className="tsc-slot-secondary" data-action="march-action" aria-label={action}
      aria-keyshortcuts="T" title={action+' · T'} {...bind('action')}>
      <Megaphone aria-hidden="true" className="tsc-action-icon"/><span>{action}</span>
    </button>
  </>;
}

import { useEffect, useId, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { ArrowLeftRight, Backpack, CircleDot, Flame, Footprints, Gem, Hand, Heart, Shield, PartyPopper, Trophy, X } from 'lucide-react';
import { touchAction } from '../touchActions';
import { captureCityPointer } from '../captureCityPointer';
import { arcadeCamera, chainWindow, kits, novaPulses, type Kit, type startArcade } from './arcade.mjs';
import { dragScale } from './SessionLook';
import { statusLabel } from './streetStatus.mjs';
import { PebbleIcon } from './PebbleIcon';
import './arcadeBar.css';

export const items = {
  pad: { title: 'Doreza', name: 'Foam pad', icon: Hand, key: 'Z' },
  chalk: { title: 'Guri', name: 'Chalk', icon: CircleDot, key: 'X' },
  ink: { title: 'Llastiqe', name: 'Llastiqe', icon: PebbleIcon, key: 'C' },
  bloom: { title: 'Kristali', name: 'Bloom', icon: Gem, key: 'G' },
  nova: { title: 'Fishekzjarrë', name: 'Fishekzjarrë', icon: PartyPopper, key: 'Y' },
  flare: { title: 'Flaka', name: 'Flaka', icon: Flame, key: 'N' }
};
const swapOrder: Kit[] = ['chalk', 'ink', 'nova', 'flare', 'bloom', 'pad'];
export type ArcadeCommand =
  | { type: 'select'; kind: Kit | null }
  | { type: 'down' | 'up' | 'cancel' | 'guardOn' | 'guardOff' | 'dodge' }
  | { type: 'aim'; x: number; y: number };
type Send = (command: ArcadeCommand) => void;

// The HUD refreshes less often than the simulation. Never expose mutable
// action or inventory references to React while a gesture is in progress.
export function arcadeHUD(s: {elapsed?: number; session?: {camera: {zoom: number}} | null; duel?: ReturnType<typeof startArcade> | null; stagger?: number; slip?: {age: number}}) {
  const d = s.duel;
  if (!d) return null;
  const p = d.player, a = p.action;
  // A HUD refresh can span several simulation steps. A confirmed contact
  // briefly takes priority over the current gaze, even if the camera moved.
  const e = d.last, now = s.elapsed ?? 0;
  const contact = e && e.author === -1 && e.material && now-e.time < .4 && e.result !== 'interrupted'
    ? e.result === 'blocked' ? 'block' : e.result === 'hit' ? 'tag' : 'surface' : '';
  const drop = d.drone && (d.drone.flight === 'falling' || now - d.drone.landedAt < .8);
  const slipping = s.slip && s.slip.age >= 0 && s.slip.age < 1.1;
  return {
    zoom: s.session?.camera.zoom ?? 1,
    contact,
    focus: p.selected && d.drone && s.session
      ? (contact && e && statusLabel(s,e)) || (drop && statusLabel(s,{drone:true})) || statusLabel(s,arcadeCamera(s).center)
      : '',
    selected: p.selected, ammo: { ...p.ammo },
    action: a && { phase: a.phase, charge: a.charge, age: a.age, wind: a.wind, active: a.active,
      follow: a.follow, recovery: a.recovery, pulses: a.pulses ?? 0 },
    guard: p.guard, stun: p.stun, fall: p.fall, health: Math.ceil(p.health), armor: Math.ceil(p.armor),
    recovering: !!(p.rest || p.dash || s.stagger || slipping),
    tired: !!p.selected && p.stamina < kits[p.selected].cost,
    canDodge: !p.cooldown && p.stamina >= 18,
    message: d.messageTime > 0 ? d.message : '', score: d.score,
    chain: d.chain, chainTime: d.chainTime, bestChain: d.bestChain
  };
}
type View = NonNullable<ReturnType<typeof arcadeHUD>>;

function count(view: View, kind: Kit) {
  return kind === 'pad' ? '∞' : view.ammo[kind];
}

function Hold({ tag, send, disabled, active, steer = false, zoom = 1, children }: {
  tag: boolean; send: Send; disabled: boolean; active: boolean; steer?: boolean; zoom?: number; children: ReactNode;
}) {
  const owner = useRef<{ id: number; x: number; y: number; target: HTMLButtonElement; steer: boolean } | null>(null);
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    const cancel = () => {
      const p = owner.current;
      if (!p) return;
      owner.current = null;
      try {
        if (p.target.hasPointerCapture?.(p.id)) p.target.releasePointerCapture(p.id);
      } catch { /* Already discarded by the WebView. */ }
      if (!p.steer) latest.current({ type: tag ? 'cancel' : 'guardOff' });
    };
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [tag]);

  function release(e: PointerEvent<HTMLButtonElement>) {
    const p = owner.current;
    if (p?.id !== e.pointerId) return;
    owner.current = null;
    if (!p.steer) send({ type: !tag ? 'guardOff' : e.type === 'pointerup' ? 'up' : 'cancel' });
  }
  // Keep capture alive across the wind, follow and recovery snapshots.
  return <button type="button" className={tag ? 'rv-tag' : 'rv-tag-guard'}
    aria-label={tag ? 'Tag' : 'Guard'} aria-keyshortcuts={tag ? 'Enter' : 'R'} aria-disabled={disabled} data-active={active}
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (disabled || e.button !== 0 || owner.current) return;
      e.preventDefault();
      if (!captureCityPointer(e.currentTarget, e.pointerId, () => { owner.current = null; })) return;
      // A second drag can redirect a running Nova. Remember the gesture's
      // original role so only the first press sends the matching release.
      owner.current = { id: e.pointerId, x: e.clientX, y: e.clientY, target: e.currentTarget, steer };
      if (!steer) send({ type: tag ? 'down' : 'guardOn' });
    }}
    onPointerMove={e => {
      const p = owner.current;
      if (!tag || p?.id !== e.pointerId) return;
      const scale = dragScale(zoom);
      const x = (e.clientX - p.x) * scale, y = (p.y - e.clientY) * scale * .7;
      p.x = e.clientX;
      p.y = e.clientY;
      if (x || y) send({ type: 'aim', x, y });
    }}
    onPointerUp={release} onLostPointerCapture={release} onPointerCancel={release}
    onClick={e => {
      // Pointer clicks already dispatched both edges.
      if (disabled || steer || owner.current || e.detail) return;
      send({ type: tag ? 'down' : 'guardOn' });
      send({ type: tag ? 'up' : 'guardOff' });
    }}>{children}</button>;
}

function TagMeter({ view, simple }: { view: View, simple?:boolean }) {
  const a = view.action;
  const charging = a?.phase === 'wind' && view.selected === 'ink';
  const pulses = a && view.selected === 'nova' && a.phase !== 'recover' ? novaPulses - a.pulses : null;
  const rest = a && a.wind + a.active + a.follow + a.recovery - a.age;
  const recovering = a?.phase === 'recover';
  const progress = a ? charging ? a.charge : recovering ? 1 - (rest ?? 0) / a.recovery :
    a.phase === 'wind' ? a.age / a.wind : 1 : 0;
  const pct = Math.round(100 * Math.min(1, Math.max(0, progress || 0)));
  const text = view.fall > 0 ? 'Po ngrihesh' : view.stun > 0 ? 'I trullosur' :
    charging ? (simple?'Tërhiq ':'Charge ') + pct + '%' : recovering ? (simple?'Rikuperim ':'Recover ') + pct + '%' :
    pulses !== null ? (pulses ? 'Drejto' : 'Mbaroi') + ' · ' + pulses + '/' + novaPulses :
    view.guard > .1 ? 'Mbrojtje' : view.tired ? 'Pak energji' :
    !a && view.selected && !count(view, view.selected) ? 'Mbaroi · Ndërro pajisjen' : '';
  return <>
    <svg className="rv-tag-ring" aria-hidden="true" viewBox="-24 -24 48 48" fill="none" strokeWidth="2.5">
      <circle stroke="#190f19b3" r="18" strokeWidth="4" />
      <circle stroke="white" r="18" strokeWidth="1" />
      {a && <circle stroke="currentColor" r="18" transform="rotate(-90)" pathLength="100" strokeDasharray={pct + ' 100'} />}
      {pulses !== null && Array.from({length: novaPulses}, (_, i) =>
        <path key={i} transform={'rotate(' + (i * 360 / novaPulses) + ')'} d="M-2 -21h4"
          stroke={i < pulses ? 'currentColor' : '#190f19b3'} strokeLinecap="round" />)}
      {view.contact && <path data-contact={view.contact} strokeLinecap="round" strokeLinejoin="round"
        strokeWidth="2.55" stroke={view.contact === 'block' ? '#ffc763' : view.contact === 'tag' ? '#66ffe2' : '#fff'}
        d={view.contact === 'block' ? 'M-10 -7L0 -12L10 -7M-10 5Q-9 10 0 13Q9 10 10 5' :
          view.contact === 'tag' ? 'M7 7l3 3M-7 7l-3 3M7 -7l3 -3M-7 -7l-3 -3' : 'M-11 0h3M8 0h3'} />}
      <circle r="3.3" fill="currentColor" stroke="#190f19" strokeWidth="1.5" />
    </svg>
    {view.chain > 0 && view.chainTime > 0 && <div className="rv-tag-chain">
      <strong>Seri ×{view.chain}</strong>
      <span>{(Math.ceil(view.chainTime * 10) / 10).toFixed(1)} s</span>
      <i style={{ transform: 'scaleX(' + view.chainTime / chainWindow + ')' }} />
    </div>}
    {(text || view.message || view.focus) && <div className="rv-tag-feedback">
      {text && <span>{text}</span>}
      {(view.focus || view.message) && <span role="status">{view.focus || view.message}</span>}
    </div>}
  </>;
}

// Capture one picker finger. A tap opens the tray, or the same finger can
// slide from the backpack and release directly over an available item.
// The release position is authoritative even if no move reached this frame.
function useQuickPick(open: boolean, setOpen: (open: boolean) => void, select: (kind: Kit) => void) {
  const sheet = useRef<HTMLDivElement>(null);
  const owner = useRef<{id: number; x: number; y: number; target: HTMLButtonElement; moved: boolean} | null>(null);
  const [hover, setHover] = useState<Kit | null>(null);
  useEffect(() => {
    if (!open) { setHover(null); return; }
    const cancel = () => setOpen(false);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      const p = owner.current;
      owner.current = null;
      try {
        if (p?.target.hasPointerCapture?.(p.id)) p.target.releasePointerCapture(p.id);
      } catch { /* Already released by the WebView. */ }
    };
  }, [open, setOpen]);
  function at(e: PointerEvent<HTMLButtonElement>) {
    const p = owner.current!;
    if (Math.hypot(e.clientX-p.x, e.clientY-p.y) > 8) p.moved = true;
    const button = p.moved
      ? document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLButtonElement>('button[data-kit]')
      : p.target;
    return button && !button.disabled && sheet.current?.contains(button) ? button.dataset.kit as Kit : null;
  }
  function finish(e: PointerEvent<HTMLButtonElement>) {
    const p = owner.current;
    if (p?.id !== e.pointerId) return;
    const target = e.type === 'pointerup' ? at(e) : null;
    owner.current = null;
    setHover(null);
    if (target) select(target);
    else if (p.moved || e.type !== 'pointerup') setOpen(false);
  }
  const gesture = {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (owner.current || e.button !== 0 || e.currentTarget.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      if (open && !e.currentTarget.dataset.kit) return setOpen(false);
      if (!captureCityPointer(e.currentTarget, e.pointerId, () => {})) return;
      owner.current = { id:e.pointerId, target:e.currentTarget, x:e.clientX, y:e.clientY, moved:false };
      setOpen(true);
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      if (owner.current?.id === e.pointerId) setHover(at(e));
    },
    onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish
  };
  return { sheet, gesture, hover };
}

export function ArcadeBar({ view, story, send, children, camera, browsing, interrupted, onSheetChange, simple, fullDeck, setFullDeck }: {
  simple?: boolean; fullDeck?: boolean; setFullDeck?: (value: boolean) => void;
  view: View; story: boolean; send: Send; children?: ReactNode; camera?: string; browsing?: boolean;
  interrupted?: boolean; onSheetChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  // Clear the parent's picker state even if a district change unmounts us.
  useEffect(() => {
    if (!open || !onSheetChange) return;
    onSheetChange(true);
    return () => onSheetChange(false);
  }, [open, onSheetChange]);
  useEffect(() => {
    if (browsing || interrupted) setOpen(false);
  }, [browsing, interrupted]);
  const id = useId();
  const { selected } = view;
  // Track the last two confirmed picks. Rejected commands and temporary
  // selection loss must never replace the player's quick swap.
  const [recent, setRecent] = useState<Kit[]>([]);
  useEffect(() => {
    if (selected) setRecent(history => [selected, ...history.filter(k => k !== selected)].slice(0, 2));
  }, [selected]);
  const available = (k: Kit) => k !== selected && !!count(view, k);
  const swap = recent.find(available) ?? swapOrder.find(available);
  const SwapIcon = swap ? items[swap].icon : Backpack;
  const stopped = view.stun > 0 || view.fall > 0;
  const busy = stopped || !!view.action;
  const steer = selected === 'nova' && !stopped && !!view.action &&
    (view.action.phase === 'wind' || view.action.phase === 'active') && view.action.pulses < novaPulses;
  const Icon = selected ? items[selected].icon : Backpack;
  function select(kind: Kit | null) {
    send({ type: 'select', kind });
    setOpen(false);
  }
  const {sheet, gesture, hover} = useQuickPick(open, setOpen, select);
  useEffect(() => {
    if (!open) return;
    function shortcut(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (!e.repeat && /^Key[A-Z]$/.test(e.code)) {
        // Keep disabled states, counts and the active HUD snapshot on
        // the buttons, without registering new listeners on every frame.
        const key = e.code.slice(3);
        const button = sheet.current?.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="' + key + '"]');
        if (button) {
          e.preventDefault();
          button.click();
        }
      }
    }
    window.addEventListener('keydown', shortcut, true);
    return () => window.removeEventListener('keydown', shortcut, true);
  }, [open, sheet]);
  return <div className="rv-arcade" role="group" aria-label="Arcade kit"
    data-story={story} data-kit={selected ?? 'none'}>
    {selected && !open && !browsing && <>
      <TagMeter view={view} simple={simple} />
      <div className="rv-tag-stats">
        <span title="Health" role="img" aria-label={'Health ' + view.health}><Heart size={13} />{view.health}</span>
        <span title="Armor" role="img" aria-label={'Armor ' + view.armor}><Shield size={13} />{view.armor}</span>
        <span title="Tag score" role="img" aria-label={'Tag score ' + view.score}><img src="/assets/tirana-streets/revolucion/crest.svg" alt="" className="rv-crest" draggable={false} />{view.score}</span>
      </div>
      <div className="rv-tag-actions">
        {story && <>
          <Hold tag={false} send={send} disabled={stopped} active={view.guard > .1}><Shield size={18} />Guard</Hold>
          <button type="button" aria-keyshortcuts="Q" disabled={stopped || !view.canDodge}
            onClick={() => send({ type: 'dodge' })}><Footprints size={18} />Dodge</button>
        </>}
        <Hold key={selected+':'+camera} tag send={send} steer={steer} zoom={view.zoom}
          disabled={!steer && (busy || view.recovering || view.tired || !count(view, selected))} active={!!view.action}>
          <Icon size={21} /><strong>Vepro</strong>
          <span>{items[selected].title} · {count(view, selected)}</span>
        </Hold>
      </div>
    </>}
    {!story && !open && swap && (!simple || selected) && <button type="button" className="rv-swap" disabled={busy}
      aria-label={'Quick swap · ' + items[swap].title + ' · ' + count(view, swap)}
      title={'Quick swap · ' + items[swap].title}
      {...touchAction(() => select(swap), !busy)}>
      <SwapIcon size={22} aria-hidden="true"/><ArrowLeftRight size={13} aria-hidden="true"/>
    </button>}
    <button type="button" className="rv-kit-toggle" aria-label="Kit" aria-controls={open ? id : undefined}
      disabled={interrupted} aria-expanded={open} {...gesture}
      onContextMenu={e => e.preventDefault()} onClick={e => { if (!e.detail) setOpen(!open); }}>
      {open ? <X size={18} /> : <Backpack size={18} />}{simple ? 'Pajisje' : 'Kit'}
    </button>
    {open && <div ref={sheet} id={id} className="rv-kit-sheet" onClick={e => {
      if (e.target instanceof Element && e.target.closest('.rv-original button:enabled')) setOpen(false);
    }} role="group" aria-label={children ? 'Equipment' : 'Choose tag item'}>
      <header><strong>Pajisjet</strong>
        {view.bestChain > 0 && <span className="rv-kit-record"><Trophy size={14} />Rekord ×{view.bestChain}</span>}
        {selected && <button type="button" aria-keyshortcuts="T" onClick={() => select(null)} disabled={busy}>Lëre</button>}
        <button type="button" aria-label="Close kit" onClick={() => setOpen(false)}><X size={18} /></button>
      </header>
      <div>
        {(Object.keys(items) as Kit[]).map(kind => {
          const item = items[kind];
          const n = count(view, kind);
          return <button key={kind} type="button" data-kit={kind} disabled={busy || !n} aria-keyshortcuts={item.key}
            aria-pressed={kind === selected} aria-label={'Select ' + item.name + ' · ' + (kind === 'pad' ? 'unlimited' : n + ' left')}
            data-highlight={hover === kind} {...gesture} onClick={e => { if (!e.detail) select(kind); }}>
            <item.icon size={23} /><strong>{item.title}</strong><span>{n} <kbd>{item.key}</kbd></span>
          </button>;
        })}
      </div>
      {setFullDeck && <label className="rv-deck-option" lang="sq">
        <input type="checkbox" checked={!!fullDeck} onChange={e=>setFullDeck(e.target.checked)} />
        Të gjitha komandat
      </label>}
      {children && <details className="rv-archive">
        <summary>Art dhe koleksione</summary>
        <small>Llastiqet përdorin guralecë. Rrëshqit për të drejtuar {novaPulses} dritat e fishekzjarrëve.</small>
        {children}
      </details>}
    </div>}
  </div>;
}

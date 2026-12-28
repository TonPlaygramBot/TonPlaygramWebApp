import {Component, lazy, memo, Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Map as MapIcon} from 'lucide-react';
import type {Frame} from './renderer';
import type {Track} from './simulation.mjs';
import './racingAtlas.css';

const CityMap = memo(lazy(() => import('../tiranastreets/map/CityMap').then(m => ({default: m.CityMap}))));

class MapBoundary extends Component<{children: ReactNode}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() {
    return this.state.failed
      ? <p role="alert">City atlas unavailable. Close the map to continue racing.</p>
      : this.props.children;
  }
}

type AtlasProps = {track: Track; frame?: Frame; children?: ReactNode};

function AtlasDialog({track, frame, close}: AtlasProps & {close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  const me = frame?.racers.find(r => r.id === frame.playerId);
  const mode = frame?.openSprint ? 'sprint' : frame?.freeRoam ? 'roam' : 'circuit';
  const points = track.points;
  const route = useMemo(() => {
    if (mode === 'roam') return [];
    return mode === 'circuit' && points.length ? [...points, points[0]] : points;
  }, [points, mode]);
  // Kart yaw starts at +Z. The shared atlas marker starts at north (-Z).
  const x = me?.x, z = me?.z, yaw = me?.yaw;
  const player = useMemo(() => x != null && z != null && yaw != null
    ? {x, z, heading: yaw - Math.PI} : undefined, [x, z, yaw]);

  return createPortal(
    <dialog ref={dialog} className="kr-atlas-dialog" aria-labelledby="kr-atlas-title"
      onCancel={e => {e.preventDefault(); close();}}
      onKeyDown={e => e.stopPropagation()}>
      <header>
        <div><span>CITY ATLAS</span><h2 id="kr-atlas-title">{track.name}</h2></div>
        <button type="button" onClick={close}>Close</button>
      </header>
      {frame?.online && <p role="status">The online race continues while the atlas is open.</p>}
      <MapBoundary>
        <Suspense fallback={<p role="status">Loading city atlas…</p>}>
          <CityMap player={player} state={null} route={route} large fitRouteOnOpen={!frame}/>
        </Suspense>
      </MapBoundary>
    </dialog>,
    document.body
  );
}

export function RacingAtlas({track, frame, children}: AtlasProps) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={frame ? 'kr-secondary kr-full' : 'kr-track-mini kr-atlas-launch'}
      aria-haspopup="dialog" aria-label="Open city atlas" onClick={() => setOpen(true)}>
      {frame ? <><MapIcon size={18} aria-hidden/> CITY ATLAS</> : <>{children}<span>ATLAS</span></>}
    </button>
    {open && <AtlasDialog track={track} frame={frame} close={() => setOpen(false)}/>}
  </>;
}

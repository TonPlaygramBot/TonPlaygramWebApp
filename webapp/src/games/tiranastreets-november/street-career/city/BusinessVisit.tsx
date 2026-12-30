import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Move, MessageCircle, Navigation } from 'lucide-react';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import type { StreetCareerRuntime } from '../StreetCareerRuntime';
import { BusinessInterior } from './BusinessInterior';
import { tradeWelcome } from './businessFittings';
import { CITY_VENUES, clubDestination } from './venues.mjs';
import './businessVisit.css';

type Props = { door: BusinessDoor; game: StreetCareerRuntime; onClose: () => void };
type Drag = { id: number; x: number; y: number };

export default function BusinessVisit({ door, game, onClose }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const stick = useRef<HTMLSpanElement>(null);
  const room = useRef<BusinessInterior | null>(null);
  const walk = useRef<Drag | null>(null);
  const look = useRef<Drag | null>(null);
  const [near, setNear] = useState(false);
  const [talk, setTalk] = useState(false);
  const [failed, setFailed] = useState(false);
  const [title, greeting] = tradeWelcome(door);
  // A local recommendation can use the existing street GPS. Never replace
  // a live destination or start a game or purchase on the player's behalf.
  const venue = useMemo(() => {
    let best,
      distance = Infinity;
    for (const venue of CITY_VENUES) {
      const place = clubDestination(venue);
      const d = Math.hypot(place.x - door.x, place.z - door.z);
      if (d < distance) {
        best = place;
        distance = d;
      }
    }
    return best;
  }, [door]);
  const directions = () => {
    if (!venue || game.destination || !game.canVisit) return;
    game.setDestination({ id: venue.id, name: venue.name, x: venue.x, z: venue.z });
    onClose();
  };
  const reset = () => {
    room.current?.stop();
    walk.current = look.current = null;
    if (stick.current) stick.current.style.transform = '';
    room.current?.invalidate();
  };
  useEffect(() => {
    const d = modal.current!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const space = new BusinessInterior(
      door,
      game.renderer.atmosphere.current.night,
      (i) => game.renderer.humans.venueCitizen(i),
      (value) => {
        setNear(value);
        if (!value) setTalk(false);
      },
      () => game.renderer.washVehicle
    );
    room.current = space;
    d.showModal();
    let broken = false;
    const release = game.showClub((renderer, dt) => {
      if (broken) return;
      try {
        space.draw(renderer, dt, reduced.matches);
      } catch {
        broken = true;
        setFailed(true);
      }
    });
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      d.close();
      release();
      room.current = null;
      space.dispose();
    };
  }, [game, door]);

  const releaseDrag = (e: React.PointerEvent) => {
    if (walk.current?.id === e.pointerId) {
      walk.current = null;
      room.current?.walk(0, 0);
      if (stick.current) stick.current.style.transform = '';
    }
    if (look.current?.id === e.pointerId) look.current = null;
  };
  const key = (e: React.KeyboardEvent) => {
    if (!/^(arrow(up|down|left|right)|[wasd])$/i.test(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    room.current?.key(e.key.toLowerCase(), e.type === 'keydown');
  };
  return (
    <dialog
      ref={modal}
      className="tl-club tl-visit"
      aria-label={door.name || title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={key}
      onKeyUp={key}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button')) return;
        const pad = target.closest('.tl-visit-pad');
        const active = pad ? walk : look;
        if (active.current) return;
        const rect = pad?.getBoundingClientRect();
        active.current = {
          id: e.pointerId,
          x: rect ? rect.left + rect.width / 2 : e.clientX,
          y: rect ? rect.top + rect.height / 2 : e.clientY
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const a = walk.current,
          b = look.current;
        if (a?.id === e.pointerId) {
          const x = e.clientX - a.x,
            y = e.clientY - a.y;
          const length = Math.max(36, Math.hypot(x, y));
          room.current?.walk(x / length, -y / length);
          if (stick.current)
            stick.current.style.transform = 'translate(' + (32 * x) / length + 'px,' + (32 * y) / length + 'px)';
        } else if (b?.id === e.pointerId) {
          room.current?.look(e.clientX - b.x, e.clientY - b.y);
          b.x = e.clientX;
          b.y = e.clientY;
        }
      }}
      onPointerUp={releaseDrag}
      onPointerCancel={releaseDrag}
      onLostPointerCapture={releaseDrag}
    >
      <header>
        <button type="button" onClick={onClose}>
          <ArrowLeft size={17} />
          Dil
        </button>
        <div>
          <strong>{door.name || title}</strong>
          <small>{door.street || title}</small>
        </div>
      </header>
      {failed ? (
        <button type="button" onClick={onClose}>
          Ambienti nuk u hap · Kthehu në qytet
        </button>
      ) : (
        <div className="tl-visit-controls">
          <div className="tl-visit-pad" aria-label="Ec">
            <span ref={stick}>
              <Move size={20} />
            </span>
          </div>
          <div aria-live="polite">
            {near ? (
              <>
                {talk && <p>{greeting}</p>}
                {talk && venue && !game.destination && (
                  <button type="button" className="tl-visit-route" onClick={directions}>
                    <Navigation size={17} />
                    GPS · {venue.name}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!talk) room.current?.greet();
                    setTalk(!talk);
                  }}
                >
                  <MessageCircle size={17} />
                  {talk ? 'Faleminderit' : 'Përshëndet'}
                </button>
              </>
            ) : (
              <p>
                Lëviz me levën.
                <br />
                Tërhiq pamjen për të parë rreth teje.
              </p>
            )}
            <small>Ambient i simuluar</small>
          </div>
        </div>
      )}
    </dialog>
  );
}

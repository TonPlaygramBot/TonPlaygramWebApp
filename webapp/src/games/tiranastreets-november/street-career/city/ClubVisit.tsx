import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { StreetCareerRuntime } from '../StreetCareerRuntime';
import type { CityVenue } from './venues.mjs';
import { createClubInterior } from './ClubInterior';
import { VenuePanel } from './VenuePanel';

type Props = { place: CityVenue; initialStation?: number; game: StreetCareerRuntime; onClose: () => void };

export default function ClubVisit({ place, game, onClose, initialStation = 0 }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const room = useRef<ReturnType<typeof createClubInterior> | null>(null);
  const [station, setStation] = useState(() => place.games[initialStation] ? initialStation : 0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const count = place.games.length;
  const move = (step: number) => setStation((i) => (i + step + count) % count);
  useEffect(() => {
    const d = modal.current!;
    const interior = createClubInterior(place, setStatus, initialStation);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    room.current = interior;
    const release = game.showClub((renderer, dt) => interior.draw(renderer, dt, reduced.matches));
    d.showModal();
    return () => {
      d.close();
      release();
      room.current = null;
      interior.dispose();
    };
  }, [place, game, initialStation]);
  useEffect(() => room.current?.select(station), [station]);
  return (
    <dialog
      ref={modal}
      aria-label={place.name}
      className="tl-club"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') move(-1);
        if (e.key === 'ArrowRight') move(1);
      }}
    >
      <header>
        <button type="button" onClick={onClose}>
          <ArrowLeft size={18} /> Back
        </button>
        {place.id === 'piramida' ? (
          <label>
            <strong>{place.name}</strong>
            <select aria-label="Choose a room" value={station}
              onChange={event => setStation(Number(event.currentTarget.value))}
              onKeyDown={event => event.stopPropagation()}>
              {place.games.map((room, i) => <option key={room.slug} value={i}>{room.name}</option>)}
            </select>
          </label>
        ) : <strong>{place.name}</strong>}
      </header>
      {count > 1 && (
        <nav aria-label="Select station">
          <button aria-label="Previous station" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next station" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </nav>
      )}
      <footer>
        <div role="status">
          {status === 'loading'
            ? 'Loading game…'
            : status === 'error'
              ? 'Preview unavailable · Lobby available'
              : `Game ${station + 1} / ${count}`}
        </div>
        <VenuePanel
          key={station}
          venue={place}
          onlySlug={place.games[station].slug}
          onClose={onClose}
          onLaunch={(_, id) => game.saveVisit(id)}
        />
      </footer>
    </dialog>
  );
}

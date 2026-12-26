import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { getGameThumbnail } from '../../../../config/gameAssets.js';
import type { MallGame } from '../../../tirana-mall/mallCatalog.mjs';
import { careerLaunchRoute, type CityVenue } from './venues.mjs';
import './venue.css';

type Props = {
  venue: CityVenue;
  onlySlug?: string;
  onClose: () => void;
  onLaunch: (slug: string, venueId: string) => boolean | void;
};

export function VenuePanel({ venue, onlySlug, onClose, onLaunch }: Props) {
  const navigate = useNavigate();
  const [saveFailed, setSaveFailed] = useState(false);
  const leave = (game: MallGame) => {
    if (onLaunch(game.slug, venue.id) === false) {
      setSaveFailed(true);
      return;
    }
    navigate(careerLaunchRoute(game), { state: { careerGame: game.slug, careerVenue: venue.id } });
  };
  const games = onlySlug === undefined ? venue.games : venue.games.filter(game => game.slug === onlySlug);
  const poker = games.length === 1 && games[0].slug === 'texasholdem';
  return (
    <section className="tsc-venue" aria-label={venue.name}>
      <h2><MapPin size={20} aria-hidden />{venue.name}</h2>
      <p>{!games.length ? 'This station is unavailable.' : poker
        ? 'Play a private hand against the computer. The table uses virtual points only.'
        : 'Your Career will save here before you enter the lobby.'}</p>
      {games.map(game => (
        <button key={game.slug} type="button" className="tsc-venue-game" onClick={() => leave(game)}>
          <img alt="" src={getGameThumbnail(game.slug) || game.image}
            onError={event => { event.currentTarget.hidden = true; }} />
          <span>
            <strong>{game.name}</strong>
            <small>{game.slug === 'texasholdem' ? 'Virtual points only · VS AI' : 'Enter lobby'}</small>
          </span>
          <ChevronRight aria-hidden size={19} />
        </button>
      ))}
      {saveFailed && <p role="alert">Couldn’t save your Career. Check device storage and try again at the entrance.</p>}
      <button type="button" onClick={onClose}>{onlySlug ? 'Back to hall' : 'Return to the street'}</button>
    </section>
  );
}

import { Link } from 'react-router-dom';
import { ChevronRight, Star } from 'lucide-react';
import { getGameThumbnail } from '../config/gameAssets.js';
import useFavouriteGames from '../hooks/useFavouriteGames.js';
import './favouriteGames.css';

export default function HomeGamesCard({ downloadStatus }) {
  const { favourites } = useFavouriteGames();
  if (!favourites.length) return null;
  const needsDownload = import.meta.env.VITE_REQUIRE_GAME_PACKS === 'true' &&
    !['installed', 'update-available'].includes(downloadStatus);

  return (
    <section className="tpg-favourites" aria-label="Favourite games">
      <div className="tpg-favourites-heading">
        <Star aria-hidden="true" size={17} fill="currentColor" />
        <h2>Favourite games</h2>
        <Link to="/games">All games <ChevronRight aria-hidden="true" size={16} /></Link>
      </div>
      <ul>
        {favourites.map(game => {
          const required = needsDownload && game.offlinePack !== false;
          return (
            <li key={game.slug}>
              <Link to={required ? '/?returnTo=' + encodeURIComponent(game.route) + '#app-download' : game.route}
                reloadDocument={!required && Boolean(game.standalone)}>
                <div>
                  <img loading="lazy" src={getGameThumbnail(game.slug) || game.image} alt=""
                    onError={event => { event.currentTarget.hidden = true; }} />
                </div>
                {game.name}
                {required && <small>Download app</small>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

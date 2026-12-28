import { Component, Suspense, lazy, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Users, Award, Trophy, PlayCircle } from 'lucide-react';
import games from '../config/gamesCatalog.js';
import './gameClub.css';

const sections = [
  ['practice', 'Practice', PlayCircle, lazy(() => import('./QuickPractice.jsx'))],
  ['crew', 'Friends', Users, lazy(() => import('./FriendsTable.jsx'))],
  ['cup', 'District cup', Trophy, lazy(() => import('./DistrictCup.jsx'))],
  ['athlete', 'My record', Award, lazy(() => import('./AthleteCard.jsx'))]
];

class PanelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <p role="alert">This section could not load. Refresh to retry or continue browsing games.</p>;
    return this.props.children;
  }
}

export default function GameClub({ favourites, scope, appReady, packRequired }) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const [active, select] = useState(() => params.has('crew') ? 'crew' : params.has('rematch') ? 'athlete' : null);
  const current = sections.find(([id]) => id === active);
  const Panel = current?.[3];
  function onPlay(slug) {
    const game = games.find(item => item.slug === slug);
    if (!game) return;
    if (packRequired && game.offlinePack !== false) navigate('/?returnTo=' + encodeURIComponent(game.route) + '#app-download');
    else if (game.standalone) window.location.assign(game.route);
    else navigate(game.route);
  }
  return <section className="game-club" aria-label="Play together">
    <div className="game-club-menu">
      {sections.map(([id, label, Icon]) => <button key={id} type="button"
        aria-expanded={active === id} aria-controls={active === id ? 'club-panel' : undefined}
        onClick={() => select(active === id ? null : id)}>
        <Icon size={19} aria-hidden />{label}
      </button>)}
    </div>
    {Panel && <div id="club-panel" key={active} className="mt-3">
      <PanelBoundary><Suspense fallback={<p role="status">Loading {current[1]}…</p>}>
        <Panel {...{ scope, favourites, onPlay, appReady, packRequired }} />
      </Suspense></PanelBoundary>
    </div>}
  </section>;
}

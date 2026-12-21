import React, { Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import GameRouteBoundary from '../../components/GameRouteBoundary.jsx';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import PrivateRoyaleLobby from '../../games/private-royale-lobbies/PrivateRoyaleLobby.jsx';
import { makePrivateRoyaleCareerAdapter } from '../../games/shared-royale-career/CareerAdapter.jsx';
import './royalePreviewPage.css';

const Bowling = React.lazy(() => import('../../games/bowling-royale/BowlingRoyaleGame.jsx'));
const Rooftop = React.lazy(() => import('../../games/rooftop-royale/RooftopRun.jsx'));
const adapters = {
  'bowling-royale': {
    ai: ({ onExit }) => <Bowling mode="ai" onExit={onExit} />,
    career: makePrivateRoyaleCareerAdapter('bowling-royale', Bowling)
  },
  'rooftop-royale': {
    ai: ({ onExit }) => <Rooftop mode="ai" onExit={onExit} />,
    career: makePrivateRoyaleCareerAdapter('rooftop-royale', Rooftop)
  }
};

export default function RoyalePreviewPage({ gameId }) {
  const navigate = useNavigate();
  useTelegramBackButton('/games');
  const close = () => navigate('/games', { replace: true });
  return <div className="royale-preview-page">
    <GameRouteBoundary>
      <Suspense fallback={<p role="status">Loading game…</p>}>
        <PrivateRoyaleLobby gameId={gameId} adapters={adapters[gameId]} onClose={close} />
      </Suspense>
    </GameRouteBoundary>
  </div>;
}

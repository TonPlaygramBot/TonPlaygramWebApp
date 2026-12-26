import CardArenaBoundary from './CardArenaBoundary.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import useOnlineRoomSync from '../../hooks/useOnlineRoomSync.js';
import TexasHoldemArena from './TexasHoldemArena.jsx';
import { useCareerReturnRoute } from '../../games/tiranastreets-november/street-career/city/CareerGameVisit.jsx';

export default function TexasHoldem() {
  useTelegramBackButton();
  const { search: requested } = useLocation();
  const returnToCity = useCareerReturnRoute();
  // Discard any room, wallet and buy-in parameters before either the sync
  // hook or the table sees this private game.
  const practice = new URLSearchParams(requested).get('practice') === 'career';
  const search = practice ? '?mode=local&practice=career&players=2&token=PTS' : requested;
  const navigate = useNavigate();
  useOnlineRoomSync(search, 'Poker Player');
  return (
    <div className="relative w-full h-screen">
      <CardArenaBoundary
        key={search}
        Arena={TexasHoldemArena}
        search={search}
        onLobby={() => navigate(practice ? returnToCity || '/games' : '/games/texasholdem/lobby')}
      />
    </div>
  );
}

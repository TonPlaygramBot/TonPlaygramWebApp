import CardArenaBoundary from './CardArenaBoundary.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import useOnlineRoomSync from '../../hooks/useOnlineRoomSync.js';
import TexasHoldemArena from './TexasHoldemArena.jsx';

export default function TexasHoldem() {
  useTelegramBackButton();
  const { search } = useLocation();
  const navigate = useNavigate();
  useOnlineRoomSync(search, 'Poker Player');
  return (
    <div className="relative w-full h-screen">
      <CardArenaBoundary
        key={search}
        Arena={TexasHoldemArena}
        search={search}
        onLobby={() => navigate('/games/texasholdem/lobby')}
      />
    </div>
  );
}

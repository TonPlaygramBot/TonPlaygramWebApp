import { useNavigate } from 'react-router-dom';
import KartRoyaleGame from '../../games/kartroyale/KartRoyale';
import { getTelegramFirstName } from '../../utils/telegram.js';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import KartRoyaleMatchmaking from './KartRoyaleMatchmaking.jsx';
import { useCareerReturnRoute } from '../../games/tiranastreets-november/street-career/city/CareerGameVisit.jsx';
export default function KartRoyale() {
  const navigate = useNavigate();
  const returnToCity = useCareerReturnRoute();
  useTelegramBackButton();
  return (
    <KartRoyaleGame
      playerName={getTelegramFirstName() || 'Racer'}
      exitLabel={returnToCity ? 'Back to Tirana 27' : undefined}
      onExit={() => returnToCity ? navigate(returnToCity, { replace: true }) : navigate('/games')}
      getSocket={async () => (await import('../../utils/socket.js')).socket}
      renderOnlineLobby={(props) => <KartRoyaleMatchmaking {...props} />}
    />
  );
}

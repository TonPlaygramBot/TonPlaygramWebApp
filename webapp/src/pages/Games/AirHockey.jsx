import { lazy, Suspense } from 'react';
import { eliminationOptions } from '../../components/airHockey/eliminationOptions.mjs';
import { useLocation } from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import AirHockey3D from '../../components/AirHockey3D.jsx';
import { FLAG_EMOJIS } from '../../utils/flagEmojis.js';
import { avatarToName } from '../../utils/avatarUtils.js';
import useOnlineRoomSync from '../../hooks/useOnlineRoomSync.js';

const EliminationMatch = lazy(() => import('../../components/airHockey/EliminationMatch.jsx'));

export default function AirHockey() {
  useTelegramBackButton();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const elimination =
    params.get('type') === 'elimination' && !params.has('tableId') && params.get('mode') !== 'online';
  useOnlineRoomSync(elimination ? '' : search, 'Air Hockey Player');
  if (elimination)
    return (
      <Suspense fallback={<p role="status">Preparing the arena…</p>}>
        <EliminationMatch key={search} {...eliminationOptions(params)} />
      </Suspense>
    );
  const target = Number(params.get('target')) || 11;
  const playType = params.get('type') || 'regular';
  const playerFlagParam = params.get('flag');
  const aiFlagParam = params.get('aiFlag');
  const accountId = params.get('accountId') || undefined;
  const tableId = params.get('tableId') || '';
  const online = params.get('mode') === 'online' && Boolean(tableId && accountId);
  const seatIndex = Number(params.get('seat')) === 1 ? 1 : 0;
  const aiFlag = aiFlagParam && FLAG_EMOJIS.includes(aiFlagParam) ? aiFlagParam : '';
  const player = {
    name: params.get('name') || 'You',
    avatar:
      params.get('avatar') ||
      (playerFlagParam && FLAG_EMOJIS.includes(playerFlagParam) ? playerFlagParam : '') ||
      '/assets/icons/profile.svg'
  };
  const randomAiFlag = FLAG_EMOJIS[Math.floor(Math.random() * FLAG_EMOJIS.length)];
  const chosenAiFlag = aiFlag || randomAiFlag;
  const ai = online
    ? {
        name: params.get('opponentName') || 'Opponent',
        avatar: params.get('opponentAvatar') || chosenAiFlag
      }
    : { name: avatarToName(chosenAiFlag) || 'AI', avatar: chosenAiFlag };
  return (
    <AirHockey3D
      key={search}
      player={player}
      ai={ai}
      target={target}
      playType={playType}
      accountId={accountId}
      online={online}
      tableId={tableId}
      seatIndex={seatIndex}
    />
  );
}

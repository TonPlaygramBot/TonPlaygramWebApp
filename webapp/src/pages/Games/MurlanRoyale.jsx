import React from 'react';
import CardArenaBoundary from './CardArenaBoundary.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import useOnlineRoomSync from '../../hooks/useOnlineRoomSync.js';
import MurlanRoyaleArena from './MurlanRoyaleArena.jsx';

export default function MurlanRoyale() {
  useTelegramBackButton();
  const { search } = useLocation();
  const navigate = useNavigate();
  useOnlineRoomSync(search, 'Murlan Player');

  return (
    <div className="relative w-full h-screen bg-[#050812]">
      <CardArenaBoundary
        key={search}
        Arena={MurlanRoyaleArena}
        search={search}
        onLobby={() => navigate('/games/murlanroyale/lobby')}
      />
    </div>
  );
}

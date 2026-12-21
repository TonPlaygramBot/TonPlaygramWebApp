import React from 'react';
import { useNavigate } from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { dispatchAppBack } from '../../utils/backNavigation.js';
import ArenaJackpot from '../../games/arena-jackpot/ArenaJackpot.jsx';
import './arenaJackpotPage.css';

export default function ArenaJackpotPage() {
  const navigate = useNavigate();
  useTelegramBackButton('/games');
  const exit = () => {
    if (dispatchAppBack() !== true) navigate('/games', { replace: true });
  };
  return <div className="arena-jackpot-page"><ArenaJackpot onExit={exit} /></div>;
}

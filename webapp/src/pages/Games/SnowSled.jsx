import React from 'react';
import { useNavigate } from 'react-router-dom';
import SnowSledRoyal from '../../games/snow-sled/SnowSledRoyal.tsx';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { useCareerReturnRoute } from '../../games/tiranastreets-november/street-career/city/CareerGameVisit.jsx';

export default function SnowSled() {
  const navigate = useNavigate();
  const careerReturn = useCareerReturnRoute();
  const exit = () => navigate(careerReturn || '/games', { replace: Boolean(careerReturn) });
  useTelegramBackButton(exit);
  return <SnowSledRoyal onExit={exit} />;
}

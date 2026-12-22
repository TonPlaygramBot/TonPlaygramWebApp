import React,{Suspense} from 'react';
import {useNavigate} from 'react-router-dom';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import GameRouteBoundary from '../../components/GameRouteBoundary.jsx';
import TiranaGolf from '../../games/tirana-golf/TiranaGolf.jsx';
import {GOLF_ONLINE_UI_ENABLED} from '../../config/golfPreviewRelease.mjs';

const SocketGolf=GOLF_ONLINE_UI_ENABLED
 ? React.lazy(()=>import('../../games/tirana-golf/GolfOnlinePlatform.jsx'))
 : null;

export default function GolfRoyalePreviewPage(){
 const navigate=useNavigate();
 useTelegramBackButton('/games');
 const exit=()=>navigate('/games',{replace:true});
 return <GameRouteBoundary><Suspense fallback={<p role="status">Po hapet Golf Royale…</p>}>
  {SocketGolf?<SocketGolf onExit={exit}/>:<TiranaGolf onExit={exit}/>}
 </Suspense></GameRouteBoundary>;
}

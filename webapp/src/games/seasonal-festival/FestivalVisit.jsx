import React,{useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import gamesCatalog from '../../config/gamesCatalog.js';
import useAppDownload from '../../hooks/useAppDownload.js';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import {mountFestivalScene} from './FestivalSession.mjs';
import './festivalVisit.css';

const REQUIRE_GAME_PACKS=import.meta.env.VITE_REQUIRE_GAME_PACKS==='true';
const TIRANA_LOBBY='/games/tiranastreets/lobby';
const keys={w:'forward',s:'back',a:'left',d:'right',arrowup:'forward',arrowdown:'back',arrowleft:'turnLeft',arrowright:'turnRight',q:'turnLeft',e:'turnRight'};
const h=React.createElement;
export default function FestivalVisit(){
  const navigate=useNavigate(),host=useRef(null),session=useRef(null),drag=useRef(null),readyRef=useRef(false),navigateRef=useRef(navigate);
  navigateRef.current=navigate;
  const {status}=useAppDownload();readyRef.current=['installed','update-available'].includes(status);
  const [view,setView]=useState({nearby:null,state:'walking'}),[error,setError]=useState(''),[notice,setNotice]=useState('');
  useTelegramBackButton(()=>navigate(TIRANA_LOBBY,{replace:true}));
  useEffect(()=>{
    if(!host.current)return;
    const instance=mountFestivalScene(host.current,gamesCatalog,{
      readReadiness:()=>({requireGamePacks:REQUIRE_GAME_PACKS,appReady:readyRef.current}),
      requestCatalogLaunch:plan=>{if(plan.reloadDocument)window.location.assign(plan.to);else navigateRef.current(plan.to);return true;},
      returnToHost:()=>{navigateRef.current(TIRANA_LOBBY,{replace:true});return true;},onStatus:setView,onError:setError
    });session.current=instance;
    const keyDown=e=>{const action=keys[e.key.toLowerCase()];if(!action||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target?.closest?.('button,a,input,textarea,select,[contenteditable=true]'))return;e.preventDefault();instance.input('key:'+e.code,action,true);};
    const keyUp=e=>instance.release('key:'+e.code);
    const reset=()=>{drag.current=null;instance.reset();};
    window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',reset);document.addEventListener('visibilitychange',reset);
    return()=>{window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',reset);document.removeEventListener('visibilitychange',reset);drag.current=null;session.current=null;instance.dispose();};
  },[]);
  const stop=e=>session.current?.release('pointer:'+e.pointerId);
  const button=(action,label,caption)=>h('button',{key:action,type:'button',className:'festival-control',disabled:Boolean(error)||view.state!=='walking','aria-label':label,
    onPointerDown:e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);session.current?.input('pointer:'+e.pointerId,action,true);},onPointerUp:stop,onPointerCancel:stop,onLostPointerCapture:stop,
    // Keyboard accessibility for a focused directional control; hold Enter/Space.
    onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();session.current?.input('control:'+action,action,true);}},onKeyUp:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();session.current?.release('control:'+action);}},onBlur:()=>session.current?.release('control:'+action)
  },caption);
  const near=gamesCatalog.find(x=>x.slug===view.nearby);
  const lookFinish=e=>{if(drag.current?.id===e.pointerId)drag.current=null;};
  const enter=()=>{setNotice('');if(!near||!session.current?.enter(near.slug))setNotice('Could not open this lobby. Move closer and try again.');};
  return h('section',{className:'festival-visit', 'aria-label':'TonPlayGram Festival visit'},
    h('header',{className:'festival-top'},h('div',null,h('h1',null,'TonPlayGram Festival'),h('p',null,'Separate seasonal 3D venue · 15 game pavilions')),h('nav',{'aria-label':'Leave festival'},h(Link,{to:TIRANA_LOBBY,replace:true},'Tirana lobby'),h(Link,{to:'/games',replace:true},'Games'))),
    h('div',{className:'festival-viewport'},h('div',{className:'festival-canvas',ref:host,onPointerDown:e=>{if(e.button!==0||drag.current)return;drag.current={id:e.pointerId,x:e.clientX};e.currentTarget.setPointerCapture?.(e.pointerId);},onPointerMove:e=>{if(drag.current?.id!==e.pointerId)return;const dx=e.clientX-drag.current.x;drag.current.x=e.clientX;session.current?.look(dx);},onPointerUp:lookFinish,onPointerCancel:lookFinish,onLostPointerCapture:lookFinish}),
      error?h('div',{className:'festival-error',role:'alert'},error):null),
    h('footer',{className:'festival-bottom'},h('p',{className:'festival-note'},'A fictional festival outside the city session. Enter a game lobby when you reach its pavilion. Returning starts a fresh festival visit.'),
      h('div',{className:'festival-action'},h('span',{role:'status'},error?'3D view unavailable':near?`${near.name} pavilion`:'Walk to a pavilion'),h('button',{type:'button',className:'festival-open',disabled:!near||Boolean(error)||view.state!=='walking',onClick:enter},near?`Open ${near.name} lobby`:'Approach a pavilion')),
      notice?h('p',{role:'alert',className:'festival-note'},notice):null,
      h('div',{className:'festival-controls','aria-label':'Walk or look around'},button('turnLeft','Look left','↶'),button('left','Walk left','←'),button('forward','Walk forward','↑'),button('back','Walk backward','↓'),button('right','Walk right','→'),button('turnRight','Look right','↷')),
      h('p',{className:'festival-note'},'Hold a direction to walk. Drag the 3D view to look around.')));
}

import type {RoyaleRelayView} from './royaleRelay.mjs';

const points=(value:number)=>Math.round(value*10)/10;
const directions=['N','NE','E','SE','S','SW','W','NW'];
type Props={relay:RoyaleRelayView; player:{x:number;z:number}; driving:boolean};

export function RelayReadout({relay,player,driving}:Props){
 const angle=Math.atan2(relay.x-player.x,player.z-relay.z);
 const compass=directions[(Math.round(angle*4/Math.PI)+8)%8];
 const reward=[relay.health&&'+'+points(relay.health)+' HP',relay.armor&&'+'+points(relay.armor)+' ARMOR',
  relay.ally&&'ALLY +'+points(relay.ally)].filter(Boolean).join(' · ');
 const status=relay.claimed?reward||'SECURED':relay.near?'STAY IN CIRCLE':
  driving&&relay.meters<=3?'EXIT VEHICLE':relay.meters<=2?'CHECK LEVEL':compass+' · '+relay.meters+' m';
 return <div className="tsc-royale-relay">
  <strong>RELAY {relay.stage}/3{!relay.claimed&&' · '+relay.seconds+'s'}</strong>
  <span>{status}</span>
  {!relay.claimed&&relay.shareReady!=null&&<span>{relay.shareReady?'ALLY LINKED':'ALLY NOT LINKED'}</span>}
  {relay.near&&!relay.claimed&&<progress aria-label="Securing relay" max={1} value={relay.progress}/>}
 </div>;
}

import {newRound, selectDropPad, jump, stepRound, settleEntrants, abortRound, botIntent} from './roundCore.mjs';
import {ROYALE_CITY_ACTIVITY, spawnParkedVehicles, enterRoyaleVehicle, driveRoyaleVehicle, exitRoyaleVehicle} from './sandboxVehicles.mjs';

// A debug arena. These are original game positions, not Tirana addresses.
export const DEBUG_PADS=Object.freeze([
  Object.freeze({id:'studio',label:'Studio Yard',x:2,y:0,z:3}),
  Object.freeze({id:'arcade',label:'Arcade Plaza',x:6,y:0,z:3}),
  Object.freeze({id:'station',label:'Sky Station',x:4,y:0,z:7})
]);
function node(doc,tag,text='') {
  const el=doc.createElement(tag);
  el.textContent=text;
  return el;
}

export function mountRoyaleSandbox(root,{preview=false,seatCount=30,seed=0,
  pads=DEBUG_PADS,resolvePad=pad=>pad,clock=globalThis,canDrive=(_car,p)=>p.x>=0&&p.x<=10&&p.z>=0&&p.z<=10}={}) {
  if (preview!==true) throw new Error('This local debug entry is preview-only');
  const doc=root.ownerDocument;
  const run=()=>newRound({seatCount,pads,resolvePad,seed});
  let cars=[], position=null, round, pendingTag=false, ticksSinceLanding=0, timer, disposed=false;
  const title=node(doc,'h1','Tirana 27 · VS AI lab');
  const warning=node(doc,'p','Isolated 2D preview. No civilians, police, traffic, online play or rewards.');
  const status=node(doc,'p');status.setAttribute('role','status');
  const roster=node(doc,'ul');roster.setAttribute('aria-label','Round entrants');
  const choose=node(doc,'select');choose.setAttribute('aria-label','Drop pad');
  const arena=node(doc,'ul');arena.setAttribute('aria-label','Arena map');
  const start=node(doc,'button','Enter round');start.type='button';
  const drop=node(doc,'button','Jump');drop.type='button';
  const tag=node(doc,'button','Arcade tag');tag.type='button';
  const exit=node(doc,'button','Leave round');exit.type='button';
  const vehiclePanel=node(doc,'section');vehiclePanel.setAttribute('aria-label','Parked vehicles');
  const carStatus=node(doc,'p');carStatus.setAttribute('aria-live','polite');
  const enter=node(doc,'button','Enter car');enter.type='button';
  const dismount=node(doc,'button','Exit car');dismount.type='button';
  const directions=[['North',0,-1],['West',-1,0],['South',0,1],['East',1,0]].map(([label,dx,dz])=>{
    const control=node(doc,'button',label);control.type='button';return {control,dx,dz};
  });
  vehiclePanel.append(carStatus,enter,dismount,...directions.map(d=>d.control));
  root.replaceChildren(title,warning,status,start,choose,drop,tag,vehiclePanel,exit,arena,roster);
  const occupied=()=>cars.find(c=>c.driver==='player');
  const nearby=()=>position&&cars.find(c=>!c.driver&&Math.hypot(c.x-position.x,c.z-position.z)<=2);

  function render() {
    const p=round?.entrants[0];
    const playing=round?.status==='running';
    start.hidden=playing;
    start.textContent=round?'New round':'Enter round';
    exit.hidden=!playing;
    tag.hidden=!playing||p.status!=='landed';
    tag.disabled=tag.hidden||pendingTag;
    choose.hidden=drop.hidden=!playing||p.status!=='aboard';
    vehiclePanel.hidden=!playing||p.status!=='landed';
    const car=occupied();
    enter.disabled=!playing||p?.status!=='landed'||!!car||!nearby();
    dismount.hidden=!car;
    for(const {control} of directions)control.hidden=!car;
    carStatus.textContent=car?`Driving · ${car.x.toFixed(2)}, ${car.z.toFixed(2)}`:
      `${cars.filter(c=>!c.driver).length} parked cars · no traffic`;
    if (!round) {
      status.textContent='Ready. Up to 30 local entrants.';
      return;
    }
    if (round.status==='finished')
      status.textContent=round.result.type==='draw'?'Draw':round.result.winnerId==='player'?'You win!':`${round.result.winnerId} wins.`;
    else if (round.status==='aborted') status.textContent='Round left.';
    else status.textContent=`You: ${p.status}. Entrants left: ${round.entrants.filter(e=>e.status!=='out').length}.`;
    roster.replaceChildren(...round.entrants.map(e=>node(doc,'li',`${e.id}: ${e.status}`)));
    arena.replaceChildren(...round.pads.map(pad=>node(doc,'li',
      `${pad.label}: ${round.entrants.filter(e=>e.padId===pad.id&&e.status==='landed').length} landed`)));
  }

  // The lab's virtual tags abstract the outcome rather than modeling physical
  // damage or movement. Real game-world interactions are a future adapter.
  function tick() {
    if (disposed||round?.status!=='running') return;
    round=stepRound(round,1);
    const player=round.entrants[0];
    if(player.status==='landed'&&!position){const pad=round.pads.find(x=>x.id===player.padId);position={x:pad.x,z:pad.z};}
    if (player.status==='landed'||player.status==='out') ticksSinceLanding++;
    const bots=round.entrants.filter(e=>botIntent(round,e.id)!==null);
    if (pendingTag&&player.status==='landed') {
      const other=bots.find(e=>e.padId===player.padId)||bots[0];
      if (other) round=settleEntrants(round,[other.id]);
    } else if (ticksSinceLanding>2&&bots.length>=2) {
      // Distinct profile decisions affect the lab's movement priority without
      // permitting immediate elimination of the human upon landing.
      const wandering=bots.find(e=>botIntent(round,e.id)==='explore');
      round=settleEntrants(round,[(wandering??bots[0]).id]);
    } else if (ticksSinceLanding>=50 && bots.length===1 && player.status==='landed') {
      round=settleEntrants(round,[player.id]);
    }
    if(round.status!=='running'||player.status==='out')cars=exitRoyaleVehicle(cars,player.id);
    pendingTag=false;
    render();
    if (round.status!=='running') stop();
  }
  function stop() {
    if (timer!==undefined) clock.clearInterval(timer);
    timer=undefined;
  }
  function onStart() {
    stop();
    round=run();
    position=null;cars=spawnParkedVehicles(round.pads);
    ticksSinceLanding=0;
    pendingTag=false;
    choose.replaceChildren(...round.pads.map(pad=>{
      const o=node(doc,'option',pad.label);o.value=pad.id;return o;
    }));
    choose.value=round.entrants[0].padId;
    timer=clock.setInterval(tick,350);
    render();
  }
  const onChoose=()=>{round=selectDropPad(round,choose.value);render();};
  const onDrop=()=>{round=jump(round);render();};
  const onTag=()=>{pendingTag=true;render();};
  const onExit=()=>{round=abortRound(round);cars=exitRoyaleVehicle(cars,'player');stop();render();};
  const bindings=[[start,'click',onStart],[choose,'change',onChoose],[drop,'click',onDrop],
    [tag,'click',onTag],[exit,'click',onExit],
    [enter,'click',()=>{if(round?.status==='running')cars=enterRoyaleVehicle(cars,nearby()?.id,round.entrants[0],position);render();}],
    [dismount,'click',()=>{const car=occupied();if(car){position={x:car.x,z:car.z};cars=exitRoyaleVehicle(cars,'player');}render();}],
    ...directions.map(({control,dx,dz})=>[control,'click',()=>{
      if(round?.status==='running')cars=driveRoyaleVehicle(cars,round.entrants[0],dx,dz,canDrive);
      render();
    }])];
  for(const [el,type,fn] of bindings) el.addEventListener(type,fn);
  render();
  return {snapshot:()=>round?structuredClone({...round,cityActivity:ROYALE_CITY_ACTIVITY,cars}):null,dispose(){
    if(disposed)return;
    disposed=true;
    stop();
    for(const [el,type,fn] of bindings) el.removeEventListener(type,fn);
    root.replaceChildren();
  }};
}

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect,test } from 'vitest';
import { DispatchBoard, DispatchStatus, DispatchResult } from './DispatchBoard';
import { DistrictDispatch } from './districtDispatch.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT=true;

test('journal offers route choice, ongoing tracking, change of order and confirmed cancellation',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(), p={x:-23,z:193,cash:400,health:100};
  const commands=[];
  const onSelect=choice=>{
    commands.push(choice);
    if(choice==='track')return true;
    if(choice==='swap')return board.swap();
    if(choice==='cancel')return board.cancel();
    return board.start(choice,p);
  };
  const render=()=>act(()=>root.render(<DispatchBoard board={board} player={p} onSelect={onSelect}/>));
  const click=t=>act(()=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(t)).click());
  try {
    render();
    expect(container.querySelectorAll('.tsc-shift-offers button')).toHaveLength(2);
    click('Priority');render();
    expect(board.active.kind).toBe('priority');
    expect(container.textContent).toContain('Collect both orders on foot');
    click('Follow route');
    Object.assign(p,board.target);
    board.visit(board.targetId,p);
    render();
    const first=board.targetId;
    click('first');render();
    expect(board.targetId).not.toBe(first);
    expect(container.textContent).toContain(board.target.name);
    click('Cancel route');click('Keep route');
    expect(board.active).not.toBeNull();
    click('Cancel route');click('Confirm cancel');render();
    expect(commands).toEqual(['priority','track','swap','cancel']);
    expect(board.active).toBeNull();
    expect(container.querySelectorAll('.tsc-shift-offers button')).toHaveLength(2);
  } finally {act(()=>root.unmount());}
});

test('dispatch HUD reflects actual simulation condition, boarding and optional deadline',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(),p={x:0,z:0,cash:0,health:100};
  board.start('local',p);
  const draw=riding=>act(()=>root.render(<DispatchStatus task={board.task()} riding={riding}/>));
  try {
    draw(false);
    expect(container.textContent).toContain('On foot');
    Object.assign(p,board.target);
    board.visit(board.targetId,p);
    draw(true);
    expect(container.textContent).toContain('Exit first');
    p.health-=12;
    board.tick(999,p);
    draw(false);
    expect(container.textContent).toContain('88%');
    expect(container.querySelector('time').textContent).toBe('Late');
    expect(container.querySelector('time').dataset.urgent).toBe('true');
  } finally {act(()=>root.unmount());}
});

test('the journal compares both road orders before committing to the chosen drop',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(), player={x:-65.87,z:96.19,cash:0,health:100};
  const draw=()=>act(()=>root.render(<DispatchBoard board={board} player={player}
    onSelect={choice=>choice==='swap'?board.swap():board.start(choice,player)}/>));
  const click=label=>act(()=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(label)).click());
  try {
    draw();
    expect(container.textContent).toContain('397 m · Walking route');
    click('Local');
    board.visit(board.targetId,player);
    draw();
    expect(container.textContent).toContain('Parku Rinia first adds 116 m');
    const target=board.targetId, bill=board.task().bill;
    click('Drive');
    expect(container.textContent).toContain('Parku Rinia first saves 77 m');
    expect(board.targetId).toBe(target);
    click('Parku Rinia first');
    draw();
    expect(board.task().location).toBe('Parku Rinia');
    expect(board.task().bill).toEqual(bill);
    expect(container.querySelector('[aria-pressed=true]').textContent).toContain('Drive559 m');
    Object.assign(player,board.target);
    board.visit(board.targetId,player);
    draw();
    expect(container.querySelectorAll('li')).toHaveLength(1);
    expect(container.textContent).not.toContain('From pickup');
  } finally {act(()=>root.unmount());}
});

test('the active delivery strip guides driving, arrival and handoff, with a two-leg estimate',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(), player={x:-65.87,z:96.19,cash:0,health:100};
  board.start('local',player);
  board.visit(board.targetId,player);
  const draw=(route,ready=false)=>act(()=>root.render(<DispatchStatus task={board.task()} player={player}
    route={route} riding={!!player.carId} ready={ready}/>));
  try {
    player.carId='ride';
    draw([{...player},board.target]);
    expect(container.textContent).not.toContain('Exit first');
    expect(container.textContent).toContain('Est. to finish');
    const time=container.querySelector('time');
    expect(time.dataset.urgent).toBe('false');
    board.tick(90,player);
    draw([{...player},board.target]);
    expect(time.dataset.urgent).toBe('true');
    draw([]);
    expect(container.textContent).not.toContain('Est. to finish');
    Object.assign(player,board.target,{speed:4});
    draw([]);
    expect(container.textContent).toContain('Stop nearby');
    player.speed=0;
    draw([]);
    expect(container.textContent).toContain('Exit first');
    player.carId=null;
    draw([]);
    expect(container.textContent).toContain('Face marker');
    draw([],true);
    expect(container.textContent).toContain('Hand over');
    player.health-=5;
    board.tick(50,player);
    draw([],true);
    expect(container.textContent).toContain('Up to $'+board.task().bill.base);
  } finally {act(()=>root.unmount());}
});

test('handoff guidance, receipt and the next-job button use one actual settlement',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch({completed:3,streak:2,clean:3});
  const p={x:-65.87,z:96.19,cash:0,health:100,carId:'ride',speed:0};
  const render=element=>act(()=>root.render(element));
  const handoff=()=>{
    Object.assign(p,board.target);
    board.visit(board.targetId,p,110);
  };
  try {
    board.start('local',p);
    render(<DispatchStatus task={board.task()} player={p} riding exitBlocked/>);
    expect(container.textContent).toContain('Check exit');
    p.carId=null;
    render(<DispatchStatus task={board.task()} player={p} riding={false} hint="Try another side"/>);
    expect(container.textContent).toContain('Try another side');
    render(<DispatchStatus task={board.task()} player={p} riding={false} ready hint="Look down"/>);
    expect(container.textContent).toContain('Pick up');
    expect(container.textContent).not.toContain('Look down');
    handoff();
    board.swap();
    const bill=board.task().bill;
    board.tick(39,{...p,health:91});
    handoff();handoff();
    let opened=false;
    render(<DispatchResult receipt={board.receipt} onNext={()=>{opened=true;}}/>);
    expect(container.textContent).toContain('+$'+(bill.base+bill.onTime));
    expect(container.textContent).toContain('0:39 · On time · 91% intact');
    act(()=>container.querySelector('button').click());
    expect(opened).toBe(true);
    const journal=()=>render(<DispatchBoard board={board} player={p} onSelect={choice=>board.start(choice,p)}/>);
    journal();
    expect(container.textContent).toContain('Skënderbej → Parku Rinia → Qendër');
    expect(container.querySelectorAll('[data-lost=true]')).toHaveLength(2);
    act(()=>container.querySelector('.tsc-shift-offers button').click());
    journal();
    expect(container.textContent).not.toContain('Delivery receipt');
    expect(p.cash).toBe(bill.base+bill.onTime);
  } finally {act(()=>root.unmount());}
});

test('City circuits turn the selected address into the new active route and retain signed receipts',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(),player={x:0,z:0,cash:0,health:100};
  const draw=()=>act(()=>root.render(<DispatchBoard board={board} player={player}
    onSelect={choice=>choice.startsWith('next:')?board.chooseNext(choice.slice(5)):board.start(choice,player)}/>));
  const click=text=>act(()=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(text)).click());
  const stamp=()=>{board.tick(40,player);board.visit(board.targetId,Object.assign(player,board.target));draw();};
  try {
    draw();
    click('City circuits');
    expect(container.querySelectorAll('svg[role=img] polyline').length).toBe(2);
    click('Across Tirana');
    expect(container.textContent).toContain('Exhibition prints');
    click('Start circuit');
    draw();
    expect(board.active.kind).toBe('circuit');
    expect(container.querySelectorAll('li').length).toBe(7);
    expect(container.querySelector('[aria-current=step]').textContent).toContain('Blloku');
    stamp();
    const next=container.querySelector('[aria-label="Go to Zogu I next"]');
    act(()=>next.click());draw();
    expect(board.target.id).toBe('zogu');
    stamp();
    expect(container.textContent).toContain('Secured');
    expect(container.querySelector('li time').textContent).toBe('0:40');
    while(board.active&&!board.task().circuit.back) stamp();
    act(()=>root.render(<DispatchStatus task={board.task()} player={player} ready riding={false}/>));
    expect(container.textContent).toContain('Check in');
    expect(container.querySelectorAll('i[data-signed=true]').length).toBe(5);
    stamp();
    expect(container.textContent).toContain('Gold · Across Tirana');
    expect(container.textContent).toContain('New best');
    expect(container.querySelectorAll('.tsc-circuit-receipt li').length).toBe(5);
    click('Across Tirana');
    expect(container.textContent).toContain('Replay circuit');
    click('Nearby');
    expect(container.querySelectorAll('.tsc-shift-offers button')).toHaveLength(2);
  } finally {act(()=>root.unmount());}
});

test('previews the express street order, resets the choice when changing district and starts that route',()=>{
  const container=document.createElement('div'),root=createRoot(container);
  const board=new DistrictDispatch(),player={x:0,z:0,cash:0,health:100};
  const draw=()=>act(()=>root.render(<DispatchBoard board={board} player={player}
    onSelect={choice=>board.start(choice,player)}/>));
  const click=text=>act(()=>[...container.querySelectorAll('button')].find(b=>b.textContent.includes(text)).click());
  const path=()=>container.querySelector('svg[role=img] polyline').getAttribute('points');
  try {
    draw();click('City circuits');
    expect(container.querySelectorAll('[aria-label="Choose a district circuit"] button')).toHaveLength(6);
    click('Don Bosko');
    const shortest=path();
    expect(container.textContent).toContain('At risk');
    click('Express first');
    expect(path()).not.toBe(shortest);
    expect(container.textContent).toContain('Return at risk');
    expect(container.textContent).toContain('spare');
    expect(container.querySelector('.tsc-circuit-line').textContent).toContain('Agon Caffe → Asim Vokshi');
    click('Njësia 2');
    expect(container.textContent).not.toContain('Return at risk');
    expect(container.textContent).toContain('4,114 m');
    expect(container.textContent).toContain('4,137 m');
    expect(container.querySelector('[aria-label="Delivery order"] [aria-pressed="true"]').textContent).toContain('Shortest trip');
    expect(board.active).toBeNull();
    click('Express first');click('Start circuit');draw();
    expect(board.active.stops[1]).toBe('xhani');
    expect(board.target.id).toBe('todi');
    expect(container.textContent).toContain('from Todi Shkurti');
  } finally {act(()=>root.unmount());}
});

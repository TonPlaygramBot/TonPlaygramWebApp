import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect,test } from 'vitest';
import { DispatchBoard, DispatchStatus } from './DispatchBoard';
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

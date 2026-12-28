import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import FriendsTable from './FriendsTable.jsx';
const messages = vi.hoisted(()=>[]);
vi.mock('../utils/socket.js',()=>({
  socket:{connected:true,timeout(){return this;},emit:(name,request,ack)=>messages.push({name,request,ack})}
}));
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const code='f'.repeat(32);
const group={code,host:false,count:2,games:['airhockey','poolroyale'],matches:0};
let root, host;
beforeEach(async()=>{
  vi.useFakeTimers();
  host=document.createElement('div');
  document.body.appendChild(host);
  root=createRoot(host);
  await act(async()=>root.render(<MemoryRouter initialEntries={['/games?crew='+code]}><FriendsTable /></MemoryRouter>));
});
afterEach(async()=>{
  await act(async()=>root.unmount());
  host.remove();
  messages.length=0;
  vi.useRealTimers();
});
it('visiting a link only reads membership, and a late poll cannot override a deliberate join',async()=>{
  expect(messages.map(m=>m.request.action)).toEqual(['read']);
  await act(async()=>messages.shift().ack(null,{group:null}));
  await act(async()=>vi.advanceTimersByTime(5000));
  const old=messages.shift();
  await act(async()=>host.querySelector('button').click());
  const join=messages.shift();
  expect(join.request).toMatchObject({action:'join',code});
  const tableId='airhockey-2-host-crew-'+'a'.repeat(32);
  await act(async()=>join.ack(null,{group:{...group,game:'airhockey',tableId}}));
  await act(async()=>old.ack(null,{group:null}));
  const link=host.querySelector('a').getAttribute('href');
  expect(link).toBe('/games/airhockey/lobby?mode=online&tableId='+tableId);
  expect(link).not.toMatch(/stake|amount|autostart/);
});
it('hides old seat and code when authentication expires',async()=>{
  await act(async()=>messages.shift().ack(null,{group}));
  expect(host.querySelector('input').value).toContain(code);
  await act(async()=>vi.advanceTimersByTime(5000));
  await act(async()=>messages.shift().ack(null,{error:'sign_in'}));
  expect(host.querySelector('input')).toBeNull();
  expect(host.textContent).toContain('Sign in');
});

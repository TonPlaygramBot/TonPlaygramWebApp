import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CardArenaBoundary from './CardArenaBoundary.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, onLobby;
beforeEach(() => {
  host = document.createElement('div');
  root = createRoot(host);
  onLobby = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

function render(Arena, search = '?tableId=A') {
  return act(async () => root.render(
    <CardArenaBoundary key={search} Arena={Arena} search={search} onLobby={onLobby} />
  ));
}

it('opens the recovery UI if WebGL fails during mount', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function Broken() {
    useEffect(() => { throw new Error('no WebGL context'); }, []);
    return <canvas />;
  }
  await render(Broken);
  expect(host.querySelector('canvas')).toBeNull();
  expect(host.querySelector('[role="alert"]').textContent).toContain('Reload game');
  const lobby = [...host.querySelectorAll('button')].find(button => button.textContent === 'Lobby');
  lobby.click();
  expect(onLobby).toHaveBeenCalledOnce();
});

it('unmounts a failed async table and starts fresh when the table changes', async () => {
  const dispose = vi.fn();
  let fail;
  function Arena({ search, onSceneError }) {
    useEffect(() => {
      fail = onSceneError;
      return dispose;
    }, [onSceneError]);
    return <canvas data-table={search} />;
  }
  await render(Arena);
  expect(host.querySelector('canvas').dataset.table).toBe('?tableId=A');
  await act(async () => fail());
  expect(host.querySelector('canvas')).toBeNull();
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(dispose).toHaveBeenCalledOnce();
  await render(Arena, '?tableId=B');
  expect(host.querySelector('canvas').dataset.table).toBe('?tableId=B');
});

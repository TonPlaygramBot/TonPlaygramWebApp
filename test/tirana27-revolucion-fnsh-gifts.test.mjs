import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  collectFnshGift, fnshGifts, readFnshGifts
} from '../webapp/src/games/tiranastreets-november/revolucion/fnshGifts.mjs';

const prefix = 'tirana27.revolucion.fnsh.v1.';
function storage() {
  const data = new Map();
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
}

test('FNSH pickups persist once across refresh and independent tabs without changing account or story saves', () => {
  const disk = storage();
  disk.setItem('accountId', 'unchanged');
  disk.setItem('tirana27.revolucion.v1', 'unchanged');
  const first = readFnshGifts(disk), second = readFnshGifts(disk);
  assert.equal(collectFnshGift(first, 'baton', disk), true);
  assert.equal(collectFnshGift(second, 'shield', disk), true);
  assert.deepEqual(second.owned, ['shield', 'baton']);
  assert.equal(collectFnshGift(first, 'shield', disk), false);
  assert.equal(collectFnshGift(first, 'shield', disk), false);
  assert.deepEqual(readFnshGifts(disk), { owned: ['shield', 'baton'], storeFailed: false });
  assert.deepEqual([...disk.data], [
    ['accountId', 'unchanged'], ['tirana27.revolucion.v1', 'unchanged'],
    [prefix + 'baton', '1'], [prefix + 'shield', '1']
  ]);
  assert.equal(collectFnshGift(second, 'spray', disk), true);
  assert.deepEqual(readFnshGifts(disk).owned, ['shield', 'baton', 'spray']);
});

test('only catalog IDs and exact device markers count, never free-form metadata', () => {
  const disk = storage();
  disk.setItem(prefix + 'shield', '{"name":"forged gift","price":999}');
  disk.setItem(prefix + 'baton', 'true');
  disk.setItem(prefix + 'spray', '1');
  disk.setItem(prefix + 'unknown', '1');
  const book = readFnshGifts(disk);
  assert.deepEqual(book.owned, ['spray']);
  disk.setItem = assert.fail;
  for (const id of [null, '', 'constructor', '__proto__', ['shield'], 'accountId', 'unknown', 'spray']) {
    assert.equal(collectFnshGift(book, id, disk), false);
  }
  assert.deepEqual(book, { owned: ['spray'], storeFailed: false });
});

test('disabled storage, a full quota and silent write failures keep the reward in memory until a retry', () => {
  const disk = storage();
  const blocked = () => { throw new Error('Storage unavailable'); };
  for (const bad of [{ getItem: blocked }, { ...disk, setItem: blocked }, { ...disk, setItem() {} }]) {
    disk.data.clear();
    const book = readFnshGifts(bad);
    assert.equal(collectFnshGift(book, 'shield', bad), true);
    assert.equal(collectFnshGift(book, 'shield', bad), false);
    assert.deepEqual(book, { owned: ['shield'], storeFailed: true });
    assert.equal(collectFnshGift(book, 'baton', disk), true);
    assert.deepEqual(book, { owned: ['shield', 'baton'], storeFailed: false });
    assert.deepEqual(readFnshGifts(disk), book);
  }
});

test('each gift has a distinct, self-contained local icon', async () => {
  assert.equal(new Set(fnshGifts.map(g => g.thumbnail)).size, 3);
  for (const gift of fnshGifts) {
    const svg = await readFile(new URL('../webapp/public' + gift.thumbnail, import.meta.url), 'utf8');
    assert.ok(svg.includes('<title>' + gift.name + '</title>'));
    assert.doesNotMatch(svg, /<script|<image|href=["'](?!#)/i);
  }
});

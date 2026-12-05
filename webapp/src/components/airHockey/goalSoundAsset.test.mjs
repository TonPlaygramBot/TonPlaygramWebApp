import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Air Hockey goal playback points to a bundled MP3', () => {
  const source = readFileSync(new URL('../AirHockey3D.jsx', import.meta.url), 'utf8');
  const match = /audioRef\.current\.goal = new Audio\('([^']+)'\)/.exec(source);
  assert.ok(match, 'goal playback must configure a local audio asset');
  assert.match(match[1], /^\/assets\/sounds\/[^/]+\.mp3$/);
  const asset = readFileSync(new URL('../../../public' + match[1], import.meta.url));
  assert.ok(asset.length > 1024, 'bundled sound must contain audio data');
  assert.ok(asset.subarray(0, 3).toString() === 'ID3' ||
    (asset[0] === 0xff && (asset[1] & 0xe0) === 0xe0), 'expected an MPEG audio file');
});

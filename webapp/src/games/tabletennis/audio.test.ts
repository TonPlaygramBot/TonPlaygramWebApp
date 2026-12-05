import {afterEach, expect, it, vi} from 'vitest';
import {TableTennisAudio} from './audio';

function fixture() {
  const outputs: any[] = [];
  const pans: any[] = [];
  const automation = {value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn()};
  const node = () => ({connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn()});
  const destination = {};
  class Context {
    currentTime = 0;
    sampleRate = 1000;
    state = 'running';
    destination = destination;
    resume = vi.fn(async () => {});
    close = vi.fn(async () => {});
    createGain() {
      const n = {...node(), gain: {...automation}};
      outputs.push(n);
      return n;
    }
    createStereoPanner() {
      const n = {...node(), pan: {value: 0}};
      pans.push(n);
      return n;
    }
    createOscillator() { return {...node(), frequency: automation}; }
    createBuffer() { return {getChannelData: () => new Float32Array(80)}; }
    createBufferSource() { return node(); }
    createBiquadFilter() { return {...node(), frequency: {value: 0}, Q: {value: 0}}; }
  }
  vi.stubGlobal('window', {AudioContext: Context});
  return {audio: new TableTennisAudio(), outputs, pans, destination};
}

afterEach(() => vi.unstubAllGlobals());

it('routes active point and win effects through the same instant mute control', () => {
  const {audio, outputs, pans, destination} = fixture();
  audio.unlock();
  const master = outputs[0];
  audio.play('point');
  audio.play('win');
  expect(master.connect).toHaveBeenCalledWith(destination);
  for (const pan of pans) expect(pan.connect).toHaveBeenCalledWith(master);
  audio.enabled = false;
  expect(master.gain.value).toBe(0);
  audio.play('bounce');
  expect(pans).toHaveLength(2);
  audio.enabled = true;
  expect(master.gain.value).toBe(1);
  audio.play('hit');
  expect(pans[2].connect).toHaveBeenCalledWith(master);
  audio.dispose();
  expect(master.disconnect).toHaveBeenCalledOnce();
});

it('keeps audio muted when the first browser gesture creates the audio context', () => {
  const {audio, outputs, pans} = fixture();
  audio.enabled = false;
  audio.unlock();
  expect(outputs[0].gain.value).toBe(0);
  audio.play('serve');
  expect(pans).toHaveLength(0);
  audio.dispose();
});

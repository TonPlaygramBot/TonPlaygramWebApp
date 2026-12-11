import type { ArtCue } from './artActions.mjs';

const phrases = {
  rally: [294, 392, 440],
  pickup: [880, 1175],
  objective: [440, 587, 740, 880],
  warning: [330, 330],
  hit: [135],
  win: [294, 440, 587, 740, 880, 1175],
  lose: [349, 294, 220, 147]
};

const starNotes = { star1: 587, star2: 740, star3: 880 };
type Cue = keyof typeof phrases | ArtCue | 'cheer' | 'encore'
  | 'laser' | 'sling' | keyof typeof starNotes | 'neon' | 'splash';

export class MarchAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private crowd?: GainNode;
  private noise?: AudioBuffer;
  private art?: AudioBuffer;
  private artRequest?: AbortController;
  private burst = 0;
  private enabled = false;
  private nextBeat = 0;
  private beat = 0;

  // Called from a user gesture. Audio can be unavailable in embedded browsers.
  enable(on: boolean) {
    if (!on) {
      this.enabled = false;
      if (this.master) this.master.gain.value = 0;
      void this.ctx?.suspend().catch(() => {});
      return;
    }
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);

        // A low band of voices behind the drums, using the same noise as the snare.
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const bed = ctx.createBufferSource();
        bed.buffer = this.noise;
        bed.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 460;
        this.crowd = ctx.createGain();
        this.crowd.gain.value = 0;
        bed.connect(band).connect(this.crowd).connect(this.master);
        bed.start();
        void this.loadArt(ctx);
      }
      this.master!.gain.value = 0.55;
      this.enabled = true;
      void this.ctx.resume().catch(() => {});
    } catch {
      this.dispose();
    }
  }

  private async loadArt(ctx: AudioContext) {
    try {
      const request = this.artRequest = new AbortController();
      const response = await fetch('/assets/tirana-streets/revolucion/audio/street-art.mp3', {
        signal: request.signal
      });
      if (!response.ok) return;
      const bank = await ctx.decodeAudioData(await response.arrayBuffer());
      if (!request.signal.aborted && bank.duration >= 6.9) this.art = bank;
    } catch {
      // The synthesized cues below also work offline and during the download.
    }
  }

  private note(at: number, hz: number, length: number, volume: number, endHz = hz) {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.master!);
    let source: AudioScheduledSourceNode;
    if (hz) {
      const tone = ctx.createOscillator();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(hz, at);
      tone.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.45);
      source = tone;
    } else {
      const snare = ctx.createBufferSource();
      snare.buffer = this.noise!;
      source = snare;
    }
    source.connect(gain);
    source.start(at);
    source.stop(at + length);
  }

  tick(timeSeconds: number, intensity: number) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now + 0.06 < this.nextBeat) return;
    const beat = Math.max(this.nextBeat, now);
    this.nextBeat = beat + 60 / (90 + intensity * 36);
    this.crowd!.gain.setTargetAtTime(0.14 + 0.1 * intensity + 0.04 * Math.sin(timeSeconds * 2), beat, 0.22);
    if (this.beat++ % 2 === 0) this.note(beat, 156, 0.3, 0.36, 58);
    else this.note(beat, 0, 0.19, 0.14);
    if (intensity > 0.5) this.note((beat + this.nextBeat) / 2, 0, 0.08, 0.055);
  }

  cue(name: Cue) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // One-second slots for two wet splashes followed by five display bursts.
    if (this.art && (name === 'egg' || name === 'tomato' || name === 'firework')) {
      const slot = name === 'egg' ? 0 : name === 'tomato' ? 1 : 2 + this.burst++ % 5;
      const source = this.ctx.createBufferSource();
      source.buffer = this.art;
      source.connect(this.master!);
      source.start(now, slot, 1);
      return;
    }
    // Tiny pitch slides and short slices of the drum noise for street art.
    switch (name) {
      case 'splash':
        if (this.art) {
          const water = this.ctx.createBufferSource();
          water.buffer = this.art;
          water.playbackRate.value = .78;
          water.connect(this.master!);
          water.start(now, 0, .59);
        }
        this.note(now, 0, .28, .16);
        this.note(now + .075, 0, .48, .08);
        return;
      case 'laser':
        this.note(now, 294, .36, .16, 587);
        this.note(now + .045, 440, .36, .13, 880);
        this.note(now + .09, 740, .36, .09, 1480);
        return;
      case 'sling':
        this.note(now, 587, .12, .18, 330);
        this.note(now + .052, 330, .3, .19, 440);
        this.note(now + .12, 880, .22, .06);
        return;
      // The campaign clock triggers each pop as its star lights up.
      case 'star1':
      case 'star2':
      case 'star3': {
        const hz = starNotes[name];
        this.note(now, hz, .24, .2);
        this.note(now, hz * 1.5, .09, .08, hz * 2);
        return;
      }
      case 'neon':
        this.note(now, starNotes.star3, .38, .22);
        this.note(now + .055, 1175, .42, .16);
        this.note(now + .11, 1480, .4, .12);
        this.note(now + .165, 1760, .36, .08);
        return;
      case 'cheer':
      case 'encore':
        // Short, layered crowd claps. Each cue is driven by the campaign clock.
        this.note(now, 0, .095, .25);
        this.note(now + .018, 0, .12, .14);
        this.note(now, 182, .23, .32, 64);
        if (name === 'encore') {
          this.note(now, 587, .32, .18);
          this.note(now + .09, 880, .4, .16);
        }
        return;
      case 'toss':
        this.note(now, 310, .18, .12, 790);
        this.note(now + .025, 0, .12, .045);
        return;
      case 'egg':
      case 'tomato': {
        const pitch = name === 'egg' ? 530 : 320;
        this.note(now, 0, .12, .13);
        this.note(now, pitch, .18, .25, 88);
        this.note(now + .065, pitch * .7, .14, .14, 135);
        return;
      }
      case 'stone':
        this.note(now, 0, .18, .09);
        this.note(now + .035, 143, .23, .15, 67);
        this.note(now + .08, 0, .31, .056);
        return;
      case 'flour':
        // A soft paper thump followed by the quieter powder settling.
        this.note(now, 148, .16, .17, 60);
        this.note(now + .016, 0, .21, .086);
        this.note(now + .084, 0, .52, .048);
        return;
      case 'flame':
        // Let the glass chime ring over the paper's soft rustle.
        this.note(now, 0, .12, .045);
        this.note(now + .055, 1047, .62, .09);
        this.note(now + .055, 2380, .32, .032);
        this.note(now + .06, 3394, .17, .014);
        return;
      case 'firework':
        this.note(now, 0, .25, .1);
        this.note(now, 660, .21, .16, 880);
        this.note(now + .055, 1175, .28, .12);
        this.note(now + .12, 1760, .36, .09);
        return;
    }
    const ending = name === 'win' || name === 'lose';
    if (ending) {
      this.crowd!.gain.cancelScheduledValues(now);
      this.crowd!.gain.setTargetAtTime(0, now, 0.2);
    }
    const step = ending ? 0.19 : name === 'warning' ? 0.15 : 0.09;
    phrases[name].forEach((hz, i) => {
      this.note(now + i * step, hz, ending ? 0.65 : 0.28, 0.29, name === 'hit' ? 44 : hz);
    });
  }

  dispose() {
    this.enabled = false;
    this.artRequest?.abort();
    this.artRequest = this.art = undefined;
    this.burst = 0;
    void this.ctx?.close().catch(() => {});
    this.ctx = this.master = this.noise = this.crowd = undefined;
    this.nextBeat = this.beat = 0;
  }
}

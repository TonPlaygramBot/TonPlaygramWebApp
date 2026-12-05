// The Chess gift animation and purchase are independent of optional playback.
const CHARACTER = {
  coffee_boost: { start: 4, duration: 4000 },
  magic_trick: { duration: 4000 },
  fireworks: { duration: 6000 },
  surprise_box: { duration: 5000 },
  bullseye: { delay: 2500 },
};
export function createChessGiftAudio({
  createAudio = (url) => new Audio(url),
  schedule = setTimeout,
  cancel = clearTimeout,
} = {}) {
  const active = new Set();
  const stop = (entry) => {
    if (!active.delete(entry)) return;
    if (entry.pending !== null) cancel(entry.pending);
    if (entry.cutoff !== null) cancel(entry.cutoff);
    entry.audio.removeEventListener('ended', entry.ended);
    entry.audio.removeEventListener('error', entry.ended);
    try { entry.audio.pause(); } catch {}
  };
  return {
    play(id, url, volume) {
      if (!url) return;
      let audio;
      try { audio = createAudio(url); } catch { return; }
      const cue = Object.hasOwn(CHARACTER, id) ? CHARACTER[id] : {};
      const entry = { audio, volume, pending: null, cutoff: null, ended: () => stop(entry) };
      active.add(entry);
      audio.addEventListener('ended', entry.ended);
      audio.addEventListener('error', entry.ended);
      const begin = () => {
        entry.pending = null;
        if (!active.has(entry)) return;
        try {
          audio.volume = Math.max(0, Math.min(1, entry.volume));
          if (cue.start) audio.currentTime = cue.start;
          Promise.resolve(audio.play()).catch(() => stop(entry));
          if (cue.duration) entry.cutoff = schedule(() => stop(entry), cue.duration);
        } catch { stop(entry); }
      };
      if (cue.delay) entry.pending = schedule(begin, cue.delay);
      else begin();
    },
    stopAll() { for (const entry of active) stop(entry); },
    setVolume(volume) {
      for (const entry of active) {
        entry.volume = volume;
        entry.audio.volume = Math.max(0, Math.min(1, volume));
      }
    },
  };
}

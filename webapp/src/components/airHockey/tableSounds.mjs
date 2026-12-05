const cues = {
  hit: [0, 700, 1],
  goal: [0, 2000, 1],
  whistle: [0, 2000, 1],
  post: [0.15, 1000, 0.7]
};

export function createAirHockeyTableSounds({
  readClip, isMuted, isReady, getVolume,
  defer = setTimeout, cancel = clearTimeout
}) {
  const active = new Map();
  return {
    play(id) {
      if (!Object.hasOwn(cues, id) || isMuted() || !isReady()) return;
      const clip = readClip(id);
      if (!clip) return;
      const previous = active.get(id);
      if (previous) {
        cancel(previous.timeout);
        if (previous.clip !== clip) previous.clip.pause();
      }
      const [start, duration, level] = cues[id];
      clip.volume = Math.min(1, getVolume() * level);
      clip.currentTime = start;
      const scheduled = { clip, timeout: null };
      active.set(id, scheduled);
      scheduled.timeout = defer(() => {
        if (active.get(id) !== scheduled) return;
        active.delete(id);
        clip.pause();
        clip.currentTime = start;
      }, duration);
      void clip.play()?.catch(() => {});
    },
    stop() {
      const pending = [...active.values()];
      active.clear();
      for (const { clip, timeout } of pending) {
        cancel(timeout);
        clip.pause();
      }
    }
  };
}

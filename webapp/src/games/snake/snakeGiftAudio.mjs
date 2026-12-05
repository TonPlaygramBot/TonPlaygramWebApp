// Keep sent-gift playback isolated from board sounds and gift animation.
const CUES = {
  coffee_boost: { offset: 4, duration: 4000 },
  magic_trick: { duration: 4000 },
  fireworks: { duration: 6000 },
  surprise_box: { duration: 5000 },
  bullseye: { delay: 2500 },
};

export function createSnakeGiftAudio({
  isMuted,
  getVolume,
  createAudio = (url) => new Audio(url),
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  const active = new Set();

  function stop(entry) {
    if (!active.delete(entry)) return;
    if (entry.timer !== null) cancel(entry.timer);
    if (entry.audio) {
      entry.audio.removeEventListener('ended', entry.finish);
      entry.audio.removeEventListener('error', entry.finish);
      entry.audio.pause();
    }
  }

  function queue(url, { delay = 0, offset = 0, duration = 0 } = {}) {
    if (!url || isMuted()) return;
    const entry = { audio: null, timer: null, finish: () => stop(entry) };
    active.add(entry);

    const start = () => {
      entry.timer = null;
      if (!active.has(entry)) return;
      if (isMuted()) return stop(entry);
      try {
        const audio = createAudio(url);
        entry.audio = audio;
        audio.addEventListener('ended', entry.finish);
        audio.addEventListener('error', entry.finish);
        audio.volume = getVolume();
        if (offset) audio.currentTime = offset;
        if (duration) entry.timer = schedule(entry.finish, duration);
        Promise.resolve(audio.play()).catch(entry.finish);
      } catch {
        stop(entry);
      }
    };

    if (delay) entry.timer = schedule(start, delay);
    else start();
  }

  return {
    play(id, url, bombUrl) {
      if (id === 'laugh_bomb') {
        queue(bombUrl);
        queue('/assets/sounds/Haha.mp3', { duration: 5000 });
      } else {
        queue(url, Object.hasOwn(CUES, id) ? CUES[id] : undefined);
      }
    },
    stopAll() {
      for (const entry of active) stop(entry);
    },
    syncVolume() {
      for (const entry of active) {
        if (entry.audio) entry.audio.volume = getVolume();
      }
    },
  };
}

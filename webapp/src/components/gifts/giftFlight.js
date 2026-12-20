import { gearFor } from './gameGear.js';
import { gameThumbnail, fallbackToken } from './gameToken.js';
import './giftFlight.css';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (t) => t * t * (3 - 2 * t);

// Keep the token out of the line between the seats while it's largest.
// Re-evaluate the endpoint against the current HUD rather than the old camera.
function bend(start, end, width, height) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const arc = clamp(length * 0.25, 38, Math.min(width, height) * 0.24);
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const sign = horizontal ? (start.y + end.y < height ? 1 : -1) : start.x + end.x < width ? 1 : -1;
  return horizontal ? { x: 0, y: arc * sign } : { x: arc * sign, y: 0 };
}

export function sampleGiftArc(start, end, t, width, height, offset = bend(start, end, width, height)) {
  const u = smooth(clamp(t, 0, 1));
  const lift = 4 * u * (1 - u);
  const x = start.x + (end.x - start.x) * u + offset.x * lift;
  const y = start.y + (end.y - start.y) * u + offset.y * lift;
  const radius = 14 + 18 * lift;
  return {
    x: clamp(x, radius, width - radius),
    y: clamp(y, radius, height - radius),
    scale: radius / 24
  };
}

export function giftAnchor(index) {
  if (!Number.isSafeInteger(index) || index < 0) return null;
  const seat = document.querySelector(
    `[data-gift-seat="${index}"],[data-player-index="${index}"],[data-snooker-player="${index}"]`
  );
  return (
    seat?.querySelector('.seat-badge-core, .avatar-timer-avatar, .score-avatar, .four-player-avatar, img') ??
    seat
  );
}

function center(element) {
  if (!element?.isConnected) return null;
  const { left, top, width, height } = element.getBoundingClientRect();
  const x = left + width / 2,
    y = top + height / 2;
  if (!(width > 0 && height > 0 && x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight))
    return null;
  return { x, y };
}

let endFlight;
export function flyGift({ from, to, gift, name, practice }) {
  endFlight?.();
  if (document.hidden) return;
  const profile = gearFor(gift.id);
  const destination = giftAnchor(to);
  const start = center(giftAnchor(from));
  const target = center(destination);
  const root = document.createElement('div');
  root.className = 'tpg-flight';
  root.setAttribute('role', 'status');
  root.style.setProperty('--token-edge', gift.accent);
  const icon = document.createElement('img');
  const thumbnail = gameThumbnail(gift);
  icon.style.objectPosition = thumbnail.position;
  icon.addEventListener('error', () => fallbackToken(icon, gift), { once: true });
  icon.src = thumbnail.src;
  icon.alt = '';
  icon.draggable = false;
  const caption = document.createElement('span');
  caption.textContent = (practice ? 'Cheered ' : 'Sent ' + profile.title + ' to ') + name;
  const burst = document.createElement('i');
  burst.setAttribute('aria-hidden', 'true');
  root.append(icon, caption, burst);
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let frame,
    timeout,
    stopped = false,
    began;
  function finish() {
    if (stopped) return;
    stopped = true;
    if (frame != null) window.cancelAnimationFrame(frame);
    window.clearTimeout(timeout);
    motion?.removeEventListener?.('change', finish);
    window.removeEventListener('pagehide', finish);
    document.removeEventListener('visibilitychange', finish);
    root.remove();
    if (endFlight === finish) endFlight = undefined;
  }
  endFlight = finish;
  function receipt() {
    root.classList.add('tpg-flight-receipt');
    icon.style.removeProperty('transform');
    icon.style.removeProperty('opacity');
    window.clearTimeout(timeout);
    timeout = window.setTimeout(finish, 1050);
  }
  document.body.appendChild(root);
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', finish);
  motion?.addEventListener?.('change', finish);
  if (!start || !target || motion?.matches || !window.requestAnimationFrame) {
    receipt();
    return finish;
  }
  const roll = ['wheel', 'ball', 'eight', 'die'].includes(profile.model);
  const flip = ['chip', 'tiles', 'cards', 'crown'].includes(profile.model);
  const travel =
    gift.id === 'bullseye'
      ? 2500
      : clamp(650 + 0.45 * Math.hypot(target.x - start.x, target.y - start.y), 720, 1040);
  // Lock the curve side at takeoff so a seat crossing the midline cannot flip the arc.
  const offset = bend(start, target, window.innerWidth, window.innerHeight);
  const spin = target.x < start.x ? -1 : 1;
  function draw(now) {
    if (stopped) return;
    began ??= now;
    const t = now - began;
    const impact = clamp((t - travel) / 420, 0, 1);
    if (impact >= 1) return finish();
    const end = center(destination);
    if (!end) return receipt();
    const phase = clamp(t / travel, 0, 1);
    const p = sampleGiftArc(start, end, phase, window.innerWidth, window.innerHeight, offset);
    const lift = Math.sin(phase * Math.PI);
    const turn = roll ? spin * 360 * smooth(phase) : spin * lift * 22;
    const swing = flip ? 52 * Math.sin(phase * 2 * Math.PI) : 0;
    const scale = p.scale + 0.21 * Math.sin(Math.PI * Math.sqrt(impact));
    icon.style.transform = `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%) perspective(160px) rotateY(${swing}deg) rotate(${turn}deg) scale(${scale})`;
    icon.style.opacity = String(Math.min(1, phase * 8) * (1 - smooth(impact)));
    if (impact > 0) {
      burst.style.transform = `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%) scale(${0.5 + 1.25 * Math.sqrt(impact)})`;
      burst.style.opacity = String(1 - impact);
    }
    frame = window.requestAnimationFrame(draw);
  }
  timeout = window.setTimeout(finish, travel + 1200);
  draw(window.performance.now());
  return finish;
}

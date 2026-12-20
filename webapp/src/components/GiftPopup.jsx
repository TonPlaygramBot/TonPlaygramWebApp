import React, { useEffect, useRef } from 'react';
import QuickGifts from './gifts/QuickGifts.jsx';
import { gameTokenUrl } from './gifts/gameToken.js';
import { flyGift } from './gifts/giftFlight.js';
import { createGiftAudio } from './gifts/giftPlayback.mjs';
import { giftSounds } from '../utils/giftSounds.js';
import { getGameVolume, isGameMuted } from '../utils/sound.js';

export default function GiftPopup({
  open,
  onClose,
  players = [],
  recipient,
  senderIndex = 0,
  onGiftSent,
  title,
  seatFlight = Boolean(onGiftSent),
  muted = false,
  bombSound
}) {
  const cancelFlight = useRef(null);
  const playback = useRef(null);
  useEffect(() => {
    if (muted) playback.current?.stopAll();
  }, [muted]);
  useEffect(() => {
    function stop() {
      cancelFlight.current?.();
      playback.current?.stopAll();
    }
    function settings() {
      if (isGameMuted()) playback.current?.stopAll();
      else playback.current?.syncVolume();
    }
    function visibility() {
      if (document.hidden) stop();
    }
    window.addEventListener('gameMuteChanged', settings);
    window.addEventListener('gameVolumeChanged', settings);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stop();
      window.removeEventListener('gameMuteChanged', settings);
      window.removeEventListener('gameVolumeChanged', settings);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  if (!open) return null;
  const complete = ({ gift, playerIndex, name, practice }) => {
    if (document.hidden) return;
    const event = { from: senderIndex, to: playerIndex, gift, name, practice };
    if (seatFlight && !recipient && playerIndex != null) {
      cancelFlight.current = flyGift(event);
    }
    if (onGiftSent && playerIndex != null) {
      // Keep the game's sound controller and its mute settings.
      onGiftSent({ ...event, gift: { ...gift, icon: gameTokenUrl(gift) } });
    } else if (!muted && giftSounds[gift.id] && !isGameMuted()) {
      playback.current ??= createGiftAudio({ isMuted: isGameMuted, getVolume: getGameVolume });
      playback.current.stopAll();
      playback.current.play(gift.id, giftSounds[gift.id], bombSound || giftSounds[gift.id]);
    }
  };
  return (
    <QuickGifts
      title={title}
      players={players}
      recipient={recipient}
      senderIndex={senderIndex}
      seatFlight={seatFlight}
      onClose={onClose}
      onComplete={complete}
    />
  );
}

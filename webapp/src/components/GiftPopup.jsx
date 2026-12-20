import React from 'react';
import QuickGifts from './gifts/QuickGifts.jsx';
import { gameTokenUrl } from './gifts/gameToken.js';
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
  seatFlight = Boolean(onGiftSent)
}) {
  if (!open) return null;
  const complete = ({ gift, playerIndex, practice }) => {
    if (onGiftSent && playerIndex != null) {
      // Each arena owns its seat anchor, audio and flight timing.
      onGiftSent({
        from: senderIndex,
        to: playerIndex,
        gift: { ...gift, icon: gameTokenUrl(gift) },
        practice
      });
    } else if (giftSounds[gift.id] && !isGameMuted()) {
      const audio = new Audio(giftSounds[gift.id]);
      audio.volume = getGameVolume();
      audio.play().catch(() => {});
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

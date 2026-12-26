import React, { useEffect, useRef } from 'react';
import { gearFor } from './gameGear.js';
import { gameThumbnail, fallbackToken } from './gameToken.js';
import { attachGameTool } from './touchFeedback.js';
import './giftToolPreview.css';

const gestures = {
  tap: 'Tap inside the grid with one or more fingers.',
  drag: 'Swipe across the grid to draw a trail.',
  hold: 'Press and hold inside the grid to time your touch.'
};

export default function GiftToolPreview({ gift }) {
  const host = useRef(null);
  const { label, title, game, tool } = gearFor(gift.id);
  const image = gameThumbnail(gift);
  useEffect(() => attachGameTool(host.current, gift, { preview: true }), [gift]);
  return (
    <div className="tpg-tool-demo" style={{ '--demo-tint': gift.color }}>
      <div className="tpg-demo-heading">
        <img
          key={gift.id}
          src={image.src}
          alt=""
          style={{ objectPosition: image.position }}
          onError={(event) => fallbackToken(event.currentTarget, gift)}
        />
        <div>
          <small>
            {game} · {title}
          </small>
          <strong>{label}</strong>
        </div>
      </div>
      <div className="tpg-gesture-pad" role="group" aria-label={gestures[tool]} ref={host} />
      <p>{gestures[tool]}</p>
    </div>
  );
}

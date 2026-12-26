import React from 'react';
import BottomLeftIcons from '../../../components/BottomLeftIcons.jsx';
import './TexasTurnControls.css';

export default function TexasTurnControls({
  player, unit, turn, seconds, toCall, minRaise, maxRaise, sliderValue, raiseAmount,
  undoDisabled, onAction, onRaise, onAllIn, onUndo, onSlide, onVideo, onGift, onTopUp
}) {
  const price = value => `${Math.round(value)} ${unit}`;
  const raiseLabel = toCall > 0 ? 'Raise' : 'Bet';
  const callLabel = toCall > 0 ? 'Call' : 'Check';
  const mayRaise = maxRaise > 0;
  return (
    <div className="texas-hud">
      <div className="texas-player">
        <BottomLeftIcons showInfo={false} onGift={onGift} order={['mute', 'gift']}
          className="texas-tools" buttonClassName="texas-tool"
          iconClassName="texas-tool-symbol" labelClassName="texas-tool-label" />
        <button type="button" data-self-player="true" className="texas-video"
          aria-label="Turn on live avatar video" onClick={onVideo}>
          <span className="seat-badge-core">{player?.avatar
            ? <img src={player.avatar} alt="You" /> : '🙂'}</span>
        </button>
        <div className="texas-identity">
          <strong>{player?.name || 'You'}</strong>
          <span>{price(player?.chips ?? 0)}</span>
        </div>
        {turn != null && <span role="timer" aria-label="Time remaining"
          className="texas-clock" data-urgent={seconds <= 5}>{seconds}s</span>}
        {onTopUp && <button type="button" className="texas-funds" onClick={onTopUp}
          aria-label="Top up poker chips from TPG account">+ TPG</button>}
      </div>
      {turn != null && (
        <div className="texas-turn" key={turn} role="group" aria-label="Your poker turn">
          {mayRaise && (
            <div className="texas-sizing">
              <button type="button" onClick={onUndo} disabled={undoDisabled}>Undo</button>
              <div className="texas-range">
                <input type="range" aria-label={raiseLabel + ' amount'} aria-valuetext={price(raiseAmount)}
                  min={0} max={Math.round(maxRaise)} step={1} value={sliderValue}
                  onChange={event => onSlide(Number(event.target.value))} />
                <div><span>Min {price(minRaise)}</span><span>Max {price(maxRaise)}</span></div>
              </div>
            </div>
          )}
          <div className="texas-actions">
            <button type="button" className="texas-fold" onClick={() => onAction('fold')}>Fold</button>
            <button type="button" className="texas-call" onClick={() => onAction(toCall > 0 ? 'call' : 'check')}>
              {callLabel}{toCall > 0 && <small>{price(toCall)}</small>}
            </button>
            {mayRaise && <>
              <button type="button" className="texas-raise" onClick={onRaise} disabled={raiseAmount <= 0}>
                {raiseLabel}<small>{price(raiseAmount)}</small>
              </button>
              <button type="button" className="texas-all" onClick={onAllIn}>All-in</button>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}

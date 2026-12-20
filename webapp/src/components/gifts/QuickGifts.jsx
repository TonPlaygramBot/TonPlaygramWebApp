import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendGift } from '../../utils/api.js';
import { ensureAccountId } from '../../utils/telegram.js';
import { gearFor, gameAt, giftsFor, recipients } from './gameGear.js';
import { gameTokenUrl } from './gameToken.js';
import { createGiftCheckout, formatGiftPrice } from './giftCheckout.js';
import GiftDialog from './GiftDialog.jsx';
import './quickGifts.css';

export function GameToken({ gift, className = '', alt = '' }) {
  return (
    <img
      alt={alt}
      className={`game-token ${className}`}
      src={gameTokenUrl(gift)}
      decoding="async"
      draggable={false}
    />
  );
}

export default function QuickGifts({
  title,
  players,
  recipient,
  senderIndex,
  onClose,
  onComplete,
  seatFlight
}) {
  const slug = gameAt(window.location.pathname);
  const items = useMemo(() => giftsFor(slug), [slug]);
  const seats = recipients(players, senderIndex, recipient);
  const [selected, select] = useState(null);
  const [manual, setManual] = useState('');
  const [other, setOther] = useState(false);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [sent, setSent] = useState(null);
  const alive = useRef(true),
    pending = useRef(false),
    close = useRef(onClose);
  close.current = onClose;
  const latest = useRef(seats);
  latest.current = seats;
  const checkout = useMemo(() => createGiftCheckout(sendGift), []);
  const outside = other || !seats.length;
  const free = !outside && seats.every((s) => s.practice);
  const profile = gearFor(selected?.id);
  const query = filter.trim().toLowerCase();
  const list = items.filter((g) => {
    const { game, label, title } = gearFor(g.id);
    return `${g.name} ${title} ${game} ${label}`.toLowerCase().includes(query);
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => close.current?.(), 950);
    return () => window.clearTimeout(timer);
  }, [sent]);

  async function deliver(target) {
    if (pending.current || uncertain || !selected) return;
    pending.current = true;
    setBusy(true);
    setError('');
    let result;
    try {
      if (!target.practice) {
        const from = String((await ensureAccountId()) || '').trim();
        if (!alive.current) return;
        if (!from) throw new Error('Sign in before sending a gift.');
        if (from === target.id)
          throw new Error('Choose another account. Buy for yourself in My Account.');
        if (
          !target.manual &&
          !latest.current.some((p) => !p.practice && p.index === target.index && p.id === target.id)
        ) {
          throw new Error('That player has left the table.');
        }
        const response = await checkout({
          fromAccount: from,
          toAccount: target.id,
          giftId: selected.id
        });
        result = response.result;
        if (!result?.success || !result?.giftId)
          throw new Error('Delivery unconfirmed. Check your history before sending again.');
        window.dispatchEvent(new Event('tpgBalanceUpdated'));
        window.dispatchEvent(new CustomEvent('tpg:gifts-updated', { detail: { accountId: from } }));
      }
    } catch (err) {
      pending.current = false;
      if (alive.current) {
        setBusy(false);
        const message = err?.message || 'Delivery unconfirmed. Check your history.';
        setError(message);
        setUncertain(/unconfirmed|could not be confirmed/i.test(message));
      }
      return;
    }
    if (!alive.current) return;
    setBusy(false);
    if (seatFlight && !recipient && target.index != null && !target.manual) close.current?.();
    else setSent({ gift: selected, target });
    // A failed local effect must never cause a second debit.
    onComplete?.({
      gift: selected,
      playerIndex: target.index,
      recipient: target.id,
      practice: target.practice,
      result
    });
  }

  return (
    <GiftDialog title={title || 'Game gifts'} className="quick-gifts" onClose={onClose} busy={busy}>
      {sent ? (
        <div className="qg-success" role="status">
          <GameToken gift={sent.gift} />
          <strong>
            {sent.target.practice ? 'Cheered' : 'Sent to'} {sent.target.name}
          </strong>
          <span>
            {gearFor(sent.gift.id).title} ·{' '}
            {sent.target.practice ? 'Free reaction' : formatGiftPrice(sent.gift.price) + ' TPG'}
          </span>
        </div>
      ) : (
        <>
          <div className="qg-search">
            <input
              aria-label="Find a game gift"
              type="search"
              placeholder="Search games or gifts"
              disabled={busy || uncertain}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                select(null);
                setError('');
              }}
            />
            {seats.length > 0 && (
              <button
                type="button"
                disabled={busy || uncertain}
                onClick={() => {
                  setOther(!other);
                  setError('');
                }}
              >
                {other ? 'At table' : 'Account ID'}
              </button>
            )}
          </div>
          <div className="qg-grid">
            {list.map((g) => {
              const gear = gearFor(g.id);
              return (
                <button
                  type="button"
                  disabled={busy || uncertain}
                  key={g.id}
                  aria-pressed={g.id === selected?.id}
                  onClick={() => {
                    select(g);
                    setError('');
                  }}
                >
                  <GameToken gift={g} />
                  <small>{gear.game}</small>
                  <strong>{gear.title}</strong>
                  <span>{free ? 'Free' : formatGiftPrice(g.price) + ' TPG'}</span>
                </button>
              );
            })}
            {!list.length && <p>No matching gifts.</p>}
          </div>
          <div className="qg-send">
            {outside && (
              <input
                value={manual}
                disabled={busy || uncertain}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck="false"
                onChange={(e) => setManual(e.target.value)}
                aria-label="Recipient account ID"
                placeholder="Recipient account ID"
              />
            )}
            {!selected ? (
              <p>
                {free
                  ? 'Pick a gift, then cheer a computer player. Free, no collectible.'
                  : 'Pick a gift, then tap the recipient to send.'}
              </p>
            ) : (
              <>
                <p>
                  <b>{profile.title}</b> ·{' '}
                  {free ? 'Free table reaction' : profile.label + ' · ' + profile.hint}
                </p>
                {outside ? (
                  <button
                    disabled={busy || uncertain || !manual.trim()}
                    type="button"
                    onClick={() => deliver({ id: manual.trim(), name: manual.trim(), manual: true })}
                  >
                    Send {formatGiftPrice(selected.price)} TPG gift to {manual.trim() || 'account'}
                  </button>
                ) : (
                  <div className="qg-players">
                    {seats.map((p) => (
                      <button
                        key={`${p.index}-${p.id}`}
                        type="button"
                        disabled={busy || uncertain}
                        onClick={() => deliver(p)}
                      >
                        <strong>{p.name}</strong>
                        <span>
                          {p.practice
                            ? 'Cheer · Free'
                            : 'Send · ' + formatGiftPrice(selected.price) + ' TPG'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {busy && <span role="status">Sending…</span>}
            {error && (
              <p className="gift-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </>
      )}
    </GiftDialog>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAccountInfo, sendGift } from '../../utils/api.js';
import { ensureAccountId, getPlayerId } from '../../utils/telegram.js';
import { gearFor, gameAt, giftsFor, recipients } from './gameGear.js';
import { equipGear, selectedGear } from './gearSelection.js';
import { GIFT_BY_ID } from '../../utils/nftGifts.js';
import { gameThumbnail, fallbackToken } from './gameToken.js';
import { createGiftCheckout, formatGiftPrice } from './giftCheckout.js';
import GiftDialog from './GiftDialog.jsx';
import GiftToolPreview from './GiftToolPreview.jsx';
import './quickGifts.css';

export function GameToken({ gift, className = '', alt = '' }) {
  const thumb = gameThumbnail(gift);
  if (!thumb) return null;
  return (
    <img
      key={gift.id}
      alt={alt}
      className={`game-token ${className}`}
      src={thumb.src}
      style={{ objectPosition: thumb.position }}
      loading="lazy"
      onError={(event) => fallbackToken(event.currentTarget, gift)}
      decoding="async"
      draggable={false}
    />
  );
}

// Separate owned instances from purchase buttons. This view never sends a
// transaction and only queries inventory when the player asks for it.
function MatchTools({ onClose }) {
  const [revision, retry] = useState(0);
  const [inventory, show] = useState(null);
  const [error, report] = useState('');
  useEffect(() => {
    let gone = false;
    show(null);
    report('');
    async function load() {
      const account = await ensureAccountId();
      if (!account || gone) throw new Error();
      const info = await getAccountInfo(account);
      if (gone) return;
      if (
        info?.error ||
        info?.accountId !== account ||
        !Array.isArray(info.gifts) ||
        getPlayerId() !== account
      )
        throw new Error();
      const active = selectedGear(account);
      // One row per design. Keep the exact equipped copy if the player has duplicates.
      const rows = new Map();
      for (const item of info.gifts) {
        if (!item?._id || item.deviceOnly || !gearFor(item.gift)) continue;
        if (!rows.has(item.gift) || item._id === active) rows.set(item.gift, item);
      }
      show({
        account,
        active,
        items: [...rows.values()].sort((a, b) => Number(b._id === active) - Number(a._id === active))
      });
    }
    load().catch(() => {
      if (!gone) report('Could not verify your collection. Check your sign-in.');
    });
    function refresh() {
      retry((n) => n + 1);
    }
    const events = ['tpg:gifts-updated', 'googleProfileUpdated', 'telegramAuthUpdated'];
    events.forEach((e) => window.addEventListener(e, refresh));
    return () => {
      gone = true;
      events.forEach((e) => window.removeEventListener(e, refresh));
    };
  }, [revision]);
  function choose(id) {
    try {
      const { account, active } = inventory;
      if (getPlayerId() !== account || !equipGear(account, id === active ? null : id)) throw new Error();
    } catch {
      report('Could not save this tool. Check your account and storage.');
      return;
    }
    onClose?.();
  }
  return (
    <div className="qg-tools">
      {error ? (
        <div role="alert">
          {error}
          <button className="gift-secondary" type="button" onClick={() => retry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : !inventory ? (
        <p role="status">Loading your tools…</p>
      ) : !inventory.items.length ? (
        <p>No tools yet. Receive a gift or pick one in your account collection.</p>
      ) : (
        <>
          <p>Tap a tool to use it in this match and future games on this device.</p>
          {inventory.items.map((item) => {
            const profile = gearFor(item.gift);
            const active = inventory.active === item._id;
            return (
              <button type="button" key={item._id} aria-pressed={active} onClick={() => choose(item._id)}>
                <GameToken gift={GIFT_BY_ID[item.gift]} />
                <span>
                  <small>
                    {profile.game} · {profile.title}
                  </small>
                  <strong>{profile.label}</strong>
                  {profile.hint}
                </span>
                <b>{active ? 'Remove' : 'Equip'}</b>
              </button>
            );
          })}
        </>
      )}
    </div>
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
  const [trying, tryTool] = useState(false);
  const [tools, openTools] = useState(false);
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
  const roster = JSON.stringify(seats.map(({ index, id, practice }) => [index, id, practice]));
  const lastRoster = useRef(roster);
  useEffect(() => {
    if (lastRoster.current !== roster) {
      lastRoster.current = roster;
      if (!pending.current) {
        tryTool(false);
        select(null);
      }
    }
  }, [roster]);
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
    if (pending.current || uncertain || trying || !selected) return;
    pending.current = true;
    setBusy(true);
    setError('');
    let result;
    try {
      if (!target.practice) {
        const from = String((await ensureAccountId()) || '').trim();
        if (!alive.current) return;
        if (!from) throw new Error('Sign in before sending a gift.');
        if (from === target.id) throw new Error('Choose another account. Buy for yourself in My Account.');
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
    // The account can leave after payment has been submitted. Keep its receipt
    // and never celebrate a different person who inherited the seat.
    const atSeat =
      !target.manual &&
      latest.current.some(
        (p) => p.index === target.index && p.id === target.id && p.practice === target.practice
      );
    if (seatFlight && !recipient && atSeat) close.current?.();
    else setSent({ gift: selected, target });
    // A failed local effect must never cause a second debit.
    onComplete?.({
      gift: selected,
      name: target.name,
      playerIndex: atSeat ? target.index : undefined,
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
          {!recipient && (
            <div className="qg-mode" role="group" aria-label="Game gifts">
              <button
                type="button"
                disabled={busy || uncertain}
                aria-pressed={!tools}
                onClick={() => {
                  tryTool(false);
                  openTools(false);
                }}
              >
                Send gift
              </button>
              <button
                type="button"
                disabled={busy || uncertain}
                aria-pressed={tools}
                onClick={() => {
                  tryTool(false);
                  select(null);
                  openTools(true);
                }}
              >
                My tools
              </button>
            </div>
          )}
          {tools ? (
            <MatchTools onClose={onClose} />
          ) : (
            <>
              {trying && selected && (
                <div className="qg-trial">
                  <GiftToolPreview gift={selected} />
                  <button type="button" onClick={() => tryTool(false)}>
                    ← Back to gifts
                  </button>
                </div>
              )}
              <div className="qg-search" hidden={trying}>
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
                      select(null);
                      setError('');
                    }}
                  >
                    {other ? 'At table' : 'Account ID'}
                  </button>
                )}
              </div>
              <div className="qg-grid" key={query} hidden={trying}>
                {list.map((g) => {
                  const gear = gearFor(g.id);
                  return (
                    <button
                      type="button"
                      disabled={busy || uncertain}
                      key={g.id}
                      style={{ '--qg-tint': g.color }}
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
              <div className="qg-send" hidden={trying}>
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
                <div className="qg-hint">
                  {!selected ? (
                    <p>
                      {free
                        ? 'Pick a gift to cheer a computer player for free.'
                        : 'Pick a gift, then tap a name to send.'}
                    </p>
                  ) : (
                    <>
                      <p>
                        <b>{profile.title}</b> · {free ? 'Free table reaction' : profile.label}
                        {!free && <span>{profile.hint}</span>}
                      </p>
                      {!free && (
                        <button
                          className="qg-try"
                          type="button"
                          disabled={busy || uncertain}
                          onClick={() => tryTool(true)}
                        >
                          Try tool
                        </button>
                      )}
                    </>
                  )}
                </div>
                {outside ? (
                  selected && (
                    <button
                      disabled={busy || uncertain || !manual.trim()}
                      type="button"
                      onClick={() => deliver({ id: manual.trim(), name: manual.trim(), manual: true })}
                    >
                      Send {formatGiftPrice(selected.price)} TPG gift to {manual.trim() || 'account'}
                    </button>
                  )
                ) : (
                  <div className="qg-players">
                    {seats.map((p) => (
                      <button
                        key={`${p.index}-${p.id}`}
                        type="button"
                        className={p.practice ? 'qg-cheer' : 'qg-paid'}
                        disabled={!selected || busy || uncertain}
                        onClick={() => deliver(p)}
                      >
                        <strong>{p.name}</strong>
                        <span>
                          {p.practice
                            ? 'Cheer · Free'
                            : selected
                              ? 'Send · ' + formatGiftPrice(selected.price) + ' TPG'
                              : 'Send gift'}
                        </span>
                      </button>
                    ))}
                  </div>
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
        </>
      )}
    </GiftDialog>
  );
}

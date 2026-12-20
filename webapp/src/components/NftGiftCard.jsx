import React, { useEffect, useRef, useState } from 'react';
import { createAccount, getAccountInfo, convertGifts } from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import { loadGoogleProfile } from '../utils/google.js';
import { NFT_GIFTS, GIFT_BY_ID } from '../utils/nftGifts.js';
import { GameToken } from './gifts/QuickGifts.jsx';
import { gearFor } from './gifts/gameGear.js';
import { equipGear, selectedGear } from './gifts/gearSelection.js';
import { giftConversionQuote } from '../../../shared/giftConversion.js';
import GiftShopPopup from './GiftShopPopup.jsx';
import GiftDialog from './gifts/GiftDialog.jsx';
import { GiftInspection } from './gifts/GiftExperience.jsx';
import { formatGiftPrice } from './gifts/giftCheckout.js';
import './gifts/gifts.css';
export default function NftGiftCard({ accountId: propAccountId }) {
  const [accountId, setAccountId] = useState(propAccountId || ''),
    [gifts, setGifts] = useState([]),
    [loading, setLoading] = useState(true);
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [open, setOpen] = useState(false),
    [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [convertError, setConvertError] = useState(''),
    [revision, setRevision] = useState(0);
  const inFlight = useRef(false);
  const [equipped, setEquipped] = useState(null);
  useEffect(() => {
    setOpen(false);
    setGifts([]);
    setNotice('');
    setPreview(null);
    setConfirm(false);
    setConvertError('');
  }, [accountId]);
  useEffect(() => {
    const update = () => setEquipped(selectedGear(accountId));
    update();
    window.addEventListener('tpg:gear', update);
    return () => window.removeEventListener('tpg:gear', update);
  }, [accountId]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let id = propAccountId || localStorage.getItem('accountId');
        if (!id) {
          const account = await createAccount(getTelegramId(), loadGoogleProfile());
          id = account?.accountId;
          if (id) localStorage.setItem('accountId', id);
        }
        if (!cancelled) {
          setAccountId(id || '');
          if (!id) setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('Sign in to load your gift collection.');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [propAccountId]);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener('tpg:gifts-updated', refresh);
    return () => window.removeEventListener('tpg:gifts-updated', refresh);
  }, []);
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    getAccountInfo(accountId)
      .then((info) => {
        if (info?.error) throw new Error(info.error);
        if (!cancelled) setGifts(Array.isArray(info?.gifts) ? info.gifts : []);
      })
      .catch(() => {
        if (!cancelled) setError('Your collection could not load. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, revision]);
  const closePreview = () => {
    if (inFlight.current) return;
    setPreview(null);
    setConfirm(false);
    setConvertError('');
  };
  const convert = async () => {
    if (inFlight.current || !preview?._id) return;
    inFlight.current = true;
    setBusy(true);
    setConvertError('');
    try {
      const response = await convertGifts(accountId, [preview._id], 'burn');
      if (
        !response?.success ||
        response.error ||
        !response?.conversion ||
        !Array.isArray(response.gifts)
      )
        throw new Error(
          response?.error || 'Conversion could not be confirmed. Check your balance before trying again.'
        );
      setGifts(response.gifts);
      if (selectedGear(accountId) === preview._id) equipGear(accountId, null);
      setPreview(null);
      setConfirm(false);
      setNotice(`Converted · +${formatGiftPrice(response.conversion.net)} TPG`);
      window.dispatchEvent(new Event('tpgBalanceUpdated'));
      window.dispatchEvent(new CustomEvent('tpg:gifts-updated', { detail: { accountId } }));
    } catch (err) {
      setConvertError(
        err?.message || 'Conversion could not be confirmed. Check your balance before trying again.'
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const details = preview ? GIFT_BY_ID[preview.gift] : null;
  const profile = gearFor(preview?.gift);
  const quote = preview && giftConversionQuote([preview]);
  const active = preview && equipped === preview._id;
  const toggle = () => {
    if (!equipGear(accountId, active ? null : preview._id)) {
      setConvertError('Device storage is unavailable.');
      return;
    }
    setNotice(active ? 'Tool removed.' : `${profile.label} equipped for games on this device.`);
    closePreview();
  };
  return (
    <section className="gift-shelf-card" aria-label="Your gift collection">
      <div className="gift-shelf-heading">
        <div>
          <p className="gift-eyebrow">TONPLAYGRAM</p>
          <h3>Game gifts</h3>
        </div>
        <span>{gifts.length} collected</span>
      </div>
      {loading ? (
        <p className="gift-status" role="status">
          Loading your collection…
        </p>
      ) : error ? (
        <div className="gift-error" role="alert">
          {error}
          <button type="button" className="gift-secondary" onClick={() => setRevision((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : gifts.length ? (
        <div className="gift-shelf-items">
          {gifts.map((item, index) => {
            const info = GIFT_BY_ID[item.gift],
              gear = gearFor(item.gift);
            return (
              <button
                type="button"
                key={item._id || index}
                onClick={() => {
                  setPreview(item);
                  setConvertError('');
                  setConfirm(false);
                }}
                aria-label={`View owned ${gear?.title || info?.name || item.gift}`}
              >
                {info && <GameToken gift={info} />}
                <strong>{gear?.title || info?.name || item.gift}</strong>
                <small>{equipped === item._id ? 'Equipped' : gear?.label}</small>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="gift-shelf-empty">
          <div aria-hidden="true">
            {['lucky_dice', 'turbo_kart', 'eight_ball'].map((id) => (
              <GameToken key={id} gift={GIFT_BY_ID[id]} />
            ))}
          </div>
          <p>Collect a game token to see your taps, measure a hold or trace a swipe.</p>
        </div>
      )}
      {notice && (
        <p role="status" className="gift-success">
          {notice}
        </p>
      )}
      <button type="button" className="gift-primary" onClick={() => setOpen(true)}>
        Explore {NFT_GIFTS.length} gifts
      </button>
      <p className="gift-muted">Equip one touch tool at a time or convert a gift to TPG.</p>
      <GiftShopPopup open={open} onClose={() => setOpen(false)} accountId={accountId} />
      {preview && (
        <GiftDialog title="Your game gift" onClose={closePreview} busy={busy}>
          <div className="gift-scroll">
            {details && !confirm && <GiftInspection key={details.id} gift={details} />}
            <div className="gift-inventory-meta">
              <p className="gift-eyebrow">
                {profile?.title || 'Your collection'} · {details?.name || preview.gift}
              </p>
              <h3>{confirm ? 'Convert this gift?' : profile?.label || preview.gift}</h3>
              {convertError && (
                <p role="alert" className="gift-error">
                  {convertError}
                </p>
              )}
              {confirm && quote ? (
                <div className="gift-order-form">
                  <dl className="gift-order-summary">
                    <div>
                      <dt>Recorded price</dt>
                      <dd>{formatGiftPrice(quote.gross)} TPG</dd>
                    </div>
                    <div>
                      <dt>Fee (10%)</dt>
                      <dd>−{formatGiftPrice(quote.fee)} TPG</dd>
                    </div>
                    <div>
                      <dt>You receive</dt>
                      <dd>{formatGiftPrice(quote.net)} TPG</dd>
                    </div>
                  </dl>
                  <p className="gift-muted">
                    This permanently removes the gift and its tool from your collection.
                  </p>
                  <button
                    type="button"
                    className="gift-primary"
                    disabled={busy || !!convertError}
                    onClick={convert}
                  >
                    {busy ? 'Converting…' : `Convert for ${formatGiftPrice(quote.net)} TPG`}
                  </button>
                  <button
                    type="button"
                    className="gift-secondary"
                    disabled={busy}
                    onClick={() => {
                      setConfirm(false);
                      setConvertError('');
                    }}
                  >
                    Keep my gift
                  </button>
                </div>
              ) : (
                <div className="gift-order-form">
                  {profile && (
                    <>
                      <p className="gift-muted">{profile.hint} Works across games on this device.</p>
                      <button
                        type="button"
                        className="gift-gear-equip"
                        disabled={!preview._id}
                        onClick={toggle}
                      >
                        {active ? 'Remove tool' : 'Equip for games'}
                      </button>
                    </>
                  )}
                  {quote && (
                    <button
                      type="button"
                      className="gift-secondary"
                      onClick={() => {
                        setConvertError('');
                        setConfirm(true);
                      }}
                    >
                      Convert gift · {formatGiftPrice(quote.net)} TPG
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </GiftDialog>
      )}
    </section>
  );
}

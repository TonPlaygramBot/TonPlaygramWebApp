import React, { useState, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, Globe, Users, Video } from 'lucide-react';
import GameLobbyHeader from '../../components/GameLobbyHeader.jsx';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { getTelegramFirstName } from '../../utils/telegram.js';
import { ROUNDS } from './fields.mjs';
import './oligarchs.css';

export default function Lobby() {
  const go = useNavigate();
  useTelegramBackButton('/games');
  const ref = useRef(null);
  useLayoutEffect(() => {
    const nav = document.querySelector('.app-bottom-nav');
    if (!nav) return;
    function fit() {
      if (ref.current) ref.current.style.bottom = nav.getBoundingClientRect().height + 'px';
    }
    const obs = new ResizeObserver(fit);
    obs.observe(nav);
    fit();
    return () => obs.disconnect();
  }, []);
  const [online, setOnline] = useState(false),
    [room, setRoom] = useState('quick'),
    [code, setCode] = useState(''),
    [difficulty, setDifficulty] = useState('normal');
  const join = online && room === 'join';
  function launch(e) {
    e.preventDefault();
    if (join && code.length !== 6) return;
    const q = new URLSearchParams({ mode: online ? room : 'ai' });
    if (join) q.set('code', code);
    if (!online) q.set('level', difficulty);
    go('/games/oligarchs?' + q);
  }
  return (
    <div className="olg olg-lobby" ref={ref}>
      <form onSubmit={launch}>
        <div className="olg-row">
          <button
            className="olg-icon"
            aria-label="Kthehu te lojërat"
            type="button"
            onClick={() => go('/games')}
          >
            <ArrowLeft size={20} />
          </button>
          <b>TonPlayGram</b>
          <small>ARENA • 04</small>
        </div>
        <div className="olg-hero">
          <GameLobbyHeader
            slug="oligarchs"
            title="Build your empire"
            description="Bli prona, negocio shkëmbime dhe fito tenderë. Pas 12 raundeve fiton pasuria neto më e lartë."
          />
        </div>
        <div className="olg-row olg-line">
          <Users size={18} />
          <b>{getTelegramFirstName() || 'Ti'}</b>
          <span>4 lojtarë · {ROUNDS} raunde</span>
        </div>
        <div className="olg-panel">
          <h3>Zgjidh kundërshtarët</h3>
          <div className="olg-choices">
            {[false, true].map((o) => (
              <button
                type="button"
                key={String(o)}
                aria-pressed={online === o}
                onClick={() => setOnline(o)}
              >
                {o ? <Globe /> : <Bot />}
                {o ? 'Online' : 'Kundër AI'}
              </button>
            ))}
          </div>
          <h3>{online ? 'Tavolina' : 'Vështirësia'}</h3>
          <div className="olg-actions">
            {Object.entries(
              online
                ? { quick: 'E shpejtë', host: 'Krijo dhomë', join: 'Me kod' }
                : { easy: 'E lehtë', normal: 'Standarde' }
            ).map(([k, v]) => (
              <button
                type="button"
                key={k}
                aria-pressed={(online ? room : difficulty) === k}
                onClick={() => (online ? setRoom(k) : setDifficulty(k))}
              >
                {v}
              </button>
            ))}
          </div>
          {join && (
            <input
              autoCapitalize="characters"
              aria-label="Kodi i dhomës"
              maxLength={6}
              placeholder="Kodi i dhomës"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          )}
          {online && (
            <p>
              <Video size={16} /> Videotelefonatë sipas dëshirës me llogari të verifikuar. Vendet bosh
              plotësohen nga AI.
            </p>
          )}
        </div>
        <button className="olg-gold" disabled={join && code.length !== 6} type="submit">
          {!online
            ? 'Nis lojën'
            : join
              ? 'Hyr në dhomë'
              : room === 'host'
                ? 'Krijo tavolinë'
                : 'Gjej lojtarë'}{' '}
          <ArrowRight size={19} />
        </button>
        <p>Satirë ekonomike · Ngjarje të trilluara · Vetëm kredi loje</p>
      </form>
    </div>
  );
}

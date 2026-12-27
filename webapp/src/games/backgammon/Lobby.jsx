import React, { useState, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, Check, Dices, Users, Video } from 'lucide-react';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { DICE, FINISHES } from './layout.mjs';
import { levels, preferences, remember } from './settings.mjs';
import './backgammon.css';

export default function Lobby() {
  const navigate = useNavigate();
  const lobby = useRef(null);
  useLayoutEffect(() => {
    const nav = document.querySelector('.app-bottom-nav');
    if (!nav) return;
    const fit = () => {
      lobby.current.style.bottom = nav.getBoundingClientRect().height + 'px';
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  const [online, setOnline] = useState(false),
    [mode, setMode] = useState('quick'),
    [code, setCode] = useState('');
  const [options, setOptions] = useState(preferences);
  function update(key, value) {
    const next = { ...options, [key]: value };
    setOptions(next);
    remember(next);
  }
  useTelegramBackButton('/games');
  function group(key, choices) {
    return (
      <div className="bgm-options">
        {Object.entries(choices).map(([k, v]) => (
          <button key={k} type="button" aria-pressed={options[key] === k} onClick={() => update(key, k)}>
            {v.felt && <i style={{ background: v.felt, borderColor: v.points[0] }} />}
            {v.body && <Dices size={18} fill={v.body} color={v.pip} />}
            {v.name ?? v}
          </button>
        ))}
      </div>
    );
  }
  const join = online && mode === 'join';
  return (
    <div ref={lobby} className="bgm bgm-lobby">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (join && code.length !== 6) return;
          const query = new URLSearchParams({ mode: online ? mode : 'ai' });
          if (join) query.set('code', code);
          navigate('/games/backgammon?' + query);
        }}
      >
        <div className="bgm-hero">
          <button
            className="bgm-icon"
            type="button"
            aria-label="Back to games"
            onClick={() => navigate('/games')}
          >
            <ArrowLeft />
          </button>
          <div>
            <small>TONPLAYGRAM &nbsp; / &nbsp; 1 VS 1</small>
            <h1>
              Backgammon <em>Royal</em>
            </h1>
          </div>
        </div>
        <div className="bgm-set">
          <div className="bgm-options bgm-tabs">
            <button type="button" aria-pressed={!online} onClick={() => setOnline(false)}>
              <Bot size={19} />
              Vs AI
            </button>
            <button type="button" aria-pressed={online} onClick={() => setOnline(true)}>
              <Users size={18} />
              Online
            </button>
          </div>
          {online ? (
            <>
              <h2>Free match</h2>
              <div className="bgm-options">
                {Object.entries({ quick: 'Quick match', host: 'Create room', join: 'Join room' }).map(
                  ([id, title]) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setMode(id)}
                      aria-pressed={mode === id}
                    >
                      {title}
                    </button>
                  )
                )}
              </div>
              {join && (
                <input
                  placeholder="Room code"
                  aria-label="Room code"
                  value={code}
                  maxLength={6}
                  autoCapitalize="characters"
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                />
              )}
              <p>
                <Video size={16} /> Optional video for signed-in players
              </p>
            </>
          ) : (
            <>
              <h2>Opponent difficulty</h2>
              {group('difficulty', levels)}
            </>
          )}
          <h2>Board finish</h2>
          {group('finish', FINISHES)}
          <h2>Dice</h2>
          {group('dice', DICE)}
          <button
            type="button"
            className="bgm-switch"
            aria-pressed={options.hints}
            onClick={() => update('hints', !options.hints)}
          >
            Show legal moves <span>{options.hints && <Check size={16} />}</span>
          </button>
        </div>
        <footer>
          <button className="bgm-primary" disabled={join && code.length !== 6}>
            {online
              ? { host: 'Create room', join: 'Join room', quick: 'Find opponent' }[mode]
              : 'Play vs AI'}
            <ArrowRight size={19} />
          </button>
        </footer>
      </form>
    </div>
  );
}

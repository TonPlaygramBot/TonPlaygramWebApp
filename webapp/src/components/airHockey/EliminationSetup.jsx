import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { eliminationPath, goalLimits, seatCounts } from './eliminationOptions.mjs';
import './elimination.css';

function Rink({ count }) {
  const sides = count === 2 ? 4 : count;
  const radius = count === 2 ? 41 : 44;
  const vertices = Array.from({ length: sides }, (_, i) => {
    const angle = ((i * 2 - 1) * Math.PI) / sides;
    return [
      52 + Math.sin(angle) * radius * (count === 2 ? 0.71 : 1),
      52 + Math.cos(angle) * radius * (count === 2 ? 1.4 : 1)
    ];
  });
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true">
      <polygon
        points={vertices.map((v) => v.join(',')).join(' ')}
        fill="#143851"
        stroke="#bde8f4"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="52" cy="52" r="11" fill="none" stroke="#5d9cb8" />
      {vertices.map(([x, z], i) => {
        if (count === 2 && i % 2) return null;
        const [u, v] = vertices[(i + 1) % sides];
        const color = ['#35d8ff', '#ff526e', '#8fe847', '#b490ff', '#ffac3d', '#ff77c9'][
          count === 2 ? i / 2 : i
        ];
        return (
          <g key={i} fill={color}>
            <line
              x1={x * 0.72 + u * 0.28}
              y1={z * 0.72 + v * 0.28}
              x2={x * 0.28 + u * 0.72}
              y2={z * 0.28 + v * 0.72}
              stroke={color}
              strokeWidth="4"
            />
            <circle cx={(x + u) * 0.36 + 52 * 0.28} cy={(z + v) * 0.36 + 52 * 0.28} r="4" />
          </g>
        );
      })}
      <circle cx="52" cy="52" r="4" fill="white" />
    </svg>
  );
}
export default function EliminationSetup() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('ai');
  const [count, setCount] = useState(4);
  const [lives, setLives] = useState(3);
  const [code, setCode] = useState('');
  const path = eliminationPath(count, lives, mode, code);
  return (
    <form
      className="ahk-setup"
      onSubmit={(e) => {
        e.preventDefault();
        if (path) navigate(path);
      }}
    >
      <div className="ahk-options" role="group" aria-label="Elimination mode">
        {[
          ['ai', 'Vs bots'],
          ['create', 'Host friends'],
          ['join', 'Join room']
        ].map(([k, title]) => (
          <button type="button" aria-pressed={mode === k} key={k} onClick={() => setMode(k)}>
            {title}
          </button>
        ))}
      </div>
      {mode !== 'join' ? (
        <>
          <div className="ahk-schematic">
            <Rink count={count} />
            <div>
              <strong>
                {['', '', 'Duel', 'Triangle', 'Square', 'Pentagon', 'Hexagon'][count]} arena
              </strong>
              <p>
                Concede {lives === 1 ? 'one goal' : lives + ' goals'} and your gate closes. Last player
                standing wins.
              </p>
            </div>
          </div>
          <fieldset>
            <legend>Players</legend>
            <div className="ahk-options">
              {seatCounts.map((n) => (
                <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Goals until elimination</legend>
            <div className="ahk-options">
              {goalLimits.map((n) => (
                <button key={n} type="button" aria-pressed={lives === n} onClick={() => setLives(n)}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        <label>
          Room code
          <input
            value={code}
            onChange={(e) =>
              setCode(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, '')
                  .slice(0, 6)
              )
            }
            placeholder="6 characters"
            autoComplete="off"
            autoCapitalize="characters"
            required
          />
        </label>
      )}
      <button type="submit" className="ahk-primary" disabled={!path}>
        {mode === 'join' ? 'Join room' : mode === 'create' ? 'Create private room' : 'Play elimination'}{' '}
        <ChevronRight size={18} />
      </button>
      <p>
        {mode === 'ai'
          ? 'Free local match against ' + (count - 1) + (count === 2 ? ' bot.' : ' bots.')
          : 'Free private match. Play starts when everyone is ready.'}
      </p>
    </form>
  );
}

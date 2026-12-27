import React, { useState } from 'react';
import { Briefcase, Dices, Gavel, Trophy, X } from 'lucide-react';
import { GROUPS, FIELDS, COST, CREDIT, SEATS } from './fields.mjs';
import {
  activeSeat,
  canBuild,
  rent,
  resale,
  routes,
  nextBid,
  portfolio,
  value,
  worth
} from './rules.mjs';

function Holdings({ game, seat, send, names, initial }) {
  const owned = portfolio(game, seat);
  const [give, setGive] = useState(owned.find((f) => f.index === initial)?.index ?? owned[0]?.index);
  const [take, setTake] = useState('');
  const other = FIELDS.filter(
    (f) => game.lots[f.index].owner != null && game.lots[f.index].owner !== seat
  );
  if (!owned.length) return <p>Nuk ke ende prona.</p>;
  return (
    <>
      <h3>Pronat e tua · {game.players[seat].cash} kredi</h3>
      <select aria-label="Prona jote" value={give} onChange={(e) => setGive(Number(e.target.value))}>
        {owned.map((f) => (
          <option key={f.index} value={f.index}>
            {f.name} · {value(game, f.index)}
          </option>
        ))}
      </select>
      <p>
        {GROUPS[FIELDS[give].group][0]} · Niveli {game.lots[give].level}/2 · Qiraja {rent(game, give)}
      </p>
      <div className="olg-actions">
        <button
          disabled={!canBuild(game, seat, give)}
          onClick={() => send({ type: 'build', index: give })}
        >
          Zhvillo −{COST}
        </button>
        <button onClick={() => send({ type: 'sell', index: give })}>Shit +{resale(game, give)}</button>
      </div>
      {game.players[seat].blocked && <p>Leja e ndërtimit është vonuar këtë radhë.</p>}
      {other.length > 0 && (
        <>
          <h3>Shkëmbe me një rival</h3>
          <select aria-label="Prona e kërkuar" value={take} onChange={(e) => setTake(e.target.value)}>
            <option value="">Zgjidh një pronë</option>
            {other.map((f) => (
              <option key={f.index} value={f.index}>
                {f.name} · {value(game, f.index)} · {names[game.lots[f.index].owner]}
              </option>
            ))}
          </select>
          <button
            className="olg-gold"
            disabled={take === ''}
            onClick={() => send({ type: 'trade', give, take: Number(take) })}
          >
            Propozo shkëmbimin
          </button>
        </>
      )}
      <p>Zhvillimi, shitja ose propozimi përfundon radhën.</p>
    </>
  );
}
const kinds = {
  start: 'Kalimi sjell 120 kredi.',
  event: 'Karta e aktualitetit',
  tender: 'Ankand për kontratë publike',
  audit: 'Gjobë, sekuestrim ose humbje kontrate',
  bank: 'Dividend sipas ndikimit'
};
export function Details({ game, index, names }) {
  const f = FIELDS[index],
    lot = game.lots[index];
  return (
    <>
      <h3>{f.name}</h3>
      {f.group ? (
        <p>
          {GROUPS[f.group][0]} · Vlera {value(game, index)} · Qiraja {rent(game, index)} ·{' '}
          {lot.owner == null ? 'E lirë' : names[lot.owner] + ' · Niveli ' + lot.level}
        </p>
      ) : (
        <p>{kinds[f.type]}</p>
      )}
    </>
  );
}
export function Panel({ game, seat, panel, close, send, names, selected, leave, again }) {
  const end = game.phase === 'finished';
  const manage = panel === 'assets' && game.phase === 'manage' && game.turn === seat;
  return (
    <div className="olg-dim" onClick={end ? undefined : close}>
      <section
        className="olg-panel olg-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={manage ? 'Pronat' : 'Renditja'}
        onClick={(e) => e.stopPropagation()}
      >
        {!end && (
          <button className="olg-icon olg-close" aria-label="Mbyll" onClick={close}>
            <X size={20} />
          </button>
        )}
        {manage ? (
          <Holdings {...{ game, seat, send, names }} initial={selected} />
        ) : (
          <>
            <h2>
              {end ? (
                <>
                  <Trophy /> {game.winners.map((i) => names[i]).join(' & ')}{' '}
                  {game.winners.length === 1 ? 'fitoi' : 'barazuan'}
                </>
              ) : (
                'Renditja'
              )}
            </h2>
            <h3>Pasuria neto</h3>
            {[0, 1, 2, 3]
              .sort((a, b) => worth(game, b) - worth(game, a))
              .map((i) => (
                <div key={i} className="olg-line">
                  <div>
                    <b style={{ color: SEATS[i] }}>{names[i]}</b>
                    <p>
                      {portfolio(game, i).length} prona · {game.players[i].contracts.length} kontrata ·{' '}
                      {game.players[i].influence} ndikim
                    </p>
                  </div>
                  <strong>{worth(game, i)}</strong>
                </div>
              ))}
            {end && again && (
              <button className="olg-gold" onClick={again}>
                Luaj sërish
              </button>
            )}
            <button onClick={leave}>{end ? 'Kthehu në menu' : 'Largohu nga loja'}</button>
            {!end && (
              <details>
                <summary>Si luhet</summary>
                <p>
                  Hidh zarin dhe zgjidh rrugën kur del një degëzim. Prek çdo fushë për hollësi. Tërhiq
                  kamerën ose zmadho me dy gishta.
                </p>
                <p>
                  Bli prona për të marrë qira. Dy investime në të njëjtin sektor japin 20 kredi shtesë
                  për qira. Në fund të radhës mund të zhvillosh, shesësh ose të propozosh një shkëmbim.
                </p>
                <p>
                  Oferta më e lartë fiton tenderin. Kur heq dorë, del nga ankandi. Një kontratë vlen 145
                  kredi dhe sjell 20 për raund. Çdo pikë ndikimi sjell 3 kredi për raund. Kujdes nga
                  hetimet.
                </p>
                <p>
                  Pas 12 raundeve mblidhen paratë, vlerat e pronave dhe të kontratave. Borxhi ul totalin.
                  Në barazim ndahet fitorja.
                </p>
              </details>
            )}
            <h3>Ditari i tavolinës</h3>
            {game.log.map((l, i) => (
              <p key={i}>
                <b style={{ color: SEATS[l.seat] }}>{names[l.seat]}</b> · {l.text}
              </p>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
export function Decisions({ game, names, seat, send, busy, open }) {
  const s = activeSeat(game),
    mine = s === seat,
    phase = game.phase;
  if (s === null) return null;
  const p = game.players[game.turn],
    f = FIELDS[p.pos],
    bid = nextBid(game);
  let prompt = game.notice,
    options;
  const act = (type, title, disabled = false, props = {}) => (
    <button key={type + title} disabled={disabled} onClick={() => send({ type, ...props })}>
      {title}
    </button>
  );
  if (busy)
    return (
      <>
        <p>
          {names[game.lastRoll.seat]} · {busy === 'roll' ? 'Zari po rrotullohet…' : 'Në lëvizje…'}
        </p>
        <div className="olg-track" />
      </>
    );
  switch (phase) {
    case 'roll':
      prompt = game.log.length
        ? names[game.log[0].seat] + ' · ' + game.notice
        : 'Prek një fushë për të parë hollësitë.';
      options = (
        <button onClick={() => send({ type: 'roll' })}>
          <Dices size={21} /> Hidh zarin
        </button>
      );
      break;
    case 'route':
      prompt = 'Zari ' + game.dice + ' · Zgjidh destinacionin';
      options = routes(game).map((path, i) =>
        act('route', FIELDS[path.at(-1)].name + (i ? ' −' + CREDIT : ' · falas'), false, { short: !!i })
      );
      break;
    case 'buy':
      prompt = f.name + ' · ' + GROUPS[f.group][0] + ' · Qiraja ' + rent(game, f.index);
      options = (
        <>
          {act('buy', 'Bli për ' + f.price)}
          {act('pass', 'Kalo')}
        </>
      );
      break;
    case 'auction': {
      const a = game.auction;
      prompt =
        f.name +
        ' · ' +
        (a.leader === null
          ? 'Tender i hapur · Vlera 145 + 20/raund'
          : 'Kryeson ' + names[a.leader] + ' me ' + a.bid);
      options = (
        <>
          <button disabled={game.players[s].cash < bid} onClick={() => send({ type: 'bid' })}>
            <Gavel size={17} /> Ofro {bid}
          </button>
          {act('pass', 'Tërhiqu')}
        </>
      );
      break;
    }
    case 'trade': {
      const { give, take } = game.trade;
      const describe = (i) => FIELDS[i].name + ' (' + value(game, i) + ')';
      prompt = names[game.turn] + ' ofron ' + describe(give) + ' për ' + describe(take);
      options = (
        <>
          {act('accept', 'Prano')}
          {act('reject', 'Refuzo')}
        </>
      );
      break;
    }
    case 'manage':
      options = (
        <>
          {act('end', 'Mbyll radhën')}
          {portfolio(game, s).length > 0 && (
            <button onClick={open}>
              <Briefcase size={16} /> Pronat
            </button>
          )}
        </>
      );
  }
  return (
    <>
      <p
        aria-live="polite"
        className={phase === 'manage' && ['event', 'audit'].includes(f.type) ? 'olg-card' : undefined}
      >
        {prompt}
      </p>
      {mine ? (
        <div className="olg-actions olg-moves">{options}</div>
      ) : (
        <div className="olg-thinking" style={{ color: SEATS[s] }}>
          {names[s]} ·{' '}
          {phase === 'auction'
            ? 'Vendos ofertën'
            : phase === 'trade'
              ? 'Po shqyrton ofertën'
              : 'Po luan'}
          …
        </div>
      )}
    </>
  );
}

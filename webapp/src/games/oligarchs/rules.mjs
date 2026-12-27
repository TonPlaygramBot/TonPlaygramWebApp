import { FIELDS, ROUNDS, FORKS, COST, CREDIT, eventNames } from './fields.mjs';

export function createGame() {
  return {
    players: Array.from({ length: 4 }, () => ({
      cash: 850,
      pos: 0,
      influence: 0,
      contracts: [],
      delay: false
    })),
    lots: FIELDS.map(() => ({ owner: null, level: 0 })),
    phase: 'roll',
    turn: 0,
    round: 1,
    dice: 0,
    lastRoll: null,
    lastPath: [],
    auction: null,
    trade: null,
    notice: 'Hidh zarin për të nisur.',
    log: [],
    winner: null,
    winners: []
  };
}
export function activeSeat(g) {
  if (g.phase === 'finished') return null;
  return g.auction?.bidder ?? g.trade?.partner ?? g.turn;
}
export function portfolio(g, s) {
  return FIELDS.filter((f) => f.type === 'lot' && g.lots[f.index].owner === s);
}
export const value = (g, i) => FIELDS[i].price + g.lots[i].level * 105;
export const resale = (g, i) => Math.floor(value(g, i) * 0.8);
export function rent(g, i) {
  const lot = g.lots[i];
  return (
    Math.floor(FIELDS[i].price * 0.22) +
    lot.level * 35 +
    (lot.owner !== null && inGroup(g, lot.owner, FIELDS[i].group) > 1 ? 20 : 0)
  );
}
const inGroup = (g, s, group) => portfolio(g, s).filter((f) => f.group === group).length;
export function worth(g, s) {
  const p = g.players[s];
  return p.cash + portfolio(g, s).reduce((n, f) => n + value(g, f.index), 0) + p.contracts.length * 145;
}
function announce(g, seat, text) {
  g.notice = text;
  g.log = [{ seat, text }, ...g.log.slice(0, 11)];
}
function updateInfluence(g) {
  for (const [s, p] of g.players.entries()) {
    p.influence =
      p.contracts.length * 3 + portfolio(g, s).reduce((a, f) => a + 1 + g.lots[f.index].level, 0);
  }
}
export function path(pos, die, shortcut) {
  const route = [];
  for (let n = 0; n < die; n++) {
    const jump = shortcut && FORKS.includes(pos);
    pos = (pos + (jump ? 3 : 1)) % FIELDS.length;
    if (jump) shortcut = false;
    route.push(pos);
  }
  return route;
}
export function routes(g) {
  const { pos } = g.players[g.turn];
  return [false, true].map((short) => path(pos, g.dice, short));
}
const fee = (p, amount) => {
  p.cash -= amount;
  return amount;
};
function event(g, rng) {
  const s = g.turn,
    p = g.players[s],
    items = portfolio(g, s);
  const k = Math.floor(rng() * eventNames.length);
  let description;
  if (k === 0) description = 'Flluska e çmimeve plasi. Humbje −' + fee(p, 65) + '.';
  if (k === 1)
    description = 'Taksa “e përkohshme” u zgjat. Tatim −' + fee(p, 25 + items.length * 12) + '.';
  if (k === 2) {
    const project = items.filter((f) => g.lots[f.index].level > 0).at(-1);
    if (project) {
      g.lots[project.index].level--;
      description = 'Banorët ndalin punimet. ' + project.name + ' humbet një nivel.';
    } else description = 'Lagjja kërkon park. Rishikimi i lejeve −' + fee(p, 40) + '.';
  }
  if (k === 3) {
    const bonus = 55 + 45 * (inGroup(g, s, 'coast') + inGroup(g, s, 'tourism'));
    p.cash += bonus;
    description = 'Edhe çadrat kanë listë pritjeje. Fitim +' + bonus + '.';
  }
  if (k === 4) {
    p.delay = true;
    description = 'Mungon vula mbi vulë. Pa ndërtim radhën tjetër.';
  }
  if (k === 5) {
    const bonus = 65 + p.influence * 4;
    p.cash += bonus;
    description = 'Shitet edhe maketi i projektit. Fitim +' + bonus + '.';
  }
  announce(g, s, eventNames[k] + ' · ' + description);
}
function investigate(g, rng) {
  const p = g.players[g.turn],
    lots = portfolio(g, g.turn);
  const roll = rng();
  let detail;
  if (roll < 0.3 && p.contracts.length) detail = 'Anulohet kontrata për ' + p.contracts.pop() + '.';
  else if (roll > 0.77 && lots.length) {
    const f = lots.reduce((a, b) => (value(g, a.index) < value(g, b.index) ? a : b));
    g.lots[f.index] = { owner: null, level: 0 };
    detail = 'Sekuestrohet prona ' + f.name + '.';
  } else detail = 'Gjobë −' + fee(p, 35 + p.influence * 4) + '.';
  announce(g, g.turn, FIELDS[p.pos].name + ' · ' + detail);
}
function land(g, route, rng) {
  const s = g.turn,
    p = g.players[s],
    i = route.at(-1),
    f = FIELDS[i],
    a = g.lots[i];
  g.lastPath = route;
  p.pos = i;
  if (route.includes(0)) {
    p.cash += 120;
    announce(g, s, 'Kalove nisjen · +120.');
  }
  g.phase = 'manage';
  if (f.type === 'lot') {
    if (a.owner === null) {
      if (p.cash >= f.price) g.phase = 'buy';
      announce(g, s, f.name + (g.phase === 'buy' ? ' · Në shitje.' : ' · Nuk ke mjaftueshëm fonde.'));
    } else if (a.owner !== s) {
      const amount = rent(g, i);
      p.cash -= amount;
      g.players[a.owner].cash += amount;
      announce(g, s, f.name + ' · Qira −' + amount + ' për lojtarin ' + (a.owner + 1) + '.');
    } else announce(g, s, f.name + ' · Prona jote.');
  } else if (f.type === 'event') event(g, rng);
  else if (f.type === 'audit') investigate(g, rng);
  else if (f.type === 'bank') {
    const interest = 55 + 5 * p.influence;
    p.cash += interest;
    announce(g, s, 'Banka · Dividend +' + interest + '.');
  } else if (f.type === 'tender') {
    g.phase = 'auction';
    g.auction = { bidder: s, leader: null, bid: 0, out: [] };
    announce(g, s, 'Tender për ' + f.name + ' · Kontrata vlen 145 dhe sjell 20 çdo raund.');
  }
}
export function nextBid(g) {
  return g.auction?.bid ? g.auction.bid + 25 : 75;
}
function auctionStep(g, seat, type) {
  const a = g.auction;
  if (type === 'bid') {
    const price = nextBid(g);
    if (g.players[seat].cash < price) throw Error('Insufficient cash');
    a.bid = price;
    a.leader = seat;
  } else a.out.push(seat);
  for (let i = 1; i <= 4; i++) {
    const next = (seat + i) % 4;
    if (next !== a.leader && !a.out.includes(next)) {
      a.bidder = next;
      return;
    }
  }
  if (a.leader !== null) {
    const p = g.players[a.leader],
      project = FIELDS[g.players[g.turn].pos].name;
    p.cash -= a.bid;
    p.contracts.push(project);
    announce(
      g,
      a.leader,
      'Lojtari ' + (a.leader + 1) + ' fitoi tenderin ' + project + ' për ' + a.bid + '.'
    );
  } else announce(g, g.turn, 'Tenderi u mbyll pa oferta.');
  g.auction = null;
  g.phase = 'manage';
}
function finishTurn(g) {
  updateInfluence(g);
  const player = g.players[g.turn];
  // Delay applies to the following turn, even when drawn twice.
  player.blocked = false;
  if (++g.turn === 4) {
    g.turn = 0;
    for (const p of g.players) p.cash += p.contracts.length * 20 + p.influence * 3;
    if (g.round === ROUNDS) {
      const totals = g.players.map((_, s) => worth(g, s));
      g.winners = [0, 1, 2, 3].filter((s) => totals[s] === Math.max(...totals));
      g.winner = g.winners[0];
      g.phase = 'finished';
      return;
    }
    g.round++;
  }
  const next = g.players[g.turn];
  next.blocked = next.delay;
  next.delay = false;
  g.phase = 'roll';
}
export function canBuild(g, s, i) {
  return (
    g.lots[i]?.owner === s && g.lots[i].level < 2 && !g.players[s].blocked && g.players[s].cash >= COST
  );
}
function ensure(ok) {
  if (!ok) throw Error('Illegal action');
}
export function applyAction(state, seat, action, random = Math.random) {
  ensure(Number.isInteger(seat) && activeSeat(state) === seat && action && typeof action === 'object');
  const { type, index, give, take } = action;
  const g = {
    ...state,
    players: state.players.map((p) => ({ ...p, contracts: [...p.contracts] })),
    lots: state.lots.map((l) => ({ ...l })),
    auction: state.auction && { ...state.auction, out: [...state.auction.out] }
  };
  const p = g.players[seat];
  switch (g.phase) {
    case 'roll': {
      ensure(type === 'roll');
      g.dice = 1 + Math.floor(random() * 6);
      g.lastRoll = { id: (g.round - 1) * 4 + seat + 1, seat, value: g.dice };
      g.lastPath = [];
      const [normal, short] = routes(g);
      if (p.cash >= CREDIT && normal.at(-1) !== short.at(-1)) {
        g.phase = 'route';
        announce(g, seat, 'Zgjidh rrugën.');
      } else land(g, normal, random);
      break;
    }
    case 'route': {
      ensure(type === 'route' && typeof action.short === 'boolean');
      const route = routes(g)[Number(action.short)];
      if (action.short) {
        ensure(p.cash >= CREDIT);
        p.cash -= CREDIT;
        announce(g, seat, 'Rrugë e shkurtër −' + CREDIT + '.');
      }
      land(g, route, random);
      break;
    }
    case 'buy': {
      ensure(type === 'buy' || type === 'pass');
      g.phase = 'manage';
      if (type === 'buy') {
        const f = FIELDS[p.pos];
        ensure(g.lots[p.pos].owner === null && p.cash >= f.price);
        p.cash -= f.price;
        g.lots[p.pos].owner = seat;
        announce(g, seat, 'Bleve ' + f.name + ' për ' + f.price + '.');
      } else announce(g, seat, 'Nuk e bleve pronën.');
      break;
    }
    case 'manage': {
      if (type === 'build') {
        ensure(Number.isInteger(index) && canBuild(g, seat, index));
        p.cash -= COST;
        g.lots[index].level++;
        announce(
          g,
          seat,
          'Zhvillim në ' + FIELDS[index].name + ' · Niveli ' + g.lots[index].level + '.'
        );
      } else if (type === 'sell') {
        ensure(Number.isInteger(index) && g.lots[index]?.owner === seat);
        p.cash += resale(g, index);
        announce(g, seat, 'Shite ' + FIELDS[index].name + ' për ' + resale(g, index) + '.');
        g.lots[index] = { owner: null, level: 0 };
      } else if (type === 'trade') {
        ensure(
          Number.isInteger(give) &&
            Number.isInteger(take) &&
            g.lots[give]?.owner === seat &&
            g.lots[take]?.owner != null &&
            g.lots[take].owner !== seat
        );
        g.trade = { give, take, partner: g.lots[take].owner };
        g.phase = 'trade';
        announce(g, seat, 'Ofertë për shkëmbim pronash.');
        break;
      } else ensure(type === 'end');
      finishTurn(g);
      break;
    }
    case 'trade': {
      ensure(type === 'accept' || type === 'reject');
      if (type === 'accept') {
        g.lots[g.trade.give].owner = seat;
        g.lots[g.trade.take].owner = g.turn;
      }
      announce(g, seat, type === 'accept' ? 'Shkëmbimi u pranua.' : 'Shkëmbimi u refuzua.');
      g.trade = null;
      finishTurn(g);
      break;
    }
    case 'auction':
      ensure(type === 'bid' || type === 'pass');
      auctionStep(g, seat, type);
      break;
    default:
      throw Error('Match is over');
  }
  updateInfluence(g);
  return g;
}
export function chooseAction(g, level = 'normal') {
  const seat = activeSeat(g);
  if (seat === null) return null;
  const p = g.players[seat];
  const quality = (i) => {
    const f = FIELDS[i],
      owner = g.lots[i].owner;
    if (f.type === 'audit') return -100;
    if (f.type === 'bank' || f.type === 'start') return 70;
    if (f.type === 'tender') return 35;
    if (f.type !== 'lot') return 0;
    if (owner === null) return p.cash >= f.price ? 55 + inGroup(g, seat, f.group) * 24 : 0;
    return owner === seat ? 5 : -rent(g, i);
  };
  switch (g.phase) {
    case 'roll':
      return { type: 'roll' };
    case 'route': {
      const [a, b] = routes(g).map((r) => quality(r.at(-1)) + (r.includes(0) ? 120 : 0));
      return { type: 'route', short: level !== 'easy' && b - CREDIT > a };
    }
    case 'buy':
      return { type: p.cash >= FIELDS[p.pos].price + (level === 'easy' ? 140 : 20) ? 'buy' : 'pass' };
    case 'auction':
      return {
        type:
          nextBid(g) <= Math.min(p.cash, 145 + (ROUNDS - g.round) * 12 + (seat % 3) * 10)
            ? 'bid'
            : 'pass'
      };
    case 'trade':
      return { type: value(g, g.trade.give) >= value(g, g.trade.take) ? 'accept' : 'reject' };
    case 'manage': {
      const assets = portfolio(g, seat).sort((a, b) => rent(g, b.index) - rent(g, a.index));
      const item = assets.find((f) => canBuild(g, seat, f.index));
      if (p.cash < 0 && assets.length) return { type: 'sell', index: assets.at(-1).index };
      // Offer at most one swap this turn. Pay a small premium to complete
      // a sector when a duplicate could generate the rent bonus on two lots.
      if (level !== 'easy' && g.round < ROUNDS && (g.round + seat) % 3 === 0) {
        for (const give of assets) {
          if (inGroup(g, seat, give.group) !== 1) continue;
          const take = FIELDS.find((f) => {
            const owner = g.lots[f.index].owner;
            if (owner == null || owner === seat || inGroup(g, seat, f.group) !== 1) return false;
            const premium = value(g, give.index) - value(g, f.index);
            return premium >= 0 && premium <= 20;
          });
          if (take) return { type: 'trade', give: give.index, take: take.index };
        }
      }
      if (item && p.cash > (level === 'easy' ? 300 : 145)) return { type: 'build', index: item.index };
      return { type: 'end' };
    }
  }
}

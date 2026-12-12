import { paintTime, stepArt } from './artActions.mjs';

// An optional street festival on the boulevard. The five sets share one
// pedestrian strip. Only the pavement panels can receive a print.
export const civicRoute = 1;
export const civicRadius = 2.25;
export const listenTime = 1.2;
const firstColor = /** @type {const} */ (['egg', 'tomato']);
const flour = /** @type {const} */ (['flour']);
export const civicStops = [
  { place: 'Kuvendi', x: .9, z: -6, choices: firstColor, motto: 'ZËRI YNË', quote: '' },
  { place: 'Kafeneja', x: -2.25, z: -17, choices: /** @type {const} */ (['egg']), motto: 'PUNË',
    quote: '“A fair wage for every shift.”' },
  { place: 'Restoranti', x: -2.25, z: -32, choices: /** @type {const} */ (['tomato']), motto: 'USHQIM',
    quote: '“A meal for every family.”' },
  { place: 'Parku', x: -2.25, z: -47, choices: flour, motto: 'GJELBËRIM',
    quote: '“Keep our park public.”' },
  { place: 'Kryeministria', x: .9, z: -63, choices: firstColor, motto: 'DORËHEQJE', quote: '' }
];
export const civicChapter = {
  title: 'Zëri i rrugës', place: 'Tirana · Bonus', seconds: 85,
  story: 'Two official motorcades pass a street festival. Deputies are meeting residents at a café, a restaurant and a park. Help Turi turn their demands into five pavement murals.',
  tip: 'Step inside each circle. Hold Listen at the three meetings, then tap a glowing ingredient to stamp the pavement. Finish the last mural with flour.',
  report: 'Five murals, three testimonies. Era broadcasts the residents’ demands as the last motorcade passes.',
  stops: civicStops.map(({ x, z, place, quote }) => ({
    x, z, label: place, action: 'Listen', hold: quote ? listenTime : 1, kind: 'mural'
  })),
  pressure: []
};

export function startCivic() {
  return {
    secondAge: -1, baseCoat: false, printing: false, elapsedAtFinish: 0,
    printAt: /** @type {{ x: number, z: number } | undefined} */ (undefined),
    colors: /** @type {string[]} */ ([])
  };
}

export function civicTask(s) {
  const stop = civicStops[s.index];
  const listen = !!stop.quote && s.progress < listenTime;
  const choices = s.civic.baseCoat ? flour : stop.choices;
  const label = s.civic.elapsedAtFinish ? 'Five murals complete' : listen ? 'Listen to residents' : s.civic.printing ? 'Printing…'
    : choices.length > 1 ? 'Egg or tomato' : choices[0] === 'egg' ? 'Stamp with egg'
    : choices[0] === 'tomato' ? 'Stamp with tomato' : 'Stamp with flour';
  const ink = s.civic.elapsedAtFinish ? 1 : s.civic.printing ? Math.min(1, s.art.age / paintTime) : 0;
  const percent = stop.quote ? 50 * (s.progress / listenTime + ink) :
    s.index === civicStops.length - 1 ? 50 * (Number(s.civic.baseCoat) + ink) : 100 * ink;
  return { place: stop.place, listen, label, choices, percent };
}

export function civicPanel(index, topCoat = false) {
  const stop = civicStops[index];
  const inset = index === civicStops.length - 1 ? (topCoat ? .57 : -.57) : 0;
  return { x: stop.x + inset, z: stop.z - 3.75 };
}

function message(s, text) {
  s.notice = text;
  s.noticeTime = 2.1;
}

// A press is validated once, as the pose starts. Even if Turi steps away,
// the selected stencil stays fixed and the mark is earned only on landing.
export function stepCivic(s, input, dt, near) {
  const c = s.civic;
  if (c.secondAge >= 0) c.secondAge += dt;
  else if (s.index === civicStops.length - 1 && s.player.z <= -49) c.secondAge = 0;
  const task = civicTask(s);
  s.chanting = near && task.listen && input.action;
  if (s.chanting) {
    s.progress = Math.min(listenTime, s.progress + dt);
    if (s.progress >= listenTime) {
      message(s, civicStops[s.index].quote);
      s.events.push('rally');
      s.chanting = false;
    }
  }

  let request;
  if (input.art && !s.art) {
    if (!near) message(s, 'Step inside the marked circle');
    else if (task.listen) message(s, 'Hold Listen first');
    else if (!task.choices.some(kind => kind === input.art)) message(s, task.label);
    else {
      request = input.art;
      c.printAt = civicPanel(s.index, c.baseCoat);
      c.printing = true;
    }
  }
  const ingredient = s.art?.kind ?? request;
  s.art = stepArt(s.art, request, dt, s.events, s.view.held);
  if (!s.art) c.printAt = undefined;
  if (c.printing && (!s.art || s.art.age >= paintTime)) {
    c.printing = false;
    const last = s.index === civicStops.length - 1;
    if (!c.baseCoat) c.colors.push(ingredient);
    s.pulse = 1;
    if (last && !c.baseCoat) {
      c.baseCoat = true;
      message(s, 'One last layer · Flour');
    } else if (last) {
      // Keep the final stencil and puff on screen before the results overlay.
      c.elapsedAtFinish = s.elapsed;
    } else {
      s.index++;
      s.joined++;
      s.progress = 0;
      s.events.push('objective');
      message(s, 'Mural ' + s.index + ' / 5  ·  ' + civicStops[s.index - 1].motto);
    }
  }
  if (c.elapsedAtFinish && s.elapsed - c.elapsedAtFinish >= 1.1) {
    s.outcome = 'win';
    s.events.push('win');
  }
}

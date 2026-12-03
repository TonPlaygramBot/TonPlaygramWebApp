import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const web = new URL('../webapp/src/', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, web), 'utf8');
const folder = 'games/tiranastreets-november/street-career/';
const markup = read(folder + 'StreetCareerGame.tsx');
const css = read(folder + 'street-career.css');
const rule = (selector) => {
  const line = css.split('\n').findIndex((item) => item.startsWith(selector + ' {'));
  assert.ok(line !== -1, 'missing rule: ' + selector);
  return css.split('\n').slice(line).join('\n').split('}', 1)[0];
};

test('public Tirana Streets loads the November city campaign HUD', () => {
  const app = read('App.jsx');
  const page = read('pages/Games/BlackwaterNovember.jsx');
  assert.match(app, /TiranaStreets\s*=\s*React\.lazy\(\(\) => import\('\.\/pages\/Games\/BlackwaterNovember\.jsx'\)\)/);
  assert.match(app, /path="\/games\/tiranastreets" element=\{<TiranaStreets \/>\}/);
  assert.match(page, /const StreetCareer = lazy\(loadStreetCareer\)/);
  assert.match(markup, /import '\.\/street-career\.css'/);
});

test('MAP and MENU share a single HUD group and preserve their handlers', () => {
  const header = markup.match(/<header className="tsc-header">([\s\S]*?)<\/header>/)?.[1];
  const actions = header?.match(/<nav className="tsc-header-actions"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';
  assert.equal((actions.match(/<button /g) ?? []).length, 2);
  assert.match(actions, /className="tsc-map-button"[^\n]*open\('map'\)/);
  assert.match(actions, /className="tsc-menu-button"[^\n]*open\('journal'\)/);
});

test('header layout keeps equal side columns, symmetric safe insets and tappable controls', () => {
  const header = rule('.tsc > .tsc-header');
  assert.match(header, /grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
  assert.match(header, /padding-inline:max\(8px,env\(safe-area-inset-left,0px\),env\(safe-area-inset-right,0px\)\)/);
  assert.match(header, /pointer-events:none/);
  assert.match(rule('.tsc-header-actions'), /grid-column:2/);
  const button = rule('.tsc > .tsc-header .tsc-header-actions > button');
  assert.match(button, /min-height:48px; min-width:48px/);
  assert.match(button, /pointer-events:auto/);
});

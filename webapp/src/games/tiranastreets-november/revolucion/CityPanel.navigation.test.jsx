import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { CityPanel, DistrictChoice } from './CityPanel';
import { districts } from './cityWalk.mjs';
import { cityReadings, walkOut } from './cityTour.mjs';
import { begin, joinTour } from './campaign.mjs';
import { preset } from './session.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function render(s) {
  act(() => root.render(<CityPanel view={cityReadings(s)}
    choose={id => walkOut(s, id)} enter={() => joinTour(s)} leave={() => walkOut(s)} />));
}

function click(selector) {
  const button = host.querySelector(selector);
  expect(button, selector).toBeTruthy();
  act(() => button.click());
}

test('the starting district selector passes numeric IDs without starting play', () => {
  const change = vi.fn();
  act(() => root.render(<DistrictChoice value={2} onChange={change} />));
  const select = host.querySelector('select');
  expect(select.value).toBe('2');
  expect(Array.from(select.options, o => o.text)).toEqual(districts.map(d => d.short));
  select.value = '6';
  act(() => select.dispatchEvent(new Event('change', { bubbles: true })));
  expect(change).toHaveBeenCalledWith(6);
});

test.each(['free','sandbox'])('%s picks a route without changing location and keeps the bearing camera-relative', mode => {
  const s = begin(0, false, preset(mode));
  const before = { ...s.player };
  s.tour.completed.push(4);
  render(s);
  expect(host.querySelector('.rv-city-join')).toBeNull();
  click('.rv-city-toggle');
  expect(host.querySelectorAll('.rv-city-sheet li')).toHaveLength(7);
  expect(host.querySelector('[data-district="4"] [aria-label="Completed"]')).toBeTruthy();
  expect(host.querySelector('[aria-current=location]').textContent).toContain(districts[0].short);
  click('[data-district="2"]');
  expect(host.querySelector('dialog')).toBeNull();
  expect(s.tour).toMatchObject({ walking:true, district:0, destination:2 });
  expect(s.player).toEqual(before);
  for (const angle of [-Math.PI/2, Math.PI/2]) {
    s.session.camera.yaw = s.tour.next.yaw - angle;
    render(s);
    const compass = host.querySelector('.rv-city-compass');
    expect(compass.getAttribute('aria-label')).toBe(angle < 0 ? '9 o’clock' : '3 o’clock');
    expect(compass.querySelector('svg').style.transform).toBe('rotate(' + cityReadings(s).heading + 'rad)');
  }
  expect(host.querySelector('.rv-city-toggle').textContent).toContain(Math.ceil(s.tour.next.distance) + ' m');
  click('.rv-city-toggle');
  expect(host.querySelector('[aria-pressed=true]').dataset.district).toBe('2');
  click('.rv-city-leave');
  render(s);
  expect(s.tour.walking).toBe(true);
  expect(s.tour.destination).toBe(-1);
  expect(host.querySelector('.rv-city-compass')).toBeNull();
});

test('Escape dismisses the picker without pausing, and a nearby event needs an explicit join', () => {
  const s = begin(0, false, { ...preset('free'), district: 5 });
  render(s);
  click('.rv-city-toggle');
  const escape = new KeyboardEvent('keydown', { key:'Escape', code:'Escape', bubbles:true, cancelable:true });
  act(() => host.querySelector('dialog').dispatchEvent(escape));
  expect(escape.defaultPrevented).toBe(true);
  expect(host.querySelector('dialog')).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('.rv-city-toggle'));
  expect(s.tour.walking).toBe(false);
  click('.rv-city-toggle');
  click('.rv-city-leave');
  render(s);
  expect(s.tour.walking).toBe(true);
  expect(host.querySelector('.rv-city-join').textContent).toContain(districts[5].short);
  click('.rv-city-join');
  render(s);
  expect(s.tour).toMatchObject({ walking:false, district:5 });
  expect(host.querySelector('.rv-city-join')).toBeNull();
  Object.assign(s.player, { z:-14 });
  walkOut(s);
  render(s);
  expect(host.querySelector('.rv-city-join')).toBeNull();
});

test('directions after a result skip decided districts without moving Turi or opening the menu',()=>{
  const s=begin(0,false,preset('free'));
  render(s);
  expect(host.querySelector('.rv-city-next')).toBeNull();
  const position={...s.player};
  const {distances}=cityReadings(s);
  const remaining=[1,2,3,4,5,6].sort((a,b)=>distances[a]-distances[b]);
  s.tour.completed.push(0,remaining[0]);
  s.tour.contest.police.push(remaining[1]);
  render(s);
  expect(host.querySelector('.rv-city-next').textContent).toContain(districts[remaining[2]].short);
  click('.rv-city-next');
  expect(s.tour.destination).toBe(remaining[2]);
  expect(s.tour.walking).toBe(true);
  expect(s.player).toEqual(position);
  expect(host.querySelector('.rv-city-sheet')).toBeNull();
  render(s);
  expect(host.querySelector('.rv-city-next')).toBeNull();
});

test('a map pin previews an itinerary without walking until the player confirms',()=>{
  const s = begin(0,false,{...preset('free'),district:1});
  render(s);
  click('.rv-city-toggle');
  const sheet=host.querySelector('dialog');
  expect(sheet.querySelectorAll('[data-site]')).toHaveLength(districts.length);
  const route=sheet.querySelector('polyline');
  const original=route.getAttribute('points');
  click('[data-site="6"]');
  expect(route.getAttribute('points')).not.toBe(original);
  expect(sheet.querySelector('[data-site="6"]').getAttribute('aria-current')).toBe('true');
  const number=sheet.querySelector('[data-district="6"] small').textContent;
  expect(sheet.querySelector('.rv-map-caption').textContent).toContain(number);
  expect(s.tour.walking).toBe(false);
  click('.rv-map-start');
  expect(s.tour.walking).toBe(true);
  expect(s.tour.destination).toBe(6);
  expect(host.querySelector('dialog')).toBeNull();
});

import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ViewControls } from './ViewControls';

function camera(firstPerson, active, holding) {
  const controls = document.createElement('div');
  controls.innerHTML = renderToStaticMarkup(
    <ViewControls firstPerson={firstPerson} active={active} holding={holding}
      toggle={() => {}} drag={() => {}} />
  );
  return controls;
}

test('the centre mark stays out of normal walking and the follow camera', () => {
  for (const view of [camera(true, false, false), camera(false, true, true)]) {
    expect(view.querySelector('.rv-view-center')).toBeNull();
    expect(view.querySelector('.rv-view-drag')).toBeNull();
    expect(view.querySelector('.rv-view-toggle')).not.toBeNull();
  }
});

test('one decorative centre mark follows the hold and release states of the view hint', () => {
  for (const held of [true, false]) {
    const view = camera(true, true, held);
    const marks = view.querySelectorAll('.rv-view-center');
    expect(marks).toHaveLength(1);
    expect(marks[0].getAttribute('aria-hidden')).toBe('true');
    expect(marks[0].dataset.holding).toBe(String(held));
    expect(view.querySelector('.rv-view-hint').dataset.holding).toBe(String(held));
  }
});

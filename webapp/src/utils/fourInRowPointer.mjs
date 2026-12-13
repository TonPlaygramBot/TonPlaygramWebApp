import { bindBoardPointer } from './boardPointer.mjs';

// Capture a column before camera motion or a turn transition can change it.
// A release across a cell boundary is ambiguous and must never send a move.
export function bindColumnPointer(canvas, {pick, hover, turnReady, submit, rotate}) {
  let pressed = null;
  let x = 0, y = 0;

  const unbind = bindBoardPointer(canvas, {
    start(event) {
      event.preventDefault();
      x = event.clientX;
      y = event.clientY;
      pressed = turnReady() ? pick(event) : null;
      hover(pressed);
    },
    move(event) {
      event.preventDefault();
      hover(null);
      rotate(event.clientX - x, event.clientY - y);
      x = event.clientX;
      y = event.clientY;
    },
    end() {
      hover(null);
    },
    tap(event) {
      if (Number.isInteger(pressed) && turnReady() && pick(event) === pressed) {
        submit(pressed);
      }
    }
  });

  function preview(event) {
    if (event.pointerType === 'mouse' && !event.buttons) hover(pick(event));
  }
  const hide = () => hover(null);
  canvas.addEventListener('pointermove', preview);
  canvas.addEventListener('pointerleave', hide);
  return () => {
    unbind();
    canvas.removeEventListener('pointermove', preview);
    canvas.removeEventListener('pointerleave', hide);
  };
}

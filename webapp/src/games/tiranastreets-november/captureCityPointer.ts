type CaptureTarget = Pick<HTMLElement, 'setPointerCapture'>;

// Undo the claim if capture fails (for example, a pointer already cancelled by
// Android). Never leave a held button or the movement stick latched.
export function captureCityPointer(target: CaptureTarget, id: number, release: (id: number) => void) {
  try {
    target.setPointerCapture(id);
    return true;
  } catch {
    release(id);
    return false;
  }
}

const clamp = (n: number, low = -1, high = 1) => Math.max(low, Math.min(high, n));
/** Pointer gesture state is separate from physics and camera, never induces a velocity jump. */
export class SledSteering {
  private pointer: number | null = null;
  private origin = 0;
  private width = 1;
  private initial = 0;
  private drag = 0;
  private left = false;
  private right = false;
  private braking = false;
  private touchLeft = false; private touchRight = false;
  begin(id: number, screenX: number, rectLeft: number, width: number) {
    if (this.pointer !== null || !Number.isFinite(screenX) || !Number.isFinite(width) || width < 1) return false;
    this.pointer = id;
    this.origin = screenX;
    this.width = width;
    this.initial = clamp((screenX - rectLeft - width / 2) / (width * .24));
    this.drag = 0;
    return true;
  }
  move(id: number, screenX: number) {
    if (id !== this.pointer || !Number.isFinite(screenX)) return;
    this.drag = screenX - this.origin;
  }
  end(id: number) { if (id === this.pointer) { this.pointer = null; this.drag = this.initial = 0; } }
  key(direction: 'left' | 'right', held: boolean) { this[direction] = held; }
  cancelPointer(){this.pointer=null;this.drag=this.initial=0;}
  touchKey(direction:'left'|'right',held:boolean){if(direction==='left')this.touchLeft=held;else this.touchRight=held;}
  clearTouch(){this.cancelPointer();this.touchLeft=this.touchRight=false;this.braking=false;}
  setBrake(held:boolean){this.braking=held;}
  get brake(){return this.braking?1:0;}
  clear() { this.clearTouch();this.pointer = null; this.origin = this.drag = this.initial = 0; this.left = this.right = false; }
  get value() {
    const right=this.right||this.touchRight,left=this.left||this.touchLeft;
    const keys = Number(right) - Number(left);
    if (right||left||this.pointer === null) return keys;
    // Tap-and-hold direction, with drag refinement; neutral center dead zone.
    if (Math.abs(this.drag) > 7) return clamp(this.drag / Math.max(44, Math.min(96, this.width * .23)));
    return Math.abs(this.initial) < .13 ? 0 : this.initial;
  }
}

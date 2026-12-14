import { CityInput } from '../input';
import type { StreetIntent } from './StreetSimulation.mjs';
/** Desktop and touch share intents; pointer ownership is independent per finger. */
export class StreetInput extends CityInput {
  private owners = new Map<number, { kind: string; x: number; y: number }>();
  private active = true;
  constructor(
    private dispatch: (action: string) => void,
    private look: (dx: number, dy: number) => void
  ) {
    super(dispatch);
    window.addEventListener('keydown', this.extra);
    window.addEventListener('blur', this.resetPointers);
    document.addEventListener('visibilitychange', this.hidden);
  }
  private resetPointers = () => this.releaseAll();
  private hidden = () => { if (document.hidden) this.releaseAll(); };
  protected override reservesSpaceForUi(e: KeyboardEvent) {
    return (e.code === 'Space' || e.key === ' ') &&
      e.target instanceof Element &&
      !!e.target.closest('button, summary, [role="button"], [role="switch"], [role="checkbox"], [contenteditable="true"]');
  }
  private extra = (e: KeyboardEvent) => {
    if (
      !this.active ||
      e.repeat ||
      this.reservesSpaceForUi(e) ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return;
    const action =
      e.code === 'KeyN' ? 'camera'
        : e.code === 'KeyL' ? 'flight-lock'
        : e.code === 'BracketRight' ? 'radio-next'
        : e.code === 'BracketLeft' ? 'radio-previous'
        : e.code === 'KeyM' ? 'radio-toggle'
        : e.code === 'Space'
        ? 'jump'
        : e.code === 'KeyC'
          ? 'crouch'
          : e.code === 'KeyV'
            ? 'kick'
            : e.code === 'KeyB'
              ? 'guard'
              : e.code === 'KeyZ'
                ? 'aim'
                : null;
    if (action) {
      e.preventDefault();
      this.dispatch(action);
    }
  };
  override setEnabled(enabled: boolean) {
    this.active = enabled;
    this.releaseAll();
    super.setEnabled(enabled);
  }
  pointerDown(id: number, kind: string, x: number, y: number) {
    if (
      !this.active ||
      this.owners.has(id) ||
      (['look', 'move', 'chute-left', 'chute-right'].includes(kind) && [...this.owners.values()].some((v) => v.kind === kind))
    )
      return false;
    this.owners.set(id, { kind, x, y });
    this.syncHeld();
    return true;
  }
  pointerMove(id: number, x: number, y: number, rebase = false) {
    const owner = this.owners.get(id);
    if (!owner) return;
    if (!rebase && (owner.kind === 'look' || owner.kind === 'fire' && ![...this.owners.values()].some(v => v.kind === 'look')))
      this.look(x - owner.x, y - owner.y);
    owner.x = x;
    owner.y = y;
  }
  pointerUp(id: number) {
    const owner = this.owners.get(id);
    if (!owner) return;
    this.owners.delete(id);
    this.syncHeld();
    if (owner.kind === 'move') {
      this.touch.x = 0;
      this.touch.y = 0;
    }
  }
  releaseChute() {
    for(const [id,{kind}] of this.owners)if(kind==='chute-left'||kind==='chute-right')this.pointerUp(id);
  }
  releaseAll() {
    this.owners?.clear();
    this.clear();
  }
  private syncHeld() {
    const held = new Set([...this.owners.values()].map(o => o.kind));
    this.touch.fire = held.has('fire');
    this.touch.gas = Number(held.has('gas')) - Number(held.has('reverse'));
    this.touch.brake = held.has('brake');
    this.touch.fast = held.has('ascend');
  }
  readStreet(yaw: number, pitch: number, driving: boolean, royaleGliding = false): StreetIntent {
    const intent=this.read(yaw,driving);
    if(!royaleGliding)return {...intent,pitch};
    let left=false,right=false;
    for(const {kind} of this.owners.values()){
      if(kind==='chute-left')left=true;
      if(kind==='chute-right')right=true;
    }
    return {...intent,...(left||right?{x:Number(right)-Number(left),y:left&&right?-1:0}:{}),pitch};
  }
  override destroy() {
    window.removeEventListener('keydown', this.extra);
    window.removeEventListener('blur', this.resetPointers);
    document.removeEventListener('visibilitychange', this.hidden);
    this.releaseAll();
    super.destroy();
  }
}

import { topAt, type PavingSource } from '../tirana-neighbourhood/raisedPaving';
import { groundHeight } from '../tirana-east/terrainCore.mjs';

/** One presentation offset for the local rig and camera. Input y is the
 * simulation floor before CityRelief, which moves both player and road. */
export class WalkingPavement {
  private x = Infinity;
  private z = Infinity;
  private level = 0;
  lift = 0;
  constructor(private readonly source: PavingSource) {}

  reset() {
    this.x = Infinity;
    return this.lift = 0;
  }

  update(x: number, y: number, z: number, dt: number) {
    const level = y - groundHeight(x, z);
    // Ground poses span .08–.11 m. Bridges, upper floors and airborne
    // poses have their own heights, even when their plan overlaps a walk.
    if (level < .075 || level > .12) return this.reset();
    const geometry = this.source.raisedPavingAt(x, z);
    const target = geometry ? Math.max(0, Math.min(.16, topAt(geometry, x, z) - y)) : 0;
    if ((this.x - x) ** 2 + (this.z - z) ** 2 > 16) this.lift = target;
    else {
      // Ease streamed-in steps and step-downs. Rebase on a change between
      // road and path floors so the same pavement keeps its actual height.
      const previous = this.lift > 0 ? Math.max(0, this.lift + this.level - level) : 0;
      this.lift = target + (previous - target) * Math.exp(-28 * Math.max(0, dt));
      if (this.lift < .0001) this.lift = 0;
    }
    this.x = x;
    this.z = z;
    this.level = level;
    return this.lift;
  }
}

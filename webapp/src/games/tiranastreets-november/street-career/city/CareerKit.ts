import type { StreetRenderer } from '../StreetRenderer';
import type { StreetSimulation } from '../StreetSimulation.mjs';
import type { MarchPose } from '../FirstPersonBody';
import type { createCareerKitView } from './CareerKitView';
import { CareerKitSimulation } from './careerKitSimulation.mjs';

export class CareerKit extends CareerKitSimulation {
  private view?:ReturnType<typeof createCareerKitView>;
  private loading=false;
  private disposed=false;
  private volume=0;
  private pose?:MarchPose;
  constructor(private readonly renderer:StreetRenderer) { super(); }

  select(kind:string) {
    if (this.disposed || !super.select(kind)) return false;
    if (!this.loading && !this.view) {
      this.loading=true;
      void import('./CareerKitView').then(({createCareerKitView})=>{
        if (this.disposed) return;
        this.view=createCareerKitView(this.renderer.scene);
        this.resume(this.volume);
      }).catch(error=>console.warn('[tirana] Revolucion item view unavailable',error))
        .finally(()=>{this.loading=false;});
    } else if (this.view) this.resume(this.volume);
    return true;
  }
  pause() {
    super.pause();
    // The lazy view may finish loading while the pause menu is open.
    this.volume=0;
    this.view?.audio.enable(false);
  }
  resume(volume:number) {
    this.volume=volume;
    this.view?.audio.enable(this.active && volume>0,volume);
  }
  private releasePose() {
    // A joined protest may already have installed its own pose in this frame.
    if (this.pose && this.renderer.marchPose===this.pose) this.renderer.marchPose=undefined;
    this.pose=undefined;
  }
  holster() {
    super.holster();
    this.releasePose();
    this.view?.audio.enable(false);
  }
  step(sim:StreetSimulation,dt:number) {
    super.step(sim,dt);
    if (this.active && this.view && this.duel.sounds.length)
      this.view.audio.arcade({duel:this.duel,player:this.player});
  }
  draw() {
    const sim=this.renderer.simulation;
    if (this.active && sim) {
      this.pose={guard:false,fall:0,health:sim.player.health,hands:this.hands()};
      this.renderer.marchPose=this.pose;
    } else this.releasePose();
    this.view?.draw(this,this.renderer.quality==='battery');
  }
  dispose() {
    this.disposed=true;
    this.holster();
    this.view?.dispose();
    this.view=undefined;
  }
}

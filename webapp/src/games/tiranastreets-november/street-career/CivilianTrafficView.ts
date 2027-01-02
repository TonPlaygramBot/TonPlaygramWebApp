import type {Camera, Group, Object3D, Scene} from 'three';
import {CivicSightlines} from '../../tirana-city-source/CivicSightlines';
import type {Actor} from '../cityBaseRenderer';
import type {Car} from '../shared/engine.mjs';
import {civilianDrawRadius} from '../CivilianDrawBounds';

// Frame-local submission filter. The actors keep simulating and keep their
// normal visibility for shadow maps, auxiliary cameras and the next frame.
export class CivilianTrafficView {
  private readonly walls=new CivicSightlines();
  private readonly candidates:Actor[]=[];
  private readonly hidden=new Set<Object3D>();
  private readonly mark=(object:Object3D)=>{this.hidden.add(object);};

  consider(actor:Actor,car:Car,distance:number){
    // Drivers and contact shadows have their own close-range renderers.
    if(distance<55 || !actor.civilianAppearance || !actor.group.visible || car.driver ||
       car.racingAsset || car.forceVehicle || car.collectionVehicle || car.service ||
       car.destroyed || car.burning || car.charred || car.exploded || car.damageCause ||
       car.health!==undefined || car.crashUntil)return;
    this.candidates.push(actor);
  }

  select(camera:Camera,scene:Scene,facades:Group){
    if(!this.candidates.length || !facades.visible || facades.parent!==scene ||
       scene.overrideMaterial)return;
    if(!this.walls.begin(camera,facades))return;
    const m=camera.matrixWorld.elements;
    for(const actor of this.candidates){
      const root=actor.group,p=root.position;
      if(!root.visible || root.parent!==scene || (m[12]-p.x)**2+(m[14]-p.z)**2<55**2)continue;
      const radius=civilianDrawRadius(actor);
      if(radius!==undefined && this.walls.hides(p,radius))root.traverseVisible(this.mark);
    }
    return this.hidden.size ? this.hidden : undefined;
  }

  clear(){
    this.candidates.length=0;
    this.hidden.clear();
  }
}

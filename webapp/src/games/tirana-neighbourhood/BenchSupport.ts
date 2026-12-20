import type {PavingSource} from './raisedPaving';
import {fixtureContact} from './raisedPaving';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {BENCH_WIDTH} from './BenchKits';

type Site={x:number;z:number;yaw:number;pavement:number;style:number;width:number};

// Slots follow the local frame of BenchKits. The front row faces -Z.
// Keep the seat level at the highest contact. Only the four separate iron
// legs can extend lower. The foundation of a stone seat is a rigid plinth.
export class BenchSupport {
  readonly drop=new Float32Array(4);
  readonly fallback:number;
  base:number;
  constructor(private site:Site) {
    this.base=this.fallback=groundHeight(site.x,site.z)+site.pavement;
  }

  sample(paving?:PavingSource) {
    if(!paving){
      this.base=this.fallback;
      this.drop.fill(0);
      return;
    }
    const {x,z,yaw,width,style}=this.site;
    const stone=style===2||style===3;
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const half=(stone ? .69 : .615)*width/BENCH_WIDTH;
    const depth=stone ? .2 : style===1 ? .12 : .185;
    const centre=fixtureContact(paving,x,z,this.fallback);
    let high=centre===undefined?-Infinity:Math.fround(centre);
    let resolved=centre!==undefined;
    for(let i=0;i<4;i++){
      const dx=i&1?half:-half,dz=i&2?depth:-depth;
      const y=fixtureContact(paving,x+cos*dx+sin*dz,z-sin*dx+cos*dz,this.fallback);
      resolved ||= y!==undefined;
      const floor=Math.fround(y??centre??this.fallback);
      this.drop[i]=floor;
      high=Math.max(high,floor);
    }
    // Preserve the exact mapped fallback for unstreamed sites, including
    // the public anchor consumed by SeatedResidents.
    this.base=resolved?high:this.fallback;
    for(let i=0;i<4;i++)this.drop[i]=stone?0:this.drop[i]-high;
  }
}

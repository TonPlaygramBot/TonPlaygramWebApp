import {AtmLayer} from './AtmLayer';
import {automaticBusinessPanel} from './entranceCore.mjs';
import {BUSINESS_SIGNS} from './businessSignRegistry.mjs';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {businessFrontageSites} from './businessFrontages.mjs';
import {StreetLifeLayer} from '../tirana-street-life/StreetLifeLayer';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {EAST} from '../tirana-east/data.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {signReferenceFor} from '../tirana-street-life/signReferences.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
const occupied=new Set([...Object.keys(REFERENCE_BUILDINGS),...[...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...EAST.storefronts].map(s=>String(s.buildingId))]);
/** One original lettering atlas; carefully matched storefront overlays reuse
 * this owner and its distance limit instead of a second set of identity signs. */
export class BuildingBrandLayer extends StreetLifeLayer {
 private readonly atms:AtmLayer;
 constructor(options:StreetDetailOptions={}){
  const blocked=options.track?ribbonExclusion(options.track):undefined;
  const storefronts=businessFrontageSites(BUSINESS_SIGNS.filter(automaticBusinessPanel),WORLD,occupied,signReferenceFor,blocked);
  super({storefronts,stops:[],fuel:[],advertising:[]} as any,{careerDetail:options.careerDetail},true);
  this.group.name='Tirana:mapped-business-identities';
  this.atms=new AtmLayer(this.group,blocked);
 }
 override update(...args:Parameters<StreetLifeLayer['update']>){
  super.update(...args);
  this.atms.update(args[0],args[1],args[2],args[3]);
 }
 override retire(){
  this.atms.retire();
  super.retire();
 }
 override dispose(){
  this.atms.dispose();
  super.dispose();
 }
}

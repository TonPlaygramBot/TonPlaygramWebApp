import { Group, CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';
import { CITY_VENUES, type CityVenue } from './venues.mjs';
import { VENUE_SITES, type VenueSite } from './venueSites.mjs';
import { releaseTree } from './releaseTree';
import { meters } from './events.mjs';

type Site = {id:string, x:number, z:number, name:string, phase?:string, door?:boolean};
type Fixture = VenueSite | CityVenue;
const fixtures: Fixture[] = [...VENUE_SITES, ...CITY_VENUES.filter(v=>v.door)];
const labels: Site[] = CITY_VENUES.map(v=>v.door ? {
  id:v.id,name:v.name,x:v.door.x+.34*v.door.nx,z:v.door.z+.34*v.door.nz,door:true
} : {id:v.id,name:v.name,x:v.x,z:v.z});

// Tiny depth-tested street labels. Their textures exist only inside the
// walking neighbourhood. No network or frame-loop texture uploads.
export class CityMarkers {
  readonly group = new Group();
  private fixtures = new Map<Fixture, Group>();
  private labels = new Map<string,Sprite>();
  private street?: typeof import('./VenueFixtures');
  private fronts?: typeof import('./ClubFront');
  private loading = false;
  private retry = 0;
  private disposed = false;

  private updateFixtures(player:{x:number,z:number}) {
    // Hysteresis avoids rebuilding the same table while the player turns.
    for (const site of fixtures) {
      const anchor = 'games' in site ? site.door! : site;
      const d2 = (player.x-anchor.x)**2 + (player.z-anchor.z)**2;
      const fixture = this.fixtures.get(site);
      if (fixture && d2 > 125**2) {
        releaseTree(fixture);
        this.fixtures.delete(site);
      }
      if (fixture || d2 >= 110**2) continue;
      const model = 'games' in site ? this.fronts?.clubFront(site) : this.street?.streetFixture(site);
      if (model) {
        const {x,z} = anchor;
        model.position.set(x,groundHeight(x,z) + ('games' in site ? .08 : .115),z);
        this.fixtures.set(site, model);
        this.group.add(model);
      } else if (!this.loading && performance.now() >= this.retry) {
        // Keep both chunks off the critical path. GPS, prompts and labels
        // remain available on a failed download. Build on the next tick,
        // using current proximity, never a position captured before loading.
        this.loading = true;
        const task = 'games' in site
          ? import('./ClubFront').then(m=>{this.fronts=m;})
          : import('./VenueFixtures').then(m=>{this.street=m;});
        task.catch(()=>{this.retry=performance.now()+10000;}).finally(()=>{this.loading=false;});
      }
    }
  }
  update(player:{x:number,z:number}, events:Site[]) {
    if (this.disposed) return;
    this.updateFixtures(player);
    const nearby = new Set<string>();
    for (const place of [...labels,...events]) {
      const distance = meters(player,place);
      if (distance>85) continue;
      const id = place.id + (place.phase || '');
      nearby.add(id);
      if (!this.labels.has(id)) this.add(id, place);
      const label = this.labels.get(id);
      if (label) {
        label.visible = !place.door || !this.fronts || distance > 9;
        const scale = Math.max(.46, distance*.048);
        label.scale.set(4*scale,scale,1);
        label.position.y = groundHeight(place.x,place.z) + 2.4 + .5*scale;
      }
    }
    for (const key of this.labels.keys()) if (!nearby.has(key)) this.release(key);
  }
  private add(key:string, site:Site) {
    const canvas = document.createElement('canvas');
    canvas.width=512; canvas.height=128;
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle='#0c1929';
    ctx.fillRect(0,0,512,116);
    ctx.fillStyle=site.phase ? '#ffb878' : '#7af0cc';
    ctx.fillRect(0,0,8,116);
    ctx.font='bold 27px system-ui';
    ctx.textAlign='center';
    ctx.fillText(site.phase ? 'REVOLUCION   /   '+site.phase.toUpperCase() : 'TONPLAYGRAM   /   PLAY',256,40,470);
    ctx.font='bold 40px system-ui';
    ctx.fillStyle='white';
    ctx.fillText(site.name,256,92,475);
    const map = new CanvasTexture(canvas);
    map.colorSpace=SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({map,toneMapped:false,depthWrite:false}));
    sprite.position.set(site.x,0,site.z);
    this.labels.set(key,sprite);
    this.group.add(sprite);
  }
  private release(key:string) {
    const sprite=this.labels.get(key)!;
    sprite.material.map?.dispose();
    sprite.material.dispose();
    sprite.removeFromParent();
    this.labels.delete(key);
  }
  dispose() {
    this.disposed = true;
    for (const fixture of this.fixtures.values()) releaseTree(fixture);
    this.fixtures.clear();
    for(const key of this.labels.keys()) this.release(key);
    this.group.removeFromParent();
  }
}

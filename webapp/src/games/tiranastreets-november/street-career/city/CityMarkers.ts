import { Group, CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';
import { CITY_VENUES } from './venues.mjs';
import { VENUE_SITES, type VenueSite } from './venueSites.mjs';
import { streetFixture } from './VenueFixtures';
import { releaseTree } from './gameFloor';
import { meters } from './events.mjs';

type Site = {id:string, x:number, z:number, name:string, phase?:string};

// Tiny depth-tested street labels. Their textures exist only inside the
// walking neighbourhood. No network or frame-loop texture uploads.
export class CityMarkers {
  readonly group = new Group();
  private fixtures = new Map<VenueSite, Group>();
  private labels = new Map<string,Sprite>();
  update(player:{x:number,z:number}, events:Site[]) {
    // Keep venue furniture local and allow a 15 m margin on departure.
    for (const site of VENUE_SITES) {
      const fixture = this.fixtures.get(site);
      const distance = meters(player, site);
      if (!fixture && distance < 110) {
        const model = streetFixture(site);
        model.position.set(site.x, groundHeight(site.x, site.z) + .115, site.z);
        this.fixtures.set(site, model);
        this.group.add(model);
      } else if (fixture && distance > 125) {
        releaseTree(fixture);
        this.fixtures.delete(site);
      }
    }
    const nearby = new Set<string>();
    for (const place of [...CITY_VENUES,...events] as Site[]) {
      const distance = meters(player,place);
      if (distance>85) continue;
      const id = place.id + (place.phase || '');
      nearby.add(id);
      if (!this.labels.has(id)) this.add(id, place);
      const label = this.labels.get(id);
      if (label) {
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
    for (const fixture of this.fixtures.values()) releaseTree(fixture);
    this.fixtures.clear();
    for(const key of this.labels.keys()) this.release(key);
    this.group.removeFromParent();
  }
}

import {Box3, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3} from 'three';

const smooth=MathUtils.smoothstep;
const windowWeight=(t:number,a:number,b:number,c:number,d:number)=>
  smooth(t,a,b)*(1-smooth(t,c,d));

/** Local first-person animation channels. Only the existing clip clock is
 * read. No transitions here start or complete a gameplay action. */
export class AvatarCarry {
  turn=0;
  tilt=0;
  sway=0;
  lift=0;
  release=0;
  fingers=0;
  readonly hand=new Vector3();
  readonly palm=new Vector3();
  readonly other=new Vector3();
  readonly up=new Vector3();
  private previous?:string;
  private entryTime=0;
  entry=0;

  reset() {
    this.previous=undefined;
    this.entry=this.entryTime=0;
    this.turn=this.tilt=this.sway=this.lift=this.release=this.fingers=0;
    this.hand.set(0,0,0);
  }

  sample(id:string, phase:number|undefined, compact:boolean, dt:number, ready=true) {
    // Pending models stay below the frame. A cached swap gets the same
    // short arrival curve. Pausing the renderer must freeze the entrance.
    const step=Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    if (!ready || (this.previous && this.previous!==id)) this.entryTime=.2;
    if (ready) this.entryTime=Math.max(0,this.entryTime-step);
    this.entry=smooth(this.entryTime,0,.2);
    const active=phase!==undefined && Number.isFinite(phase);
    const t=active ? MathUtils.clamp(phase,0,1) : 0;
    // Three overlapping beats give wrist roll, arm movement and the final
    // settling accent different peaks. An interruption eases back to idle.
    const swing=windowWeight(t,0,.28,.61,1);
    const settle=windowWeight(t,.63,.8,.82,1);
    const open=windowWeight(t,.06,.36,.48,.86);
    const down=windowWeight(t,.12,.39,.41,.71);
    const mix=active || this.previous!==id ? 1 : -Math.expm1(-24*step);
    this.previous=id;
    this.turn+=((compact?.36:.29)*swing-.045*settle-this.turn)*mix;
    this.tilt+=((compact?.085:.12)*swing+.055*settle-this.tilt)*mix;
    this.sway+=(-.062*swing+.011*settle-this.sway)*mix;
    this.lift+=((compact?.046:.06)*swing-.012*settle-this.lift)*mix;
    this.release+=(open-this.release)*mix;
    // The fingers soften first. Arc the wrist back through the frame on
    // its own curve instead of reversing a straight downward movement.
    const arc=windowWeight(t,.21,.48,.5,.81);
    const sweep=windowWeight(t,.45,.63,.69,.89);
    this.fingers+=(windowWeight(t,.03,.29,.5,.83)-this.fingers)*mix;
    this.hand.x+=(-.105-(compact?.04:.064)*down-.027*arc+.022*sweep-this.hand.x)*mix;
    this.hand.y+=(-.17-(compact?.076:.092)*down+.034*sweep+.038*settle-this.hand.y)*mix;
    this.hand.z+=(.36+.106*windowWeight(t,.42,.55,.62,.85)-this.hand.z)*mix;
    return this;
  }

  // Only the rig's display targets move. Keep compact silhouettes clear of
  // overlapping fingers and preserve the authored third-person animation.
  contacts(right:{x:number;y:number;z:number},left:{x:number;y:number;z:number},compact:boolean) {
    this.palm.copy(right);
    this.other.copy(left);
    if (compact) {
      this.palm.x-=.022;
      this.palm.y-=.047;
      this.other.x+=.018;
      this.other.y-=.063;
    } else {
      this.palm.y-=.012;
      this.other.y-=.016;
    }
  }
}

/** Legacy artwork uses the world-space extent for every axis. Fit these
 * two shared proxies once, retaining the authored materials and buffers. */
export function legacyDisplayModel(source:Group, path:string):Group|undefined {
  const small=path.endsWith('/living/grenade.glb');
  if (!small && !path.endsWith('/living/launcher.glb')) return;
  const artwork=new Group();
  artwork.add(source.clone(true));
  if(small) artwork.rotation.x=Math.PI/2;
  const bounds=new Box3().setFromObject(artwork,true);
  const span=bounds.getSize(new Vector3());
  const extent=Math.max(span.x,span.y,span.z);
  if(!Number.isFinite(extent) || extent<=0) return;
  const scale=(small ? .18 : .47)/extent;
  artwork.scale.setScalar(scale);
  bounds.getCenter(artwork.position).multiplyScalar(-scale);
  artwork.position.y+=small ? .04 : -.018;
  artwork.position.z+=small ? .024 : .14;
  const display=new Group();
  display.name='legacy-avatar-display';
  display.add(artwork);
  return display;
}

// These two untextured arcade exports shipped with the same flat grey for
// every colour slot. Reuse the loader's private materials and authored split.
const graphite=[0x253449,0x65758a,0x1b2330,0xffb157,0xaf7047,0x35465a,0x8ca5b9];
const midnight=[0x819bad,0x38bcb6,0x293448];
export function shadeAvatarArtwork(source:Group,path:string) {
  const colors=path.endsWith('/living/q-rifle.glb') ? graphite
    : path.endsWith('/living/q-smg.glb') ? midnight : undefined;
  // This export bakes a second luminous marker into its artwork. It moves
  // with the avatar, which conflicts with the single passive HUD marker.
  const bakedMarker=path.endsWith('/weapons/adaptiveCombatRifleAttack.glb');
  if(!colors && !bakedMarker) return;
  const seen=new Set<MeshStandardMaterial>();
  source.traverse(node=>{
    if(!(node instanceof Mesh)) return;
    for(const m of Array.isArray(node.material) ? node.material : [node.material]) {
      if(!(m instanceof MeshStandardMaterial)) continue;
      if(bakedMarker && m.emissiveMap) m.emissiveIntensity=0;
      if(!colors || m.map || m.vertexColors || seen.has(m)) continue;
      const slot=seen.size;
      seen.add(m);
      if(slot>=colors.length) continue;
      m.color.setHex(colors[slot]);
      m.roughness=.4+(slot%3)*.12;
      m.metalness=.32;
    }
  });
}

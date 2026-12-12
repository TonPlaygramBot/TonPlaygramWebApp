import * as T from 'three';
import type { WindowPlan } from './shopWindows.mjs';

const asset = '/assets/tirana-streets/materials/shop-interiors.webp';
type Atlas = {map:T.Texture; users:number; ready:boolean};
let atlas:Atlas | undefined;

// Main street inserts, market inserts and the neighbourhood GLBs use the
// same WebGL texture. No asset request until a shop is within viewing range.
function acquire() {
  if (!atlas) {
    const record = {map:new T.Texture(), users:0, ready:false};
    record.map.colorSpace = T.SRGBColorSpace;
    record.map.anisotropy = 2;
    record.map.name = 'Tirana · twelve shop interiors';
    atlas = record;
    new T.ImageLoader().load(asset, image => {
      if (atlas !== record) return;
      record.map.image = image;
      record.map.needsUpdate = true;
      record.ready = true;
    }, undefined, () => {
      // The existing glass, counters and displays are the permanent fallback.
      record.ready = false;
    });
  }
  atlas.users++;
  return atlas;
}

// One virtual shallow room spans all panes in a bay. Intersect the view ray
// with the back, sides, ceiling and floor. Project the intersection back into
// the frontal atlas art. This keeps the room behind the real frames on turns.
function glassShader(shader:T.WebGLProgramParametersWithUniforms) {
  const varying = `
    varying vec3 vRoomEye;
    varying vec2 vShopUV;
    varying vec4 vRoom;
  `;
  shader.vertexShader = varying + `
    attribute vec4 opening;
    attribute vec4 room;
  ` + shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    mat3 basis = mat3(modelViewMatrix) * mat3(instanceMatrix);
    vRoomEye = -mvPosition.xyz * mat3(normalize(basis[0]),normalize(basis[1]),normalize(basis[2]));
    vRoom = room;
    vShopUV = opening.xy + uv * opening.zw;
  `);
  shader.fragmentShader = varying + shader.fragmentShader
    .replace('#include <map_fragment>',`
      vec3 eye = normalize(vRoomEye);
      vec2 slope = -eye.xy / max(.12,eye.z) / vRoom.zw;
      vec2 edge = mix(vShopUV,1.0-vShopUV,step(vec2(0.),slope));
      vec2 t = edge / max(abs(slope),vec2(.001));
      float depth = min(.93,min(t.x,t.y));
      vec2 tile = .5 + (vShopUV + depth*slope - .5) / (1.0 + .24*depth);
      tile.x = mix(tile.x,1.0-tile.x,vRoom.y);
      // Guard texels at every edge keep adjacent businesses out of mip samples.
      tile = mix(vec2(.032),vec2(.968),tile);
      // Raster interpolation can put 4.0 or 8.0 one ULP below the next
      // row. Quantize before both coordinates to avoid sampling two shops.
      float roomID = floor(vRoom.x+.5);
      vec2 tileID = vec2(mod(roomID,4.),2.-floor(roomID/4.));
      vec3 interior = texture2D(map,(tileID+tile)/vec2(4.,3.)).rgb;
      vec2 seal = min(vMapUv,1.-vMapUv);
      float shade = .72+.28*smoothstep(.0,.045,min(seal.x,seal.y));
      float fresnel = pow(1.-clamp(eye.z,0.,1.),3.);
      // Broad sky and vertical sunlight reflected in the outer glass.
      float band = abs(fract(.74*vShopUV.x+.15*vShopUV.y+.38*eye.x)-.5);
      float sky = smoothstep(-.42,.46,-eye.y);
      vec3 sheen = vec3(.52,.73,.89)*(.035+sky*.105+fresnel*.31+
        .045*(1.-smoothstep(.1,.15,band)));
      float transmission = shade * (1.-.72*fresnel);
      float lit = smoothstep(0.,.48,totalEmissiveRadiance.r);
      diffuseColor.rgb *= mix(1.,.27,lit)*(.28*transmission*interior + sheen);
    `)
    .replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance = interior*transmission*(vec3(.53)+totalEmissiveRadiance) + .20*sheen;
    `);
}

export class ShopWindowLayer {
  readonly mesh:T.InstancedMesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  private readonly opening:T.InstancedBufferAttribute;
  private readonly room:T.InstancedBufferAttribute;
  private readonly transform = new T.Matrix4();
  private atlas?:Atlas;
  private dead = false;

  constructor(capacity=48) {
    const geometry = new T.PlaneGeometry();
    const attribute = () => new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('opening',this.opening=attribute());
    geometry.setAttribute('room',this.room=attribute());
    const material = new T.MeshStandardMaterial({color:0xffffff,roughness:.47,metalness:0,
      emissive:0xffe7c7,emissiveIntensity:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    material.userData.environmentLight='business';
    material.userData.nightIntensity=.55;
    material.onBeforeCompile=glassShader;
    material.customProgramCacheKey=()=> 'tirana-shop-room-v3';
    this.mesh=new T.InstancedMesh(geometry,material,capacity);
    this.mesh.name='Tirana · street window displays';
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.count=0;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  setNightRetail() {
    this.mesh.material.emissiveIntensity=this.mesh.material.userData.nightIntensity;
  }

  begin() {this.mesh.count=0;}

  add(plan:WindowPlan, parent:T.Matrix4, distance:number, battery:boolean) {
    const mesh=this.mesh;
    if (this.dead || distance > (battery ? 42 : 78) ||
        mesh.count+plan.panes.length > Math.min(battery?30:96,mesh.instanceMatrix.count)) return;
    if (!this.atlas) {
      if (typeof document==='undefined' || !document.createElementNS) return;
      this.atlas=acquire();
      mesh.material.map=this.atlas.map;
    }
    if (!this.atlas.ready) return;
    for (const p of plan.panes) {
      const i=mesh.count++;
      this.transform.makeScale(p.w,p.h,1).setPosition(p.x,p.y,p.z);
      mesh.setMatrixAt(i,this.transform.premultiply(parent));
      this.opening.setXYZW(i,p.u,p.v,p.du,p.dv);
      this.room.setXYZW(i,plan.tile,Number(plan.flip),plan.width,plan.height);
    }
  }

  end() {
    const mesh=this.mesh;
    mesh.visible=!this.dead && mesh.count>0;
    if (!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate=this.opening.needsUpdate=this.room.needsUpdate=true;
  }

  dispose() {
    if (this.dead) return;
    this.dead=true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.atlas && --this.atlas.users===0) {
      this.atlas.map.dispose();
      atlas=undefined;
    }
    this.atlas=undefined;
  }
}

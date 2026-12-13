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
      float flags=floor(vRoom.y+.5);
      tile.x = mix(tile.x,1.0-tile.x,mod(flags,2.));
      // Guard texels at every edge keep adjacent businesses out of mip samples.
      tile = mix(vec2(.032),vec2(.968),tile);
      // Raster interpolation can put 4.0 or 8.0 one ULP below the next
      // row. Quantize before both coordinates to avoid sampling two shops.
      float roomID = floor(vRoom.x+.5);
      vec2 tileID = vec2(mod(roomID,4.),2.-floor(roomID/4.));
      vec3 interior = texture2D(map,(tileID+tile)/vec2(4.,3.)).rgb;
      // A case at the front has its own parallax. Use actual metres for
      // shelf spacing. The panel is clipped by both the room and the door.
      float fitting=floor(flags*.5);
      vec2 panel=(vShopUV+.24*slope)*vRoom.zw-vec2(.09,.43);
      float footprint=max(fwidth(panel.x),fwidth(panel.y));
      float span=min(vRoom.z*.36,1.68);
      if(fitting>.5&&depth>.24&&panel.x>0.&&panel.x<span&&panel.y>0.&&panel.y<1.24){
        float level=panel.y/.4;
        float row=floor(level);
        bool books=fitting==2.;
        bool brass=fitting==3.;
        vec2 grid=vec2(panel.x/(books?.068:brass?.202:.171),level);
        vec2 cell=fract(grid);
        float variety=fract(dot(floor(grid),vec2(.319,.697))+mod(flags,2.)*.27);
        float shelf=1.-smoothstep(.071,.085,cell.y);
        float top=books?.62+.34*variety:brass?.35+.19*variety:.59;
        float inset=books?.044:brass?.19:.23;
        vec3 stock=mix(vec3(.052,.093,.135),vec3(.576,.216,.095),variety);
        if(books)stock=mix(stock,vec3(.66,.60,.39),step(.76,variety));
        else if(brass)stock=mix(vec3(.95,.58,.23),vec3(.41,.47,.51),variety);
        else if(abs(cell.x-.5)<.226&&cell.y>.147&&cell.y<.54)
          stock=mix(vec3(.035,.13,.21),vec3(.08,.69,.91),cell.y+variety*.48);
        float product=step(inset,min(cell.x,1.-cell.x))*step(.08,cell.y)*step(cell.y,top)*step(row,2.);
        vec3 backing=brass?vec3(.08,.045,.04):vec3(.056,.072,.083);
        vec3 strip=brass?vec3(.62,.41,.19):vec3(.59,.59,.56);
        vec3 goods=mix(backing,stock,product*(1.-smoothstep(.009,.055,footprint)));
        vec3 display=mix(goods,strip,shelf);
        float fade=1.-smoothstep(.026,.077,footprint);
        interior=mix(interior,display,.92*fade);
      }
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
    material.customProgramCacheKey=()=> 'tirana-shop-room-v4';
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
      this.room.setXYZW(i,plan.tile,Number(plan.flip)+2*(plan.fitting??0),plan.width,plan.height);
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

import {FittingMap} from '../tirana-city-completion/FittingMap';
import {RetailChanges,uploadRetailBatch} from './retailBatches';
import * as T from 'three';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {storeBead,storeGlassUniforms,storeReflection} from './shopGlassFinish';
import {shopDiningFinish} from './shopDiningFinish';
import {shopCafeActivity} from './shopCafeActivity';
import {shopFixtures} from './shopFixtures';
import {shopDisplayParts} from './shopDisplayArt.mjs';
import type { WindowPlan } from './shopWindows.mjs';

const asset = '/assets/tirana-streets/materials/shop-interiors.webp';
type Atlas = {map:T.Texture; users:number; ready:boolean; goods?:ShopGoods; retail?:ShopGoods; careerRetail?:ShopGoods; workshop?:ShopGoods; service?:ShopGoods};

// Start work outside the street draw and only for nearby eligible windows.
// An unloaded, cancelled or failed image leaves the original room untouched.
class ShopGoods {
  private source:Generator<string,void,unknown>;
  private pieces:string[]=[];
  private timer:ReturnType<typeof setTimeout>;
  constructor(private readonly page:0|1|2|3,career=false) {
    this.source=shopDisplayParts(page,career);
    this.timer=setTimeout(()=>this.prepare(),0);
  }
  private image?:HTMLImageElement;
  private url?:string;
  map?:T.Texture;

  private prepare() {
    // Only one job per page, with a soft two-millisecond slice between
    // complete trades. The timeout can be cancelled on scene teardown.
    const until=performance.now()+2;
    do {
      const next=this.source.next();
      if (next.done) {
        this.load();
        return;
      }
      this.pieces.push(next.value);
    } while (performance.now()<until);
    this.timer=setTimeout(()=>this.prepare(),0);
  }

  private load() {
    const image=this.image=new Image();
    this.url=URL.createObjectURL(new Blob(this.pieces,{type:'image/svg+xml'}));
    this.pieces.length=0;
    image.onload=()=>{
      if (image!==this.image) return;
      const map=this.map=new T.Texture(image);
      map.name=this.page===3?'Tirana · service displays':this.page===2?'Tirana · workshops':this.page?'Tirana · retail displays':'Tirana · shop counters and shelves';
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=2;
      map.needsUpdate=true;
      this.release();
    };
    image.onerror=()=>this.release();
    image.src=this.url;
  }

  private release() {
    if (this.url) URL.revokeObjectURL(this.url);
    if (this.image) this.image.onload=this.image.onerror=null;
    this.url=this.image=undefined;
  }

  dispose() {
    clearTimeout(this.timer);
    this.source.return();
    this.pieces.length=0;
    this.release();
    this.map?.dispose();
  }
}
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
function glassShader(shader:T.WebGLProgramParametersWithUniforms,weather?:StreetGlassWeather,leaves=false) {
  const varying = `
    ${weather?'varying vec2 vStoreSpan;':''}
    ${leaves?'varying float leafU;':''}
    varying vec3 vRoomEye;
    varying vec2 vShopUV;
    varying vec4 vRoom;
    varying vec4 vDisplay;
  `;
  shader.vertexShader = varying + `
    attribute vec4 opening;
    attribute vec4 room;
    attribute vec4 windowDisplay;
  ` + shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    mat3 basis = mat3(modelViewMatrix) * mat3(instanceMatrix);
    vRoomEye = -mvPosition.xyz * mat3(normalize(basis[0]),normalize(basis[1]),normalize(basis[2]));
    ${weather?'vStoreSpan = opening.zw * room.zw;':''}
    ${leaves?'leafU=uv.x;':''}
    vRoom = room;
    vDisplay = windowDisplay;
    vShopUV = opening.xy + uv * opening.zw;
  `);
  shader.fragmentShader = varying + shopFixtures + `
    ${weather?storeGlassUniforms:''}
    ${leaves?shopCafeActivity+shopDiningFinish:''}
    uniform sampler2D shopGoods;
    uniform sampler2D shopRetail;
    uniform sampler2D shopWorkshop;
    uniform sampler2D shopService;
    vec3 counterLayer(vec3 behind, vec2 cell, vec2 uv, float amount, float page, float palette) {
      // Each 240 px cell has an 8 px transparent gutter. Fade out before
      // the mip footprint can reach merchandise from another business.
      vec2 edge=min(uv,1.-uv);
      vec2 texel=cell+vec2(.03125)+.9375*clamp(uv,0.,1.);
      vec4 goods=page>2.5?texture2D(shopService,.25*texel):
        page>1.5?texture2D(shopWorkshop,.25*texel):
        page>.5?texture2D(shopRetail,.25*texel):texture2D(shopGoods,.25*texel);
      // Vary saturated fabrics, covers and displays. Protect whites, metals
      // and dark neutrals from the palette shift.
      if(palette>.5) {
        vec3 c=goods.rgb;
        vec3 alt=palette<1.5?c.bgr:palette<2.5?c.grb:c.gbr;
        // Continuous masks avoid abrupt seams along glossy fabric and
        // shelf highlights. Preserve gold fittings and green foliage.
        float dye=smoothstep(.015,.18,max(c.r,c.b)-c.g);
        float brass=smoothstep(.015,.12,c.g-1.8*c.b);
        goods.rgb=mix(c,alt,.72*dye*(1.-brass));
      }
      return mix(behind,goods.rgb,amount*goods.a*smoothstep(.0,.012,min(edge.x,edge.y)));
    }
  ` + shader.fragmentShader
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
      vec3 unfurnished=interior;
      // A case at the front has its own parallax. Use actual metres for
      // shelf spacing. The panel is clipped by both the room and the door.
      float finish=floor(mod(flags,128.)/32.);
      float fitting=floor(mod(flags,32.)*.5);
      vec2 panel=(vShopUV+.24*slope)*vRoom.zw-vec2(.09,.43);
      float footprint=max(fwidth(panel.x),fwidth(panel.y));
      float span=min(vRoom.z*.36,1.68);
      if(fitting>.5&&fitting<3.5&&depth>.24&&panel.x>0.&&panel.x<span&&panel.y>0.&&panel.y<1.24){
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
      // Centre the relief on the primary display, even on scaled Blender
      // kits. A ray that reaches a side wall first cannot see the fitting.
      float bay=min(vDisplay.y-.098,1.89);
      if(roomID==11.&&fitting>3.5&&fitting<9.5&&footprint<.068){
        vec2 stage=vMapUv*vDisplay.yz+min(.72,depth)*slope*vRoom.zw;
        vec3 lining=displayStage(stage,vDisplay.yz,fitting,mod(flags,2.));
        interior=mix(interior,lining,.96*(1.-smoothstep(.023,.068,footprint)));
      }
      panel=vMapUv*vDisplay.yz+.24*slope*vRoom.zw-vec2(.5*(vDisplay.y-bay),.13);
      if(fitting>3.5&&fitting<9.5&&depth>.24&&footprint<.068&&panel.x>0.&&panel.x<bay&&panel.y>0.&&panel.y<1.24){
        vec2 q=panel/vec2(bay,1.24);
        vec3 art=interior;
        float drop=1.-smoothstep(.025,.19,abs(q.y-.08));
        art*=1.-.49*drop*smoothstep(.0,.09,min(q.x,1.-q.x));
        vec3 bronze=vec3(.67,.45,.22);
        vec3 ivory=vec3(.86,.78,.63);
        float seed=mod(flags,2.);
        if(fitting==4.){
          // A rail with hanging clothes, shoulder slopes and a collar.
          vec2 v=vec2(abs(fract(q.x*3.)-.5),q.y);
          float style=mod(floor(q.x*3.)+seed,3.);
          if(abs(q.y-.94)<.009||v.x<.026&&q.y>.81&&q.y<.95||abs(q.x-.5)>.49&&q.y<.94)art=bronze;
          float hem=.095+.058*style;
          float sleeve=step(.31,v.x);
          if(v.x<.41+.10*(.42-v.y)&&v.y>hem+sleeve*(.27-hem)&&v.y<.86-v.x*.19){
            vec3 dye=style<.5?vec3(.028,.047,.064):style<1.5?vec3(.23,.043,.033):vec3(.49,.40,.28);
            art=dye*(.52+.37*v.y+.18*cos(41.*v.x))*(1.-.44*sleeve);
            if(v.y>.70+v.x*.57)art=vec3(.029,.023,.018);
            if(v.x<.012&&v.y<.72)art*=.53;
          }
        }else if(fitting==5.){
          // Machined wheel on a showroom plinth. Use metres for the circle.
          vec2 v=abs(panel-vec2(bay*.5,.58));
          float r=length(v);
          float rimLight=.7+.51*(panel.y-.58);
          if(r<.448)art=vec3(.012+.009*cos(122.*r))*rimLight;
          float spoke=min(min(v.x,v.y),abs(v.x-v.y)*.707);
          if(r<.343&&(r>.308||spoke<.022||r<.081))
            art=mix(vec3(.073,.084,.095),vec3(.63,.68,.73),smoothstep(.005,.022,spoke))*rimLight;
          if(abs(r-.403)<.006||r<.033)art=vec3(.05)*rimLight;
          if(length(v-vec2(.037))<.011)art=vec3(.048);
          if(q.y<.106)art=mix(vec3(.043),bronze,step(.085,q.y));
        }else if(fitting==6.){
          // Upholstered showroom seat, stitched cushions and timber feet.
          float x=abs(q.x-.5);
          vec3 fabric=mix(vec3(.066,.18,.14),vec3(.23,.11,.056),seed);
          if(x>.34&&x<.39&&q.y<.16)art=vec3(.061,.036,.019);
          vec2 cushion=abs(vec2(x-.19,q.y-.431));
          if(length(max(cushion-vec2(.14,.13),0.))<.049)
            art=fabric*(.33+1.8*(q.y-.26))*smoothstep(.001,.026,x);
          if(x<.43&&q.y>.104&&q.y<.286)art=fabric*(.31+.61*smoothstep(.19,.28,q.y));
          if(x<.38&&abs(q.y-.28)<.007)art*=.27;
          if(abs(x-.412)<.058&&q.y>.115&&q.y<.418-19.*(x-.412)*(x-.412))
            art=fabric*(.51+.63*smoothstep(.31,.41,q.y));
          vec2 pillow=mat2(.956,.292,-.292,.956)*vec2(x-.24,q.y-.412);
          if(length(max(abs(pillow)-.079,0.))<.029)
            art=mix(bronze,ivory,smoothstep(-.12,.112,pillow.y))*(.64+.28*smoothstep(-.04,.1,pillow.x));
        }else if(fitting==7.){
          // Framed original abstract landscape.
          vec2 edgeDist=abs(q-.5);
          if(q.y<.16&&abs(edgeDist.x-.23)<.019)art=vec3(.096,.054,.027);
          if(edgeDist.x<.46&&edgeDist.y<.39)art=bronze;
          if(edgeDist.x<.44&&edgeDist.y<.37)art=ivory;
          if(edgeDist.x<.39&&edgeDist.y<.32){
            art=mix(vec3(.73,.39,.21),vec3(.21,.32,.51),q.y);
            if(length(q-vec2(.69,.66))<.074)art=ivory;
            if(q.y<.61-abs(q.x-.31)*.59)art=vec3(.08,.17,.22);
            if(q.y<.48-abs(q.x-.72)*.31)art=vec3(.12,.27,.26);
          }
        }else if(fitting==8.){
          // Flower buckets in two staggered rows.
          vec2 v=fract(q*vec2(3.,2.))-.5;
          if(v.y<-.445)art=vec3(.093,.064,.047);
          if(abs(v.x)<.295+v.y*.21&&v.y<-.04)art=vec3(.31,.115,.049)*(.32+.91*smoothstep(-.21,.19,v.x));
          if(length((v-vec2(0.,.098))*vec2(1.,1.43))<.475){
            vec2 cells=q*vec2(14.,12.);
            float tone=fract(dot(floor(cells),vec2(.547,.115)));
            vec2 petal=fract(cells)-.5;
            art=vec3(.028,.116,.049)*(.73+tone);
            if(length(petal)<.18+.24*tone)
              art=mix(vec3(.48,.058,.088),ivory,step(.63,tone))*(.53+petal.y);
          }
        }else{
          vec2 v=fract(q*vec2(2.,3.));
          if(v.y<.074)art=bronze;
          float upper=.27+.23*(1.-smoothstep(.36,.65,v.x))-.046*cos(16.*v.x);
          if(v.y>.078&&v.y<upper&&v.x>.08&&v.x<.92)
            art=mix(vec3(.042,.031,.024),ivory,1.-step(.146,v.y));
        }
        interior=mix(interior,art,.95*(1.-smoothstep(.025,.068,footprint)));
      }
      // The counter and stock project independently through this pane.
      // A ray must reach the fitting before the room's side wall or floor.
      if(abs(vDisplay.x)>.5 && footprint<.064 && depth>.15) {
        // Four palettes of the original two pages occupy 0–63. Workshops
        // use 64–95 and service displays use 96–127, eight trades each.
        float slot=floor(abs(vDisplay.x)+.5)-1.;
        float page=slot>=64.?floor(slot/32.):floor(mod(slot,16.)/8.);
        float palette=slot>=64.?floor(mod(slot,32.)/8.):floor(slot/16.);
        float index=mod(slot,8.);
        vec2 cell=vec2(mod(index,4.),3.-floor(index*.25));
        vec2 extent=vDisplay.yz;
        vec2 local=(vMapUv-vec2(.5,0.))*extent;
        vec2 scale=vec2(sign(vDisplay.w),1.)/vec2(clamp(.96*extent.x,1.21,2.08),min(1.95,.96*extent.y));
        vec2 ray=slope*vRoom.zw;
        float amount=abs(vDisplay.w)*(1.-smoothstep(.024,.064,footprint));
        // Keep the original phone, book or jewelry case until the new
        // artwork resolves, then fade between them instead of stacking both.
        if(page>.5 && fitting>.5) interior=mix(interior,unfurnished,amount);
        ${leaves?`
        #ifdef TIRANA_CAFE_ACTIVITY
        // Slot zero is the café on the first page. Other trades, the door
        // and the unloaded atlas never enter these close-up effects.
        float cafeDetail=!paneEconomy && slot==0.?amount*(1.-smoothstep(.005,.015,footprint)):0.;
        #endif`:''}
        if(depth>.53) {
          vec2 shelfUV=(local+.53*ray)*scale+vec2(.5,0.);
          interior=counterLayer(interior,cell,shelfUV,amount,page,palette);
          ${leaves?`
          #ifdef TIRANA_CAFE_ACTIVITY
          if(cafeDetail>.0)interior=espressoMachine(interior,shelfUV,cafeDetail,max(.15,footprint*.5*240.*abs(scale.x)));
          #endif`:''}
        }
        if(vDisplay.x>0.) {
          vec2 frontUV=(local+.15*ray)*scale+vec2(.5,0.);
          interior=counterLayer(interior,cell-vec2(0.,2.),frontUV,amount,page,palette);
          ${leaves?`
          #ifdef TIRANA_CAFE_ACTIVITY
          if(cafeDetail>.0)interior=coffeeSteam(interior,frontUV,cafeDetail);
          #endif
          #ifdef TIRANA_DINING_FINISH
          if(slot==1. && !paneEconomy && footprint<.015) {
            float detail=amount*(1.-smoothstep(.005,.015,footprint));
            float aa=max(.18,120.*footprint*abs(scale.x));
            interior=diningTable(interior,frontUV,detail,aa,eye.x*sign(scale.x));
          }
          #endif`:''}
        }
      }
      float lit = smoothstep(0.,.48,totalEmissiveRadiance.r);
      if(footprint<.066 && roomID>=6.) {
        float closeUp=1.-smoothstep(.016,.066,footprint);
        vec2 extent=vRoom.zw;
        vec2 ray=slope*extent;
        vec2 glass=vShopUV*extent;
        vec3 detail=interior;
        if(fitting>=10. && depth>.19) {
          vec2 size=vDisplay.yz;
          vec2 point=vMapUv*size+.19*ray;
          float counterWidth=clamp(size.x-.072,.01,2.16);
          vec2 unit=(point-vec2(.5*(size.x-counterWidth),.039))/vec2(counterWidth,1.21);
          vec2 inset=max(abs(unit-.5)-.5,0.);
          detail*=.84+.16*smoothstep(.0,.07,length(inset));
          if(min(unit.x,unit.y)>.0 && max(unit.x,unit.y)<1.)
            detail=chilledCase(unit,fitting,mod(flags,2.));
        }
        if(finish>.5) {
          vec2 inside=glass+.055*ray;
          vec3 film=serviceWindow(detail,glass,vec2(inside.x,extent.y-inside.y),finish,mod(flags,2.),depth);
          // Retain the privacy film on clinics. A lighter band on opticians'
          // displays lets frames read through the glass as the shop resolves.
          float frames=abs(vDisplay.x)>96.5 && finish==1.?abs(vDisplay.w):0.;
          detail=mix(film,detail,.59*frames);
        }
        vec2 rail=glass+.135*ray;
        if(depth>.135 && rail.y>extent.y-1.5)
          detail=displayRail(detail,vec2(rail.x,extent.y-rail.y),extent.x,lit,finish>.5||roomID==8.||fitting>=10.);
        interior=mix(interior,detail,closeUp);
      }
      // A ribbed blind sits inside the glass. The same metre grid
      // spans all panes, so slats meet across a central door.
      float travel=clamp(4.*(vRoom.y-flags),0.,1.);
      float uncovered=flags>=128.?travel:1.-travel;
      vec2 shutter=(vShopUV+.038*slope)*vRoom.zw;
      shutter.y-=uncovered*vRoom.w;
      float ribWidth=fwidth(shutter.y)/.073;
      vec3 transmittedRoom;
      vec3 opaqueShutter=vec3(0.);
      ${leaves?'float shutterRough=-1.;':''}
      if(uncovered<1. && (shutter.y>=0. || uncovered==0.)){
        float row=shutter.y/.073;
        float rib=fract(row);
        float fade=1.-smoothstep(.24,.85,ribWidth);
        float seam=smoothstep(.02,.13,rib)*(1.-smoothstep(.90,1.,rib));
        float slat=mix(.84,.42+.53*seam+.26*(1.-rib),fade);
        float foot=smoothstep(.098,.114,shutter.y);
        vec3 metal=mix(vec3(.118,.134,.141),vec3(.202,.166,.125),mod(roomID,2.));
        ${leaves?`
        // Different leaves for a narrow entrance and a wide display.
        // Keep real slot cutouts, shade, and millimetre seams on the original clock.
        float detail=fittingStrength*fade;
        if(detail>0.){
          bool doorLeaf=vStoreSpan.x<1.52;
          float u=clamp(leafU+.038*slope.x*vRoom.z/max(.1,vStoreSpan.x),.015,.985);
          vec2 leaf=vec2(doorLeaf?u/3.:(1.+2.*u)/3.,clamp(shutter.y/vRoom.w,.008,.992));
          vec4 paint=texture2D(fittingMap,leaf);
          metal=mix(metal,paint.rgb*(.39+metal*.86),detail*.80);
          shutterRough=clamp(paint.a,.37,.88);
        }`:''}
        vec2 vent=abs(fract(vec2(shutter.x/.095,row))-.5);
        float holes=(1.-smoothstep(.11,.21,vent.y))*(1.-smoothstep(.20,.31,vent.x));
        float slots=step(1.55,shutter.y)*holes*fade;
        // The shutter's opaque painted metal reflects light but does not
        // emit the artificial light used to represent a room behind glass.
        // Preserve the original leakage through the perforated vent slots.
        transmittedRoom=.076*interior*slots*mix(.95,.22,lit);
        opaqueShutter=metal*slat*(.48+.52*foot)*(1.-slots);
        interior=mix(metal*slat*(.48+.52*foot),.076*interior,slots);
        interior*=mix(.95,.22,lit);
      }else{
        if(uncovered<1.)interior*=.62+.38*smoothstep(.0,.082,-shutter.y);
        transmittedRoom=interior;
      }
      vec2 seal = min(vMapUv,1.-vMapUv);
      float shade = .72+.28*smoothstep(.0,.045,min(seal.x,seal.y));
      float fresnel = pow(1.-clamp(eye.z,0.,1.),3.);
      // Broad sky and vertical sunlight reflected in the outer glass.
      float band = abs(fract(.74*vShopUV.x+.15*vShopUV.y+.38*eye.x)-.5);
      float sky = smoothstep(-.42,.46,-eye.y);
      vec3 sheen = vec3(.52,.73,.89)*(.035+sky*.105+fresnel*.31+
        .045*(1.-smoothstep(.1,.15,band)));
      ${weather?storeReflection:''}
      // Reflect a soft row of opposite balconies. Derive position from the
      // view ray so panes on the same frontage carry a continuous silhouette.
      vec2 street=-eye.xy/max(.33,eye.z)*vec2(5.8,4.8);
      vec2 blur=clamp(fwidth(street),.018,.26);
      float roof=2.7+.48*sin(floor(street.x*.31)*4.1);
      float block=1.-smoothstep(roof-blur.y,roof+blur.y,street.y);
      vec2 bayEdge=abs(fract(street)-.5);
      vec2 bayMask=1.-smoothstep(vec2(.27,.29)-blur,vec2(.27,.29)+blur,bayEdge);
      float ledge=1.-smoothstep(.035,.035+blur.y,abs(fract(street.y)-.11));
      float reflection=block*smoothstep(-1.1,-.28,street.y)*(1.-smoothstep(.05,.13,footprint));
      sheen=mix(sheen,vec3(.22,.17,.13)*(.61-.44*bayMask.x*bayMask.y+.29*ledge),
                reflection*(.32+.22*fresnel)*(1.-.8*lit));
      float transmission = shade * (1.-.72*fresnel);
      // The opaque part is lit by scene lights rather than room brightness.
      // Remove only its old, room-dimmed diffuse term before applying a
      // conservative painted-metal reflectance through the outer glass.
      float roomDim=mix(1.,.27,lit);
      diffuseColor.rgb *= roomDim*(.28*transmission*interior + sheen) +
        transmission*opaqueShutter*(.70-.28*roomDim*mix(.95,.22,lit));
      ${weather?storeBead:''}
    `)
    .replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance = transmittedRoom*transmission*(vec3(.53)+totalEmissiveRadiance) + .20*sheen;
    `);
}

export class ShopWindowLayer {
  readonly mesh:T.InstancedMesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  private readonly opening:T.InstancedBufferAttribute;
  private readonly room:T.InstancedBufferAttribute;
  private readonly display:T.InstancedBufferAttribute;
  private readonly goods:T.IUniform<T.Texture|null>={value:null};
  private readonly workshop:T.IUniform<T.Texture|null>={value:null};
  private readonly service:T.IUniform<T.Texture|null>={value:null};
  private readonly retail:T.IUniform<T.Texture|null>={value:null};
  private readonly transform = new T.Matrix4();
  private atlas?:Atlas;
  private dead = false;
  private readonly shutters?:FittingMap;
  private nearShutter=false;
  private readonly changes?:RetailChanges;

  constructor(capacity=48,weather?:StreetGlassWeather,private readonly careerDetail=false) {
    if(careerDetail)this.changes=new RetailChanges();
    if(careerDetail && weather)this.shutters=new FittingMap('leaves');
    const geometry = new T.PlaneGeometry();
    const attribute = () => new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('opening',this.opening=attribute());
    geometry.setAttribute('room',this.room=attribute());
    geometry.setAttribute('windowDisplay',this.display=attribute());
    const material = new T.MeshStandardMaterial({color:0xffffff,roughness:.47,metalness:0,
      emissive:0xffe7c7,emissiveIntensity:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    material.userData.environmentLight='business';
    material.userData.nightIntensity=.55;
    material.onBeforeCompile=shader=>{
      shader.uniforms.shopGoods=this.goods;
      shader.uniforms.shopRetail=this.retail;
      shader.uniforms.shopWorkshop=this.workshop;
      shader.uniforms.shopService=this.service;
      glassShader(shader,weather,!!this.shutters);
      if(this.shutters){
        this.shutters.bind(shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          if(shutterRough>=0.)roughnessFactor=mix(roughnessFactor,shutterRough,1.-smoothstep(.24,.85,ribWidth));`);
      }
      if(weather){
        shader.uniforms.shopWeather=weather;
        bindStreetSky(shader,weather);
      }
    };
    material.customProgramCacheKey=()=>weather?'tirana-shop-room-career-v2'+Number(!!this.shutters)+streetSkyKey(weather):'tirana-shop-room-v12';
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

  begin() {this.mesh.count=0;this.nearShutter=false;}

  add(plan:WindowPlan, parent:T.Matrix4, distance:number, battery:boolean, open?:boolean, travel=0) {
    const mesh=this.mesh;
    if (this.dead || distance > (battery ? 42 : 78) ||
        mesh.count+plan.panes.length > Math.min(battery?30:96,mesh.instanceMatrix.count)) return;
    if (!this.atlas) {
      if (typeof document==='undefined' || !document.createElementNS) return;
      this.atlas=acquire();
      mesh.material.map=this.atlas.map;
    }
    if (!this.atlas.ready) return;
    if(!battery&&distance<42&&(open===false||travel>0))this.nearShutter=true;
    const range=battery?21:42;
    const use=plan.service??plan.workshop??plan.showcase;
    const service=plan.service!==undefined;
    const workshop=plan.workshop!==undefined;
    let show=0;
    const retail=use!==undefined && use>=8;
    if ((open!==false || travel>0) && plan.panes.length>1 && use!==undefined && (!plan.fitting || ((retail||service) && plan.fitting<=3)) && distance<range &&
        typeof Image!=='undefined' && typeof URL.createObjectURL==='function') {
      const goods=service?(this.atlas.service??=new ShopGoods(3)):
        workshop?(this.atlas.workshop??=new ShopGoods(2)):
        // Dress the books in the existing retail page before upload. Keep
        // its deferred job separate if a preview and Career overlap.
        retail&&this.careerDetail?(this.atlas.careerRetail??=new ShopGoods(1,true)):
        retail?(this.atlas.retail??=new ShopGoods(1)):(this.atlas.goods??=new ShopGoods(0));
      if (goods.map) {
        (service?this.service:workshop?this.workshop:retail?this.retail:this.goods).value=goods.map;
        const palette=plan.palette??0;
        show=use+1+(service?96+8*palette:workshop?64+8*palette:16*palette);
      }
    }
    // Signed cell selects the complete bay or just a mirrored rear shelf.
    // The final pane is the door. Explicit zeros are important on slot reuse.
    const fade=(plan.flip?-1:1)*T.MathUtils.clamp((range-distance)/8,0,1);
    const primary=(service||workshop||retail) && plan.flip && plan.panes.length===3 ? 1 : 0;
    // A neutral timber wall keeps supermarket stock and unrelated dress
    // forms out of the new book, watch and cosmetics cases at all distances.
    const backing=(service&&plan.fitting===2)||use===14||use===15||(use===13&&plan.tile===9)?11:plan.tile;
    for (let j=0;j<plan.panes.length;j++) {
      const p=plan.panes[j];
      const i=mesh.count++;
      this.transform.makeScale(p.w,p.h,1).setPosition(p.x,p.y,p.z);
      mesh.setMatrixAt(i,this.transform.premultiply(parent));
      this.opening.setXYZW(i,p.u,p.v,p.du,p.dv);
      // The low bit mirrors the room, four bits identify the fixture and
      // two more carry the fixed pane finish. Sizes use the physical width,
      // including the parent scale of the four-metre neighbourhood kit.
      const fixed=j<plan.panes.length-1;
      const finish=fixed ? plan.finish??0 : 0;
      const fitting=plan.fitting??0;
      const chilled=fitting>=10;
      if (show && fixed)
        this.display.setXYZW(i,(j!==primary||plan.shelvesOnly)?-show:show,p.du*plan.width,p.h,j?-fade:fade);
      else if(fitting>=4 && fixed) this.display.setXYZW(i,0,p.du*plan.width,p.h,0);
      else this.display.setXYZW(i,0,0,0,0);
      const paneFixture=fitting<4 || (chilled ? fixed : j===0) ? fitting : 0;
      const flags=Number(plan.flip)+2*paneFixture+32*finish+(open===false?128:0);
      // The fractional quarter carries motion without changing the packed
      // bits under rounding, or consuming another vertex attribute.
      this.room.setXYZW(i,backing,flags+.25*travel,plan.width,plan.height);
    }
  }

  end() {
    const mesh=this.mesh;
    mesh.visible=!this.dead && mesh.count>0;
    this.shutters?.update(mesh.visible && this.nearShutter,false);
    if (!mesh.visible) return;
    if(this.changes)this.changes.commit(mesh,this.opening,this.room,this.display);
    else uploadRetailBatch(mesh,this.opening,this.room,this.display);
  }

  dispose() {
    if (this.dead) return;
    this.dead=true;
    this.shutters?.dispose();
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.atlas && --this.atlas.users===0) {
      this.atlas.service?.dispose();
      this.atlas.workshop?.dispose();
      this.atlas.careerRetail?.dispose();
      this.atlas.retail?.dispose();
      this.atlas.goods?.dispose();
      this.atlas.map.dispose();
      atlas=undefined;
    }
    this.service.value=this.workshop.value=this.retail.value=this.goods.value=null;
    this.atlas=undefined;
  }
}

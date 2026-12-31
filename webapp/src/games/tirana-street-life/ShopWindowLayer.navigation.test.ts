import * as T from 'three';
import {linkStreetSky} from '../tirana-neighbourhood/streetSky';
import {afterEach, expect, it, vi} from 'vitest';
import {ShopWindowLayer} from './ShopWindowLayer';
import {shopDisplayParts} from './shopDisplayArt.mjs';
import {windowPlan} from './shopWindows.mjs';

const plan = windowPlan({id:'cafe', buildingId:'42', width:4, kind:'cafe'})!;
const origin = new T.Matrix4().makeTranslation(3,0,4);
const layers:ShopWindowLayer[]=[];
function layer(limit=48) {
  const display=new ShopWindowLayer(limit);
  layers.push(display);
  return display;
}
function draw(display:ShopWindowLayer,distance=5,battery=false) {
  display.begin();
  display.add(plan,origin,distance,battery);
  display.end();
}
afterEach(()=>{
  layers.splice(0).forEach(display=>display.dispose());
  vi.restoreAllMocks();
});

it('loads one deferred atlas across both street layers and frees it with the last user',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const street=layer(), district=layer();
  draw(street,80); draw(district,43,true);
  expect(request).not.toHaveBeenCalled();
  draw(street); draw(district);
  expect(street.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
  const texture=street.mesh.material.map!;
  expect(district.mesh.material.map).toBe(texture);
  const dispose=vi.spyOn(texture,'dispose');
  request.mock.calls[0][1]!(new Image());
  draw(street);
  expect(street.mesh.count).toBe(2);
  expect(street.mesh.visible).toBe(true);
  const matrix=new T.Matrix4();
  street.mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[12]).toBeCloseTo(3+plan.panes[0].x);
  expect(matrix.elements[14]).toBeCloseTo(4+plan.panes[0].z);
  expect(street.mesh.material.emissiveIntensity).toBe(0);
  street.setNightRetail();
  expect(street.mesh.material.emissiveIntensity).toBeGreaterThan(0);
  draw(street,80);
  expect(street.mesh.visible).toBe(false);
  street.dispose(); street.dispose();
  expect(dispose).not.toHaveBeenCalled();
  draw(district);
  expect(district.mesh.count).toBe(2);
  district.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('never leaves half a display or revives a disposed layer after an image response',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const previous=layer(), current=layer(3);
  draw(previous);
  const stale=previous.mesh.material.map!;
  previous.dispose();
  draw(current);
  request.mock.calls[0][1]!(new Image());
  draw(current);
  expect(stale.image).toBeNull();
  expect(current.mesh.visible).toBe(false);
  request.mock.calls[1][1]!(new Image());
  draw(current);
  current.add(plan,origin,2,false);
  expect(current.mesh.count).toBe(2);
  draw(previous);
  expect(previous.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
});

it('leaves the base glazing alone on a failed request without retrying every update',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const display=layer();
  draw(display);
  request.mock.calls[0][3]!(new Error('offline'));
  draw(display); draw(display);
  expect(display.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
});

it('packs each retail fitting and flip in the existing room attribute without changing the atlas',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const display=layer();
  draw(display);
  request.mock.calls[0][1]!(new Image());
  const rooms=display.mesh.geometry.getAttribute('room');
  for(const fitting of [1,2,3])for(const flip of [false,true]){
    display.begin();
    display.add({...plan,fitting,flip},origin,2,false);
    display.end();
    expect(rooms.getX(0)).toBe(plan.tile);
    expect(rooms.getY(1)).toBe(fitting*2+Number(flip));
    expect(rooms.getZ(0)).toBe(Math.fround(plan.width));
  }
});

it('shares one deferred local display texture, leaves the door clear and resets reused slots',()=>{
  vi.useFakeTimers();
  const create=vi.fn(()=>'blob:stock'),revoke=vi.fn();
  const image=new Image();
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const street=layer(),district=layer();
  draw(street);draw(district);
  request.mock.calls[0][1]!(new Image());
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create; static revokeObjectURL=revoke;});
  vi.stubGlobal('Image',class {constructor(){return image;}});
  try {
    draw(street,43);draw(district,22,true);
    vi.runAllTimers();
    expect(create).not.toHaveBeenCalled();
    draw(street); draw(district);
    vi.runAllTimers();
    expect(create).toHaveBeenCalledTimes(1);
    const slots=street.mesh.geometry.getAttribute('windowDisplay');
    expect(slots.getX(0)).toBe(0);
    image.onload!(new Event('load'));
    expect(revoke).toHaveBeenCalledWith('blob:stock');
    draw(street);draw(district);
    expect(slots.getX(0)).toBe(1);
    expect(slots.getY(0)).toBeCloseTo(plan.width*plan.panes[0].du);
    expect(slots.getX(1)).toBe(0);
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    street.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    const map=shader.uniforms.shopGoods.value as T.Texture;
    expect(map.image).toBe(image);
    expect(map.colorSpace).toBe(T.SRGBColorSpace);
    const dispose=vi.spyOn(map,'dispose');
    street.begin();
    street.add({...plan,showcase:5,panes:[plan.panes[0],plan.panes[0],plan.panes[1]]},origin,1,false);
    street.end();
    expect([0,1,2].map(i=>slots.getX(i))).toEqual([6,-6,0]);
    street.begin();
    street.add({...plan,showcase:5,shelvesOnly:true,panes:[plan.panes[0],plan.panes[0],plan.panes[1]]},origin,1,false);
    street.end();
    expect([0,1,2].map(i=>slots.getX(i))).toEqual([-6,-6,0]);
    draw(street,35,true);
    expect(slots.getX(0)).toBe(0);
    expect(slots.getX(1)).toBe(0);
    street.dispose();
    expect(dispose).not.toHaveBeenCalled();
    district.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  }finally{
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('keeps the original room on SVG failure and releases pending work on scene exit',()=>{
  vi.useFakeTimers();
  const create=vi.fn(()=>'blob:local'),revoke=vi.fn();
  const image=new Image();
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create; static revokeObjectURL=revoke;});
  vi.stubGlobal('Image',class {constructor(){return image;}});
  try {
    for(const phase of ['deferred','decoding','failed']){
      const display=layer();
      draw(display);
      request.mock.calls.at(-1)![1]!(image);
      draw(display);
      if(phase!=='deferred')vi.runAllTimers();
      if(phase==='failed'){
        image.onerror!(new Event('error'));
        draw(display);draw(display);
        vi.runAllTimers();
        expect(display.mesh.visible).toBe(true);
        expect(display.mesh.geometry.getAttribute('windowDisplay').getX(0)).toBe(0);
      }
      display.dispose();
      vi.runAllTimers();
      expect(image.onload).toBeNull();
      expect(image.onerror).toBeNull();
    }
    expect(create).toHaveBeenCalledTimes(2);
    expect(revoke).toHaveBeenCalledTimes(2);
  }finally{
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it('isolates the two Career bookshop planes while reusing the other retail artwork byte for byte',()=>{
  const classic=[...shopDisplayParts(1)];
  const career=[...shopDisplayParts(1,true)];
  // The generator emits definitions, one rear/front pair per trade and a footer.
  const pair=1+(14-8);
  expect(career).toHaveLength(classic.length);
  for(const [index,entry] of classic.entries()){
    if(index!==pair)expect(career[index]).toBe(entry);
  }
  expect(classic[pair]).not.toContain('shelfWash');
  expect(career[pair]).toContain('shelfWash');
  expect(career[pair]).not.toMatch(/<text|<image|href=|NaN|undefined/);
  // Four flat 10px volumes below the raised jacket, two on the plinth.
  for(const [x,base] of [[30,206-4*10],[96,206],[160,206]])
    expect(career[pair]).toContain(`translate(${x} ${base})`);
  for(const page of [0,2,3] as const)expect([...shopDisplayParts(page,true)]).toEqual([...shopDisplayParts(page)]);
});

it.each([false,true])('shares the deferred retail page, keeps room fittings and leaves the door clear (Career %s)',career=>{

  vi.useFakeTimers();
  const create=vi.fn((_svg:Blob)=>'blob:stock-page'),revoke=vi.fn();
  const images=[new Image(),new Image()];
  let next=0;
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const layerA=new ShopWindowLayer(48,undefined,career),layerB=new ShopWindowLayer(48,undefined,career);
  layers.push(layerA,layerB);
  const phone=windowPlan({id:'m',buildingId:'100',kind:'mobile_phone',width:4})!;
  function drawPhone(street:ShopWindowLayer,flip:boolean) {
    street.begin();
    street.add({...phone,flip,palette:2,panes:[plan.panes[0],plan.panes[0],plan.panes[1]]},origin,3,false);
    street.end();
  }
  drawPhone(layerA,false);
  request.mock.calls[0][1]!(new Image());
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create; static revokeObjectURL=revoke;});
  vi.stubGlobal('Image',class {constructor(){return images[next++];}});
  try {
    drawPhone(layerA,false);drawPhone(layerB,true);
    vi.runAllTimers();
    const attrs=layerA.mesh.geometry.attributes;
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].size).toBe(new Blob([...shopDisplayParts(1,career)]).size);
    expect(attrs.room.getY(0)).toBe(2);
    expect(attrs.windowDisplay.getX(0)).toBe(0);
    images[0].onload!(new Event('load'));
    drawPhone(layerA,true);drawPhone(layerB,false);
    expect([0,1,2].map(i=>attrs.windowDisplay.getX(i))).toEqual([-43,43,0]);
    expect([0,1,2].map(i=>layerB.mesh.geometry.attributes.windowDisplay.getX(i))).toEqual([43,-43,0]);
    expect(attrs.room.getY(0)).toBe(3);
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    layerA.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    const retail=shader.uniforms.shopRetail.value as T.Texture;
    expect(retail.image).toBe(images[0]);
    expect(shader.uniforms.shopGoods.value).toBeNull();
    const dispose=vi.spyOn(retail,'dispose');
    draw(layerA);
    vi.runAllTimers();
    expect(create).toHaveBeenCalledTimes(2);
    images[1].onload!(new Event('load'));
    draw(layerA);
    expect(attrs.windowDisplay.getX(0)).toBe(1);
    expect(shader.uniforms.shopGoods.value.image).toBe(images[1]);
    expect(revoke).toHaveBeenCalledTimes(2);
    layerA.dispose();
    expect(dispose).not.toHaveBeenCalled();
    layerB.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  }finally{
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('yields between trade drawings on a slow frame and cancels the remaining atlas slices on exit',()=>{
  vi.useFakeTimers();
  let time=0;
  const now=vi.spyOn(performance,'now').mockImplementation(()=>time+=3);
  const create=vi.fn(()=>'blob:unexpected');
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create;});
  try {
    const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
    const display=layer();
    draw(display);
    request.mock.calls[0][1]!(new Image());
    draw(display);
    vi.advanceTimersToNextTimer();
    vi.advanceTimersToNextTimer();
    expect(create).not.toHaveBeenCalled();
    expect(display.mesh.visible).toBe(true);
    display.dispose();
    vi.runAllTimers();
    expect(create).not.toHaveBeenCalled();
  }finally{
    now.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('keeps chilled cases inside each scaled pane and clears their slot for the next door',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const storefront=layer(3);
  const fish=windowPlan({id:'fish',buildingId:'8',kind:'seafood',width:5.2})!;
  const scaled=new T.Matrix4().makeScale(5.2/4,1,1);
  storefront.add(fish,scaled,1,false);
  request.mock.calls[0][1]!(new Image());
  const {room,windowDisplay}=storefront.mesh.geometry.attributes;
  const drawCase=(p:typeof fish)=>{
    storefront.begin();
    storefront.add(p,scaled,1,false);
    storefront.end();
  };
  drawCase(fish);
  expect(room.getY(0)).toEqual(22+Number(fish.flip));
  expect(windowDisplay.getX(0)).toBe(0);
  expect(windowDisplay.getY(0)).toBeCloseTo(fish.panes[0].w*5.2/4);
  expect(windowDisplay.getZ(0)).toBeCloseTo(fish.panes[0].h);
  expect(room.getY(1)).toBe(Number(fish.flip));
  expect(windowDisplay.getY(1)).toBe(0);
  const clinic=windowPlan({id:'clinic',buildingId:'23',kind:'dentist',width:5.2})!;
  drawCase({...clinic,panes:[clinic.panes[0],clinic.panes[0],clinic.panes[1]]});
  expect([0,1,2].map(i=>room.getY(i))).toEqual([32,32,0].map(f=>f+Number(clinic.flip)));
  expect(windowDisplay.getY(0)).toBe(0);
  drawCase({...clinic,finish:undefined});
  expect(room.getY(0)).toBe(Number(clinic.flip));
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  storefront.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.uniforms.shopRetail.value).toBeNull();
  expect(shader.uniforms.shopGoods.value).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it('centres relief on one fixed bay, leaving the paired pane and the entrance clear',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const storefront=layer();
  const room=windowPlan({id:'lounge',buildingId:'10',kind:'furniture',width:5})!;
  storefront.add(room,origin,2,false);
  request.mock.calls[0][1]!(new Image());
  storefront.add({...room,panes:[room.panes[0],room.panes[0],room.panes[1]]},origin,2,false);
  const flags=storefront.mesh.geometry.attributes.room;
  expect([0,1,2].map(i=>flags.getY(i))).toEqual([12,0,0].map(f=>f+Number(room.flip)));
});

it('defers workshop stock until a nearby shop is visible, separates its page and clears it on slot reuse',()=>{
  vi.useFakeTimers();
  const create=vi.fn(()=>'blob:workshop'),revoke=vi.fn();
  const img=new Image(),request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const street=layer();
  const bike=windowPlan({id:'bike',buildingId:'1',kind:'bicycle',width:4})!;
  const show=(open:boolean,distance=3,travel=0)=>{
    street.begin();
    street.add({...bike,palette:3},origin,distance,true,open,travel);
    street.end();
  };
  show(true);
  request.mock.calls[0][1]!(new Image());
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
  vi.stubGlobal('Image',class {constructor(){return img;}});
  try{
    show(false);show(true,28);vi.runAllTimers();
    expect(create).not.toHaveBeenCalled();
    show(false,3,.5);vi.runAllTimers();
    expect(create).toHaveBeenCalledTimes(1);
    const attrs=street.mesh.geometry.attributes;
    expect(attrs.room.getY(0)).toBe(128+Number(bike.flip)+.125);
    expect(attrs.windowDisplay.getX(0)).toBe(0);
    img.onload!(new Event('load'));
    show(true);
    expect(attrs.windowDisplay.getX(0)).toBe(89);
    expect(attrs.windowDisplay.getX(1)).toBe(0);
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    street.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.uniforms.shopWorkshop.value.image).toBe(img);
    expect(shader.uniforms.shopGoods.value).toBeNull();
    expect(shader.uniforms.shopRetail.value).toBeNull();
    const dispose=vi.spyOn(shader.uniforms.shopWorkshop.value,'dispose');
    show(false);
    expect(attrs.windowDisplay.getX(0)).toBe(0);
    expect(attrs.room.getY(0)).toBe(128+Number(bike.flip));
    street.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledTimes(1);
  }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

it('shares the service page on approach and reserves only the fixed panes, even at the last slot',()=>{
  vi.useFakeTimers();
  const create=vi.fn(()=>'blob:service'),revoke=vi.fn();
  const img=new Image();
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const street=layer(),district=layer();
  const plan=windowPlan({id:'mapped',buildingId:'25',kind:'bureau_de_change',width:4})!;
  const show=(target:ShopWindowLayer,distance:number,open=true)=>{
    target.begin();
    target.add({...plan,palette:3},origin,distance,true,open);
    target.end();
    return target.mesh.geometry.attributes.windowDisplay;
  };
  show(street,5);
  request.mock.calls[0][1]!(new Image());
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
  vi.stubGlobal('Image',class {constructor(){return img;}});
  try{
    show(street,4,false);show(district,22);vi.runAllTimers();
    expect(create).not.toHaveBeenCalled();
    show(street,4);show(district,4);vi.runAllTimers();
    expect(create).toHaveBeenCalledTimes(1);
    img.onload!(new Event('load'));
    for(const target of [street,district]){
      const display=show(target,4);
      expect(display.getX(0)).toBe(128);
      expect(display.getX(1)).toBe(0);
      expect(show(target,22).getX(0)).toBe(0);
      expect(show(target,4,false).getX(0)).toBe(0);
    }
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    street.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.uniforms.shopService.value.image).toBe(img);
    expect(shader.uniforms.shopWorkshop.value).toBeNull();
    const free=vi.spyOn(shader.uniforms.shopService.value,'dispose');
    street.dispose();expect(free).not.toHaveBeenCalled();
    district.dispose();expect(free).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledTimes(1);
  }finally{vi.useRealTimers();vi.unstubAllGlobals();}
});

it('borrows the Career horizon after late sky linking and leaves shared rooms untouched',()=>{
  const weather={value:new T.Vector2(.4,0)};
  const display=new ShopWindowLayer(48,weather);
  layers.push(display);
  function compile(view:ShopWindowLayer) {
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    view.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    return shader;
  }
  const ordinary=layer();
  const ordinaryShader=compile(ordinary);
  const beforeSky=display.mesh.material.customProgramCacheKey();
  expect(beforeSky).not.toBe(ordinary.mesh.material.customProgramCacheKey());
  expect(ordinaryShader.fragmentShader).not.toContain('shopWeather');
  expect(ordinaryShader.vertexShader).not.toContain('vStoreSpan');
  const fallback=compile(display);
  expect(fallback.uniforms.shopWeather).toBe(weather);
  expect(fallback.fragmentShader).not.toContain('#define TIRANA_REFLECT_SKY');
  const sky={top:{value:new T.Color()},horizon:{value:new T.Color()},economy:{value:false}};
  linkStreetSky(weather,sky);
  const shader=compile(display);
  expect(display.mesh.material.customProgramCacheKey()).not.toBe(beforeSky);
  expect(shader.fragmentShader).toContain('#define TIRANA_REFLECT_SKY');
  expect(shader.uniforms.paneTop).toBe(sky.top);
  expect(shader.uniforms.paneHorizon).toBe(sky.horizon);
  expect(shader.uniforms.paneEconomy).toBe(sky.economy);
  weather.value.set(.8,1);
  expect(shader.uniforms.shopWeather.value.toArray()).toEqual([.8,1]);
  expect(shader.fragmentShader.match(/sampler2D/g)).toEqual(ordinaryShader.fragmentShader.match(/sampler2D/g));
  expect(shader.fragmentShader.match(/texture2D\(/g)).toEqual(ordinaryShader.fragmentShader.match(/texture2D\(/g));
});

it('animates nearby retail glass from the Career sky without another program per shower or texture read',()=>{
  const weather={value:new T.Vector2(.8,0)};
  const display=new ShopWindowLayer(48,weather,true);
  layers.push(display);
  function compile() {
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    display.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    return shader;
  }
  const sky={top:{value:new T.Color()},horizon:{value:new T.Color()},economy:{value:false},time:{value:1}};
  linkStreetSky(weather,sky);
  const dry=compile();
  const fallback=display.mesh.material.customProgramCacheKey();
  expect(dry.fragmentShader).not.toContain('#define TIRANA_PANE_RAIN');
  const paneRain={value:0};
  linkStreetSky(weather,{...sky,paneRain});
  const capable=display.mesh.material.customProgramCacheKey();
  expect(capable).not.toBe(fallback);
  const shader=compile();
  expect(shader.fragmentShader).toContain('#define TIRANA_PANE_RAIN');
  expect(shader.fragmentShader).toContain('!paneEconomy && paneRain>');
  expect(shader.fragmentShader.match(/texture\w*\(/g)).toEqual(dry.fragmentShader.match(/texture\w*\(/g));
  paneRain.value=.97;
  sky.time.value+=3;
  sky.economy.value=true;
  expect(shader.uniforms.paneRain.value).toBe(.97);
  expect(shader.uniforms.paneTime.value).toBe(4);
  expect(shader.uniforms.paneEconomy.value).toBe(true);
  expect(display.mesh.material.customProgramCacheKey()).toBe(capable);
});

it('keeps both group heads and both cup rims aligned with the source café artwork',()=>{
  for(const kind of ['cafe','coffee','restaurant','bar','bakery']){
    const kit=windowPlan({id:'display',buildingId:'42',width:4,kind})!;
    expect(kit.showcase===0).toBe(kind==='cafe'||kind==='coffee');
  }
  const source=shopDisplayParts(0);
  source.next(); // atlas definitions
  const coffee=source.next().value as string;
  for(const x of [45,107]) expect(coffee).toContain(`translate(${x} 109)`);
  for(const [x,scale] of [[51,1],[105,.87]])
    expect(coffee).toContain(`translate(${x} 199) rotate(0) scale(${scale})`);
});

it('anchors the Career table finish to the dining atlas cell and both place settings',()=>{
  for(const kind of ['restaurant','food_court','fast_food','bakery','cafe','bar','pharmacy']) {
    const kit=windowPlan({id:'window',buildingId:'42',width:4,kind})!;
    expect(kit.showcase===1).toBe(['restaurant','food_court','fast_food'].includes(kind));
  }
  const cells=shopDisplayParts(0);
  cells.next(); // definitions
  cells.next(); // coffee
  const dining=cells.next().value as string;
  for(const x of [58,182]) expect(dining).toContain(`translate(${x} 170)`);
  expect(dining).toContain('translate(-22 -4) rotate(0) scale(0.82)');
  expect(dining).toContain('translate(120 150)');
  expect(dining).toContain('translate(96 165)');
});

it('keeps dining and café details on their own planes inside the Career blind with no extra samplers',()=>{
  const weather={value:new T.Vector2()};
  const time={value:12};
  linkStreetSky(weather,{time,paneRain:{value:0},economy:{value:false}});
  const compile=(career:boolean)=>{
    const view=new ShopWindowLayer(48,weather,career);
    layers.push(view);
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    view.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    return shader;
  };
  const shared=compile(false).fragmentShader;
  expect(shared).not.toContain('espressoMachine');
  expect(shared).not.toContain('diningTable');
  const shader=compile(true);
  expect(shader.uniforms.paneTime).toBe(time);
  const src=shader.fragmentShader;
  expect(src).toContain('#define TIRANA_ROOM_DEPTH');
  expect(src).toContain('!paneEconomy && slot==0.');
  expect(src).toContain('espressoMachine(interior,shelfUV');
  expect(src).toContain('coffeeSteam(interior,frontUV');
  expect(src).toContain('slot==1. && !paneEconomy');
  const table=src.indexOf('diningTable(interior,frontUV');
  expect(table).toBeGreaterThan(src.indexOf('if(vDisplay.x>0.)'));
  expect(table).toBeLessThan(src.indexOf('vec2 shutter='));
  expect(src.indexOf('coffeeSteam(interior,frontUV')).toBeLessThan(src.indexOf('vec2 shutter='));
  expect(src.match(/uniform sampler2D/g)).toHaveLength((shared.match(/uniform sampler2D/g)?.length??0)+1); // existing shutter leaf
});

it('uses physical pane dimensions for the gasket without moving the door or shutter',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const career=new ShopWindowLayer(48,{value:new T.Vector2()});
  layers.push(career);
  const shared=layer();
  draw(career);
  request.mock.calls[0][1]!(new Image());
  const matrix=new T.Matrix4();
  for(const width of [3.2,5.4]){
    const kit=windowPlan({id:'cafe',buildingId:'42',width,kind:'cafe'})!;
    const parent=origin.clone().multiply(new T.Matrix4().makeScale(width/4,1,1));
    for(const view of [career,shared]){
      view.begin();view.add(kit,parent,4,false,false,.42);view.end();
    }
    expect(career.mesh.count).toBe(shared.mesh.count);
    expect(career.mesh.instanceMatrix.array).toEqual(shared.mesh.instanceMatrix.array);
    for(const k of ['room','opening','windowDisplay']){
      expect(career.mesh.geometry.getAttribute(k).array).toEqual(shared.mesh.geometry.getAttribute(k).array);
    }
    const opening=career.mesh.geometry.getAttribute('opening'),room=career.mesh.geometry.getAttribute('room');
    for(let i=0;i<kit.panes.length;i++){
      career.mesh.getMatrixAt(i,matrix);
      expect(opening.getZ(i)*room.getZ(i)).toBeCloseTo(matrix.elements[0],5);
      expect(opening.getW(i)*room.getW(i)).toBeCloseTo(matrix.elements[5],5);
    }
  }
  expect(request).toHaveBeenCalledTimes(1);
});

it('adds one shared physical leaf atlas only to closed, nearby Career shops and keeps the underlying room usable',()=>{
  const requests=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const weather={value:new T.Vector2(.5,0)};
  const career=new ShopWindowLayer(48,weather,true);
  layers.push(career);
  const drawShutter=(closed:boolean,eco=false)=>{
    career.begin();
    career.add(plan,origin,4,eco,!closed,0);
    career.end();
  };
  drawShutter(false);
  requests.mock.calls[0][1]!(new Image());
  drawShutter(true,true);
  expect(requests).toHaveBeenCalledTimes(1);
  drawShutter(true);
  expect(requests).toHaveBeenCalledTimes(2);
  expect(requests.mock.calls[1][0]).toContain('leaves.webp');
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  career.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.fragmentShader.match(/sampler2D fittingMap/g)).toHaveLength(1);
  expect(shader.uniforms.fittingStrength.value).toBe(0);
  requests.mock.calls[1][1]!(new Image());
  drawShutter(true);
  expect(shader.uniforms.fittingStrength.value).toBe(1);
  const count=career.mesh.count;
  drawShutter(false);
  expect(shader.uniforms.fittingStrength.value).toBe(0);
  expect(career.mesh.count).toBe(count);
  expect(requests).toHaveBeenCalledTimes(2);
});

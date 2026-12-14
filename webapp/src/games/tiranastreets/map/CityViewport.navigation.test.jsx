import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {CityMap as Original} from './CityMapCore';
import {CityMap as Career} from '../../tiranastreets-november/map/CityMapCore';
import {buildMapGraph,findMapRoute} from './mapCore.mjs';

// Keep the actual map components, routing, street picking and SVG controls.
// A small connected street fixture avoids rebuilding the 3D city on every test.
const city=vi.hoisted(()=>({
  bounds:[-5000,-3500,3600,3100],origin:[41.3275,19.8188],
  buildings:[],landmarks:[],parks:[],areas:[],water:[],
  roads:[
    {a:[-1000,-300],b:[-1000,1100],w:8},
    {a:[-1000,1100],b:[400,1100],w:8,name:'Rruga e Tregut'},
    {a:[400,1100],b:[400,-240],w:8},
  ]
}));
vi.mock('../shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tiranastreets-november/shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tirana-neighbourhood/data.mjs',()=>({NEIGHBOURHOOD:{water:[],places:[],districts:[]}}));
vi.mock('../../tirana-east/data.mjs',()=>({EAST:{places:[],districts:[]}}));
vi.mock('../../tirana-city-source/bankServiceData.mjs',()=>({BANK_SERVICES:[]}));
vi.mock('../../tiranastreets-november/soloCivilianLandmarks.mjs',()=>({balletSchoolMapPlace:()=>null}));
vi.mock('../../tirana-east/TerrainMap',()=>({TerrainReading:()=>null,TerrainMap:()=>null,TerrainCredit:()=>null,TerrainKey:()=>null}));
vi.mock('../street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
vi.mock('../../tiranastreets-november/street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
// Load the same published stop rows without the unrelated tree registry.
vi.mock('../../tirana-street-life/registry.mjs',()=>import('../../tirana-street-life/streetLifeData.mjs'));
vi.mock('../../tirana-city-source/ShopAtlas',()=>({
  ShopFilters:()=>null,ShopDetails:()=>null,
  useShopAtlas:()=>({pins:[],byId:new Map(),search:[]})
}));

const player={x:-1020,z:-300,heading:0};
const destination={id:'shop',name:'Saved café',x:422,z:-240};
const route=findMapRoute(buildMapGraph(city),player,destination).points;
let rect,node,root,resize,held;
const svg=()=>node.querySelector('svg[role="application"]');
const button=label=>node.querySelector('button[aria-label="'+label+'"]');
const frame=()=>svg().getAttribute('viewBox').split(' ').map(Number);
const press=label=>act(()=>button(label).click());
const clickText=text=>act(()=>[...node.querySelectorAll('button')].find(b=>b.textContent===text).click());
const selected=()=>node.querySelector('input[aria-label="Place name"]');
const touch=(type,id,x,y,button=0)=>act(()=>{
  const event=new MouseEvent('pointer'+type,{clientX:x,clientY:y,bubbles:true,cancelable:true,button});
  Object.defineProperty(event,'pointerId',{value:id});
  svg().dispatchEvent(event);
});

beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  rect={width:320,height:365,left:20,top:110};
  held=new Set();
  vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockImplementation(()=>rect);
  vi.stubGlobal('ResizeObserver',class{
    constructor(callback){resize=callback;}
    observe(){} disconnect(){}
  });
  node=document.body.appendChild(document.createElement('div'));
  root=createRoot(node);
});
afterEach(()=>{
  act(()=>root.unmount());
  node.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe.each([['original',Original],['Career',Career]])('%s map',(_,MapComponent)=>{
  function mount(props={}){
    act(()=>root.render(<MapComponent large player={player} state={null} route={[]} {...props}/>));
    svg().setPointerCapture=id=>held.add(id);
    svg().releasePointerCapture=id=>held.delete(id);
    svg().hasPointerCapture=id=>held.has(id);
  }
  it('frames every mapped bend, the pin and the player through rotation, preserving local zoom',()=>{
    const onDestination=vi.fn();
    mount({destination,route,onDestination});
    expect(route.length).toBe(4);
    press('Zoom in');
    const local=frame()[2];
    press('Show full route');
    for(const [width,height] of [[320,365],[350,390],[390,428],[620,250]]){
      rect={...rect,width,height};
      act(()=>resize());
      const [x,z,w,h]=frame();
      expect(w/h).toBeCloseTo(width/height);
      for(const p of [player,...route,destination]){
        const xPx=(p.x-x)*width/w,yPx=(p.z-z)*height/h;
        expect(xPx).toBeGreaterThanOrEqual(19.99);
        expect(xPx).toBeLessThanOrEqual(width-69.99);
        expect(yPx).toBeGreaterThanOrEqual(49.99);
        expect(yPx).toBeLessThanOrEqual(height-63.99);
      }
    }
    press('Return to player');
    const [x,z,w,h]=frame();
    expect(w).toBeCloseTo(local);
    expect(x+w/2).toBeCloseTo(player.x);
    expect(z+h/2).toBeCloseTo(player.z);
    press('Show whole city');
    expect(frame()[2]).toBeGreaterThan(8000);
    press('Centre on player');
    expect(frame()[2]).toBeCloseTo(local);
    expect(onDestination).not.toHaveBeenCalled();
  });
  it('reframes a replacement route, hides a missing route and respects a read-only destination',()=>{
    mount({destination,route});
    expect(button('Clear destination')).toBeNull();
    expect(node.textContent).not.toContain('Clear route');
    press('Show full route');
    const originalWidth=frame()[2];
    mount({route:[route[0]],destination:{...destination,x:-1010,z:-278}});
    expect(frame()[2]).toBeLessThan(originalWidth);
    mount();
    expect(button('Show full route')).toBeNull();
    expect(frame()[2]).toBe(900);
  });
  it('marks the street endpoint separately when zoomed in without inventing a connector to the shop',()=>{
    mount({route,destination});
    const endpoint=()=>svg().querySelector('[aria-label="End of mapped route"]');
    for(let i=0;i<3;i++)press('Zoom in');
    expect(endpoint().getAttribute('cx')).toBe(String(route.at(-1).x));
    expect(endpoint().getAttribute('cy')).toBe(String(route.at(-1).z));
    const lines=[...svg().querySelectorAll('polyline')];
    expect(lines.length).toBe(2);
    expect(lines.every(l=>l.getAttribute('points')===route.map(p=>p.x+','+p.z).join(' '))).toBe(true);
    press('Show full route');
    expect(endpoint()).toBeNull();
  });
  it('inspects each mapped turn and final walk without changing the destination, active task or local zoom',()=>{
    const onDestination=vi.fn();
    const task={name:'Delivery',point:destination,followStopId:destination.id};
    const driver={...route[0],heading:0,carId:'kart'};
    mount({route,destination,player:driver,task,onDestination});
    clickText('Tasks');clickText('Show task');
    press('Zoom in');
    const browsing=frame();
    const preview=()=>node.querySelector('[aria-label="Route preview"]');
    const marker=()=>svg().querySelector('[aria-label="Previewed step"]');
    function checkStep(p,instruction,text){
      const [x,z,w,h]=frame();
      expect(x+w/2).toBeCloseTo(p.x);
      expect(z+h/2).toBeCloseTo(p.z);
      expect(marker().getAttribute('transform')).toContain('translate('+p.x+' '+p.z+')');
      expect(preview().querySelector('strong').textContent).toBe(instruction);
      expect(preview().textContent).toContain(text);
    }
    press('Preview route steps');
    expect(button('Previous route step').disabled).toBe(true);
    checkStep(route[1],'Turn left','Rruga e Tregut');
    expect(preview().textContent).toContain('Step 1 of 4 · 1.4 km');
    expect(marker().getAttribute('transform')).toContain('rotate(90)');
    press('Next route step');
    checkStep(route[2],'Turn left','Head north');
    expect(marker().getAttribute('transform')).toContain('rotate(0)');
    press('Next route step');
    checkStep(route[3],'Park, then walk','Saved café');
    press('Next route step');
    checkStep(destination,'Destination','Saved café');
    expect(button('Next route step').disabled).toBe(true);
    press('Previous route step');
    checkStep(route[3],'Park, then walk','Saved café');
    press('Exit route preview');
    expect(preview()).toBeNull();
    expect(marker()).toBeNull();
    expect(frame()).toEqual(browsing);
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Set destination');
    const [pin,owner]=onDestination.mock.calls[0];
    expect(pin.name).toBe('Delivery');
    expect(owner).toBe(MapComponent===Career?destination.id:undefined);
  });
  it('keeps a preview through resize and equivalent routes, resets stale turns and lets a manual drag take over',()=>{
    const walker={...route[0],heading:0};
    const trip={route,destination,player:walker};
    mount(trip);
    press('Show full route');press('Preview route steps');press('Next route step');
    rect={...rect,width:520,height:230};act(()=>resize());
    mount({...trip,route:route.map(p=>({...p}))});
    expect(node.textContent).toContain('Step 2 of 4');
    const [x,z,w,h]=frame();
    expect(w/h).toBeCloseTo(520/230);
    expect(x+w/2).toBeCloseTo(route[2].x);
    expect(z+h/2).toBeCloseTo(route[2].z);
    press('Exit route preview');
    expect(button('Return to player')).toBeTruthy();
    press('Preview route steps');
    mount({...trip,route:route.slice(2)});
    expect(button('Exit route preview')).toBeNull();
    expect(frame()[2]).toBe(900);
    press('Preview route steps');
    touch('down',1,130,225);touch('up',1,210,225);
    expect(button('Exit route preview')).toBeNull();
    const manual=frame();
    mount({...trip,route:[...trip.route]});
    expect(frame()).toEqual(manual);
    press('Preview route steps');
    mount({...trip,route:[],destination:null});
    expect(button('Exit route preview')).toBeNull();
    expect(button('Preview route steps')).toBeNull();
    expect(svg().querySelector('[aria-label="Previewed step"]')).toBeNull();
  });
  it('previews the rejoin point, skips completed turns and never offers steps for unavailable routes or arrival',()=>{
    const walker={x:-980,z:200,heading:0};
    mount({route,destination,player:walker});
    press('Preview route steps');
    expect(node.textContent).toContain('Rejoin route');
    expect(node.textContent).toContain('Step 1 of 5 · 20 m');
    const [x,z,w,h]=frame();
    expect(x+w/2).toBeCloseTo(-1000);
    expect(z+h/2).toBeCloseTo(200);
    mount({route,destination,player:{x:100,z:1100,heading:0}});
    expect(button('Exit route preview')).toBeNull();
    press('Preview route steps');
    expect(node.textContent).toContain('Step 1 of 3 · 300 m');
    mount({route,destination,player:{...destination,heading:0}});
    expect(button('Preview route steps')).toBeNull();
    expect(node.textContent).toContain('You have arrived');
    mount({route:[],destination});
    expect(button('Preview route steps')).toBeNull();
    mount({route,destination,player:{...walker,aircraftId:'aircraft'}});
    expect(button('Preview route steps')).toBeNull();
  });
  it('finds the forward platform to the selected pin, including from a task, and only reroutes on demand',()=>{
    const onDestination=vi.fn();
    const pin={id:'bus:5295459711',name:'9 Katëshet',x:226.51,z:-214.458};
    const from={x:55,z:520,heading:0};
    const task={name:'Delivery',point:pin,followStopId:'market-task'};
    const trip={player:from,destination:pin,task,onDestination};
    mount(trip);
    clickText('Tasks');clickText('Show task');
    const before=frame();
    expect(button('Bus options').getAttribute('aria-expanded')).toBe('false');
    press('Bus options');
    expect(frame()).toEqual(before);
    const panel=node.querySelector('section[aria-label="Bus connections"]');
    expect(panel.textContent).toContain('Direct lines to Delivery');
    expect(panel.textContent).toContain('Board at Piramida · 54 m from you');
    expect(panel.textContent).toContain('Get off at 9 Katëshet');
    expect(panel.textContent).not.toContain('TEG');
    expect(onDestination).not.toHaveBeenCalled();
    press('Route to Piramida on L2 toward Barrikadat');
    expect(onDestination.mock.calls).toHaveLength(1);
    expect(onDestination.mock.calls[0]).toEqual([
      expect.objectContaining({id:'bus:3983790103',name:'Piramida',x:108.515,z:519.308})
    ]);
    expect(selected().value).toBe('Delivery');
    press('Show Piramida on L2 toward Barrikadat');
    expect(selected().value).toBe('Piramida');
    const [x,z,w,h]=frame();
    expect(x+w/2).toBeCloseTo(108.515);
    expect(z+h/2).toBeCloseTo(519.308);
    expect(onDestination.mock.calls).toHaveLength(1);
    clickText('Set destination');
    expect(onDestination.mock.calls[1][0].id).toBe('bus:3983790103');
    expect(onDestination.mock.calls[1][1]).toBeUndefined();
  });
  it('supports read-only stop browsing and explicitly separates nearby alternatives from a direct line',()=>{
    const pin={id:'bus:5295459711',name:'9 Katëshet',x:226.51,z:-214.458};
    mount({player:{x:55,z:520,heading:0},destination:pin});
    press('Bus options');
    expect(button('Route to Piramida on L2 toward Barrikadat')).toBeNull();
    expect(button('Show Piramida on L2 toward Barrikadat')).toBeTruthy();
    mount({player:{...pin,heading:0},destination:pin});
    const panel=node.querySelector('section[aria-label="Bus connections"]');
    expect(panel.textContent).toContain('No direct connection found');
    const nearby=panel.querySelector('.ts-stop-near-pin');
    expect(nearby.textContent).toContain('from pin');
    act(()=>nearby.click());
    expect(selected().value).not.toBe(pin.name);
    expect(node.querySelector('section[aria-label="Bus connections"]')).toBeNull();
    mount({destination:pin,player:undefined});
    expect(button('Bus options')).toBeNull();
  });
  it('consumes a fast swipe on release without placing a pin and still supports tap-to-route',()=>{
    const onDestination=vi.fn();
    mount({onDestination});
    const [x,z,w]=frame();
    touch('down',1,100,210);
    touch('up',1,180,250);
    expect(frame()[0]).toBeCloseTo(x-80*w/rect.width);
    expect(frame()[1]).toBeCloseTo(z-40*w/rect.width);
    expect(selected()).toBeNull();
    touch('down',2,180,250);touch('up',2,180,250);
    expect(selected().value).toBe('Dropped pin');
    clickText('Set destination');
    expect(onDestination.mock.calls[0][0].x).toBeCloseTo(x+80*w/rect.width);
  });
  it('keeps an active task selected across route overview and assigns a manually dropped pin independently',()=>{
    const onDestination=vi.fn();
    const task={name:'Delivery',point:destination,followStopId:destination.id};
    mount({task,route,onDestination});
    clickText('Tasks');clickText('Show task');
    expect(frame()[2]).toBe(360);
    press('Show full route');press('Centre on player');
    expect(frame()[2]).toBe(360);
    clickText('Set destination');
    const [selectedPoint,owner]=onDestination.mock.calls[0];
    expect(selectedPoint).toMatchObject({name:task.name,id:destination.id});
    expect(owner).toBe(MapComponent===Career?destination.id:undefined);
    touch('down',2,120,260);touch('up',2,120,260);
    clickText('Set destination');
    expect(onDestination.mock.calls[1][0].name).toBe('Dropped pin');
    expect(onDestination.mock.calls[1][1]).toBeUndefined();
  });
  it('interrupts an old drag on route fit and ignores an out-of-viewport release',()=>{
    mount({route});
    touch('down',1,100,210);
    press('Show full route');
    const overview=frame();
    expect(held.has(1)).toBe(false);
    touch('up',1,280,300);
    expect(frame()).toEqual(overview);
    touch('down',2,21,210);touch('up',2,18,210);
    expect(selected()).toBeNull();
  });
  it('retains a new map position after a user drag even if the same route is republished',()=>{
    mount({route});
    press('Show full route');
    expect(button('Return to player')).toBeTruthy();
    touch('down',1,165,270);
    touch('up',1,200,280);
    const manual=frame();
    expect(button('Show full route')).toBeTruthy();
    mount({route:[...route]});
    expect(frame()).toEqual(manual);
  });
  it('pinches around the moving midpoint, then pans with the remaining finger without a phantom tap',()=>{
    mount();
    const [x,z,w]=frame();
    touch('down',1,80,290);touch('down',2,180,290);
    touch('move',2,280,290);
    const [nx,nz,nw]=frame();
    expect(nw).toBeCloseTo(w/2);
    expect(nx+160*nw/rect.width).toBeCloseTo(x+110*w/rect.width);
    expect(nz+180*nw/rect.width).toBeCloseTo(z+180*w/rect.width);
    touch('up',1,80,290);
    touch('up',2,235,290);
    expect(frame()[0]).toBeCloseTo(nx+45*nw/rect.width);
    expect(selected()).toBeNull();
  });
  it('drops stale captures on cancellation, lost focus and viewport resize',()=>{
    mount();
    const baseline=frame();
    touch('down',1,110,210,2);touch('up',1,110,210,2);
    svg().setPointerCapture=vi.fn().mockImplementationOnce(()=>{throw new Error('inactive');}).mockImplementation(id=>held.add(id));
    touch('down',2,110,210);touch('up',2,110,210);
    touch('down',3,110,210);touch('cancel',3,0,0);touch('up',3,170,280);
    touch('down',4,110,210);
    act(()=>window.dispatchEvent(new Event('pagehide')));
    expect(held.has(4)).toBe(false);
    touch('up',4,200,230);
    expect(frame()).toEqual(baseline);
    touch('down',5,110,210);
    rect={...rect,width:430,height:280};act(()=>resize());
    expect(held.has(5)).toBe(false);
    const rotated=frame();
    touch('up',5,130,280);
    expect(frame()).toEqual(rotated);
    expect(selected()).toBeNull();
  });
});

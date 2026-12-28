import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {CityMap as Original} from './CityMapCore';
import {CityMap as Career} from '../../tiranastreets-november/map/CityMapCore';
import {buildMapGraph,findMapRoute} from './mapCore.mjs';
import {platformDirectory} from '../../tirana-street-life/platformDirectory';
import {ACCESSIBLE_PLATFORMS} from '../../tirana-street-life/transitBoards.mjs';

// Keep the actual map components, routing, street picking and SVG controls.
// A small connected street fixture avoids rebuilding the 3D city on every test.
const city=vi.hoisted(()=>({
  bounds:[-5000,-3500,3600,3100],origin:[41.3275,19.8188],
  buildings:[],landmarks:[],parks:[],areas:[],water:[],
  roads:[
    {a:[-1000,-300],b:[-1000,1100],w:8,name:'Rruga e Lartë'},
    {a:[-1000,1100],b:[400,1100],w:8,name:'Rruga e Tregut'},
    {a:[400,1100],b:[400,-240],w:8},
    // These share a name with a public road but are ineligible in the atlas.
    {a:[-1020,-300],b:[-1020,0],w:4,name:'Rruga e Tregut',access:'private'},
    {a:[400,-60],b:[400,80],w:4,name:'Rruga e Tregut',tunnel:true},
  ]
}));
vi.mock('../shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tiranastreets-november/shared/world.mjs',()=>({WORLD:city}));
vi.mock('../../tirana-neighbourhood/data.mjs',()=>({NEIGHBOURHOOD:{water:[],places:[],districts:[]}}));
vi.mock('../../tirana-east/data.mjs',()=>({EAST:{places:[],districts:[]}}));
// Keep the unmarked swipe area on the west test road clear. Use the real
// bank directory within 400 m of the two service search centres.
vi.mock('../../tirana-city-source/bankServiceData.mjs',async importOriginal=>{
  const {BANK_SERVICES}=await importOriginal();
  return {BANK_SERVICES:BANK_SERVICES.filter(p=>Math.hypot(p.x-55,p.z-520)<400||
    Math.hypot(p.x-226.51,p.z+214.458)<400)};
});
vi.mock('../../tiranastreets-november/soloCivilianLandmarks.mjs',()=>({balletSchoolMapPlace:()=>null}));
vi.mock('../../tirana-east/TerrainMap',()=>({TerrainReading:()=>null,TerrainMap:()=>null,TerrainCredit:()=>null,TerrainKey:()=>null}));
vi.mock('../street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
vi.mock('../../tiranastreets-november/street-career/cityEconomyCatalog.mjs',()=>({cityEconomySites:()=>[]}));
// Load the same published stop rows without the unrelated tree registry.
vi.mock('../../tirana-street-life/registry.mjs',()=>import('../../tirana-street-life/streetLifeData.mjs'));
vi.mock('../../tirana-city-source/ShopAtlas',async()=>{
  // Isolate the map from shop rendering while retaining real café coordinates.
  const {STREET_LIFE}=await import('../../tirana-street-life/streetLifeData.mjs');
  const byId=new Map(STREET_LIFE.storefronts.filter(s=>s.kind==='cafe'&&s.name).map(s=>[
    'retail:'+s.id,{id:'retail:'+s.id,retail:s.id,name:s.name,street:s.street,x:s.x,z:s.z,group:'Cafés'}
  ]));
  return {ShopFilters:()=>null,ShopDetails:()=>null,
    useShopAtlas:()=>({pins:[],byId,search:[]})};
});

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

it('opens a garage preview on the circuit and keeps manual zoom after the initial fit',()=>{
 const loop=[...route,route[0]];
 const render=()=>act(()=>root.render(<Original large fitRouteOnOpen state={null} route={loop}/>));
 render();
 expect(button('Return to player')).toBeNull();
 const initial=frame();
 press('Show full route');
 expect(frame()).toEqual(initial);
 press('Zoom in');
 const zoom=frame()[2];
 expect(zoom).toBeLessThan(initial[2]);
 render();
 expect(frame()[2]).toBeCloseTo(zoom);
});

describe.each([['original',Original],['Career',Career]])('%s map',(_,MapComponent)=>{
  function mount(props={}){
    act(()=>root.render(<MapComponent large player={player} state={null} route={[]} {...props}/>));
    svg().setPointerCapture=id=>held.add(id);
    svg().releasePointerCapture=id=>held.delete(id);
    svg().hasPointerCapture=id=>held.has(id);
  }
  function search(label,text,submit=false){
    const field=node.querySelector('input[aria-label="'+label+'"]');
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,text);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    });
    if(submit)act(()=>field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
  }
  it('offers a second street in search and routes only after confirming the exact shared endpoint',()=>{
    const onDestination=vi.fn();
    mount({player:{...player,x:80,z:900},destination,route,onDestination});
    const start=frame();
    search('Search Tirana places','rr e tregut');
    press('Add a cross street');
    const input=node.querySelector('[aria-label="Search Tirana places"]');
    expect(input.value).toBe('Rruga e Tregut & ');
    expect(document.activeElement).toBe(input);
    expect(node.querySelector('[aria-label="Search results"]').textContent).toContain('from you');
    expect(frame()).toEqual(start);
    search('Search Tirana places','rr e tregut & no such road',true);
    expect(node.textContent).toContain('No mapped junction');
    expect(frame()).toEqual(start);
    expect(selected().value).toBe(destination.name);
    search('Search Tirana places','rr e tregut & rr e larte',true);
    expect(input.value).toBe('');
    expect(selected().value).toBe('Rruga e Tregut × Rruga e Lartë');
    expect(svg().querySelector('[aria-label="Selected cross street"]')).toBeTruthy();
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Route');
    expect(onDestination.mock.calls[0][0]).toMatchObject({x:-1000,z:1100,id:'street:rruga e tregut@-1000.0,1100.0'});
  });
  it('uses a read-only map centre for junction suggestions and accepts the reverse direction',()=>{
    mount({player:undefined});
    search('Search Tirana places','e larte × e tregut');
    const results=node.querySelector('[aria-label="Search results"]');
    expect(results.textContent).toContain('from map centre');
    act(()=>results.querySelector('button').click());
    expect(selected().value).toBe('Rruga e Lartë × Rruga e Tregut');
    expect([...node.querySelectorAll('button')].some(b=>b.textContent==='Route')).toBe(false);
  });
  it('filters cross streets with local abbreviations and chooses an exact junction before routing',()=>{
    const onDestination=vi.fn();
    mount({player:{...player,x:80,z:900},destination,route,onDestination});
    search('Search Tirana places','rr e tregut',true);
    const start=frame();
    press('Choose a cross street');
    search('Filter cross streets','no such road');
    expect(node.textContent).toContain('No matching cross streets.');
    expect(frame()).toEqual(start);
    search('Filter cross streets','rr e larte',true);
    expect(selected().value).toBe('Rruga e Tregut × Rruga e Lartë');
    expect(button('Choose a cross street').getAttribute('aria-expanded')).toBe('false');
    expect(svg().querySelector('[aria-label="Selected cross street"]').getAttribute('d')).toBe('M-1000,-300L-1000,1100');
    const [x,z,w,h]=frame();
    expect([x+w/2,z+h/2]).toEqual([-1000,1100]);
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Route');
    expect(onDestination.mock.calls[0][0]).toMatchObject({x:-1000,z:1100,id:'street:rruga e tregut@-1000.0,1100.0'});
    expect(onDestination.mock.calls[0][1]).toBeUndefined();
  });
  it('supports read-only cross-street picks and clears the highlight on a new street',()=>{
    mount({player:{...player,x:80,z:900}});
    search('Search Tirana places','rr e tregut',true);
    press('Choose a cross street');
    act(()=>node.querySelector('[aria-label="Cross street results"] button').click());
    expect(svg().querySelector('[aria-label="Selected cross street"]')).toBeTruthy();
    expect([...node.querySelectorAll('button')].some(b=>b.textContent==='Route')).toBe(false);
    search('Search Tirana places','rr e larte',true);
    expect(selected().value).toBe('Rruga e Lartë');
    expect(svg().querySelector('[aria-label="Selected cross street"]')).toBeNull();
  });
  const tracked=()=>button('Follow me')?.getAttribute('aria-pressed')==='true';
  const location=()=>node.querySelector('[aria-label="Your location"]');
  function expectCentre(p){
    const [x,z,w,h]=frame();
    expect(x+w/2).toBeCloseTo(p.x);
    expect(z+h/2).toBeCloseTo(p.z);
  }
  it('tracks a moving player at the chosen zoom, including through rotation, while leaving the destination alone',()=>{
    const onDestination=vi.fn();
    const trip={destination,route,onDestination};
    mount(trip);
    expect(tracked()).toBe(false);
    expect(location().textContent).toContain('Rruga e Lartë');
    expect(location().textContent).toContain('20 m · Facing N');
    const start=frame();
    const driver={x:-980,z:380,heading:-Math.PI/2,carId:'kart'};
    mount({...trip,player:driver});
    expect(frame()).toEqual(start);
    expect(location().textContent).toContain('Facing E');
    press('Follow me');press('Zoom in');
    expect(frame()[2]).toBeCloseTo(240);
    expectCentre(driver);
    const moved={...driver,x:0,z:1094,heading:Math.PI/2};
    mount({...trip,player:moved});
    expectCentre(moved);
    expect(tracked()).toBe(true);
    expect(svg().querySelector('[aria-label="Following player"]').getAttribute('transform')).toContain('translate(0 1094)');
    expect(location().textContent).toContain('Rruga e Tregut');
    expect(location().textContent).toContain('6 m · Facing W');
    rect={...rect,width:620,height:250};act(()=>resize());
    expect(frame()[2]).toBeCloseTo(240);
    expectCentre(moved);
    press('Zoom out');press('Centre on player');
    expect(tracked()).toBe(true);
    expectCentre(moved);
    press('Follow me');
    expect(tracked()).toBe(false);
    mount({...trip,player:driver});
    expectCentre(moved);
    expect(selected().value).toBe(destination.name);
    expect(onDestination).not.toHaveBeenCalled();
  });
  it('keeps a read-only racing map usable without a destination and releases tracking on a swipe or missing snapshot',()=>{
    const racing={route:[...route,route[0]]};
    mount(racing);press('Follow me');
    const before=frame(),moved={x:400,z:20,heading:Math.PI};
    touch('down',4,110,220);
    mount({...racing,player:moved});
    expect(frame()).toEqual(before);
    touch('up',4,185,230);
    expect(tracked()).toBe(false);
    expect(location().textContent).toContain('No named street nearby');
    expect(selected()).toBeNull();
    const manual=frame();
    mount({...racing,player:player});
    expect(frame()).toEqual(manual);
    press('Follow me');
    touch('down',5,110,220);mount({...racing,player:moved});touch('cancel',5,110,220);
    expectCentre(moved);
    expect(tracked()).toBe(true);
    mount({...racing,player:undefined});
    expect(location()).toBeNull();
    mount(racing);
    expect(tracked()).toBe(false);
    expectCentre(moved);
  });
  it('reads the actual player position off-screen and excludes private or tunnel segments with a public name',()=>{
    mount();
    search('Search Tirana places','rr e tregut & e larte',true);
    expectCentre({x:-1000,z:1100});
    expect(location().textContent).toContain('Rruga e Lartë');
    expect(location().textContent).toContain('20 m');
    mount({player:{x:400,z:0,heading:0}});
    expectCentre({x:-1000,z:1100});
    expect(location().textContent).toContain('No named street nearby');
    press('Follow me');
    expectCentre({x:400,z:0});
    expect(location().textContent).toContain('No named street nearby');
    expect(selected().value).toBe('Rruga e Tregut × Rruga e Lartë');
  });
  it('suspends tracking while inspecting turns and resumes on the latest position without losing the task',()=>{
    const onDestination=vi.fn();
    const trip={route,destination,onDestination,task:{name:'Delivery',point:destination,followStopId:'market-task'}};
    mount({...trip,player:{...route[0],heading:0}});
    clickText('Tasks');clickText('Show task');press('Follow me');press('Zoom in');
    press('Preview route steps');
    expect(location()).toBeNull();
    const moved={x:-1000,z:380,heading:0};
    mount({...trip,player:moved});
    expectCentre(route[1]);
    press('Exit route preview');
    expect(tracked()).toBe(true);
    expectCentre(moved);
    expect(frame()[2]).toBe(240);
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Set destination');
    expect(onDestination.mock.calls[0][1]).toBe(MapComponent===Career?'market-task':undefined);
    search('Search Tirana places','rr e tregut',true);
    expect(tracked()).toBe(false);
  });
  it('resumes follow from a bus preview without replacing the active pin',()=>{
    const from={x:55,z:520,heading:0};
    const pin={x:226.51,z:-214.458,name:'9 Katëshet'};
    mount({player:from,destination:pin});
    press('Follow me');press('Bus options');press('Preview stops on L2 toward Barrikadat');
    expect(location()).toBeNull();
    const moved={...from,x:75,z:435};
    mount({player:moved,destination:pin});
    press('Exit bus preview');
    expect(tracked()).toBe(true);
    expectCentre(moved);
    expect(selected().value).toBe(pin.name);
  });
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
  const nearbyRows=()=>[...node.querySelectorAll('.ts-nearby-row')];
  function category(value){
    const list=node.querySelector('select[aria-label="Nearby category"]');
    act(()=>{list.value=value;list.dispatchEvent(new Event('change',{bubbles:true}));});
  }
  const nine={name:'9 Katëshet',x:226.51,z:-214.458};
  const pyramid={x:55,z:520,heading:0};
  it('previews only mapped stops through rotation and returns to the fitted route without changing a task',()=>{
    const onDestination=vi.fn();
    const task={name:'Delivery',point:nine,followStopId:'market-task'};
    const points=[pyramid,nine];
    mount({player:pyramid,route:points,destination:nine,task,onDestination});
    clickText('Tasks');clickText('Show task');press('Show full route');
    const original=frame();
    press('Bus options');
    const line=node.querySelector('button[aria-label^="Preview stops on L5A"]');
    act(()=>line.click());
    expect(button('Bus options').getAttribute('aria-expanded')).toBe('false');
    expect(node.querySelector('[aria-label="Bus connections"]')).toBeNull();
    const panel=()=>node.querySelector('[aria-label="Bus stop preview"]');
    const labels=[...panel().querySelectorAll('li strong')].map(e=>e.textContent);
    expect(labels).toEqual(['Parku Rinia','Shkolla Baletit','Muzeu Kombëtar']);
    const pins=()=>svg().querySelector('[aria-label="Mapped bus stops"]');
    expect(pins().querySelectorAll('title')).toHaveLength(3);
    expect(svg().querySelector('polyline')).toBeNull();
    const stop=platformDirectory().stops.find(p=>p.name===labels[1]&&p.lines.some(l=>l.ref==='L5A'));
    const overview=frame();
    const px=rect.left+(stop.x-overview[0])*rect.width/overview[2];
    const py=rect.top+(stop.z-overview[1])*rect.height/overview[3];
    touch('down',1,px,py);touch('up',1,px,py);
    expect(button('Inspect stop 2, Shkolla Baletit').getAttribute('aria-pressed')).toBe('true');
    const [x,z,w,h]=frame();
    expect(x+w/2).toBeCloseTo(stop.x);
    expect(z+h/2).toBeCloseTo(stop.z);
    expect(w).toBe(180);
    clickText('All stops');
    expect(frame()).toEqual(overview);
    rect={...rect,width:620,height:250};act(()=>resize());
    expect(frame()[2]/frame()[3]).toBeCloseTo(rect.width/rect.height);
    rect={...rect,width:320,height:365};act(()=>resize());
    expect(frame()).toEqual(overview);
    press('Exit bus preview');
    expect(frame()).toEqual(original);
    expect(panel()).toBeNull();
    expect(pins()).toBeNull();
    expect(svg().querySelectorAll('polyline')).toHaveLength(2);
    expect(selected().value).toBe('Delivery');
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Set destination');
    expect(onDestination.mock.calls[0][1]).toBe(MapComponent===Career?'market-task':undefined);
  });
  it('searches for cafés from the exact bus exit without replacing a task pin or starting directions',()=>{
    const onDestination=vi.fn();
    const task={name:'Delivery',point:{x:218,z:-220},followStopId:'delivery'};
    mount({player:pyramid,task,onDestination});
    clickText('Tasks');clickText('Show task');
    press('Bus options');press('Preview stops on L2 toward Barrikadat');
    press('Inspect stop 2, 9 Katëshet');press('Find services near 9 Katëshet');
    expect(node.querySelector('[aria-label="Bus stop preview"]')).toBeNull();
    category('Cafés');
    expect(node.querySelector('[aria-label="Nearby services"]').textContent).toContain('from 9 Katëshet');
    expect(nearbyRows()[0].textContent).toContain('Dorgen');
    expect(nearbyRows()[0].textContent).toContain('54 m');
    expect(selected().value).toBe('Delivery');
    expect(onDestination).not.toHaveBeenCalled();
    clickText('Set destination');
    expect(onDestination.mock.calls[0][1]).toBe(MapComponent===Career?'delivery':undefined);
  });
  it('lets a read-only player inspect and select the exact boarding platform',()=>{
    mount({player:pyramid,destination:nine});
    press('Bus options');press('Preview stops on L2 toward Barrikadat');
    expect(button('Inspect stop 2, 9 Katëshet')).toBeTruthy();
    press('Inspect stop 1, Piramida');
    expect(selected().value).toBe(nine.name);
    clickText('Select stop');
    expect(svg().querySelector('[aria-label="Mapped bus stops"]')).toBeNull();
    expect(selected().value).toBe('Piramida');
    expect(frame()[0]+frame()[2]/2).toBeCloseTo(108.515);
    expect([...node.querySelectorAll('button')].find(b=>b.textContent==='Set destination').disabled).toBe(true);
  });
  it('ranks ATM-enabled banks and independent machines by pin or player and routes only on Go',()=>{
    const onDestination=vi.fn();
    mount({player:pyramid,destination:nine,onDestination});
    clickText('Nearby');
    category('atm');
    expect(nearbyRows()).toHaveLength(6);
    expect(nearbyRows()[0].textContent).toContain('OTP Bank · ATM on site');
    expect(nearbyRows()[0].textContent).toContain('37 m');
    expect(nearbyRows()[1].textContent).toContain('ATM · BKT');
    press('Find services near selected pin');
    const [x,z,w,h]=frame();
    expect(x+w/2).toBeCloseTo(nine.x);
    expect(z+h/2).toBeCloseTo(nine.z);
    expect(nearbyRows()[0].textContent).toContain('Intesa Sanpaolo · ATM on site');
    expect(nearbyRows()[0].textContent).toContain('40 m');
    const ranked=nearbyRows().map(r=>r.textContent);
    act(()=>nearbyRows()[2].querySelector('button').click());
    expect(nearbyRows().map(r=>r.textContent)).toEqual(ranked);
    expect(selected().value.toLowerCase()).toContain('credins');
    expect(node.querySelector('[aria-label="Search origin at 9 Katëshet"]')).toBeTruthy();
    expect(onDestination).not.toHaveBeenCalled();
    act(()=>nearbyRows()[0].querySelector('button:last-child').click());
    expect(onDestination.mock.calls).toHaveLength(1);
    expect(onDestination.mock.calls[0][0]).toMatchObject({id:'node/4568853152',category:'bank',atm:true});
    expect(onDestination.mock.calls[0][1]).toBeUndefined();
    clickText('Near me');
    expect(nearbyRows()[0].textContent).toContain('OTP Bank');
    expect(frame()[0]+frame()[2]/2).toBeCloseTo(pyramid.x);
  });
  it('links numbered storefronts to matching results, retaining rankings even when a marker is suppressed',()=>{
    const onDestination=vi.fn();
    mount({player:pyramid,destination:nine,onDestination});
    clickText('Nearby');press('Find services near selected pin');category('Cafés');
    const marker=()=>svg().querySelector('[aria-label="Nearby results"] g');
    expect(marker().querySelector('text').textContent).toBe('1');
    expect(marker().querySelector('title').textContent).toBe('Dorgen');
    expect(nearbyRows()[0].textContent).toContain('54 m · Rruga Ismail Ndroqi');
    const [x,z,w,h]=frame();
    const px=rect.left+(257.673-x)*rect.width/w,py=rect.top+(-170.09-z)*rect.height/h;
    touch('down',1,px,py);touch('up',1,px,py);
    expect(selected().value).toBe('Dorgen');
    expect(onDestination).not.toHaveBeenCalled();
    expect(nearbyRows()[0].textContent).toContain('Dorgen');
    expect(nearbyRows()[0].textContent).toContain('54 m');
    press('Find services near selected pin');
    expect(nearbyRows()[0].textContent).toContain('0 m');
    expect(marker()?.querySelector('title')?.textContent).not.toBe('Dorgen');
    act(()=>nearbyRows()[0].querySelector('button:last-child').click());
    expect(onDestination.mock.calls[0][0]).toMatchObject({id:'retail:node/10101347147',x:257.673,z:-170.09});
    clickText('Places');
    expect(svg().querySelector('[aria-label="Nearby results"]')).toBeNull();
    expect(node.querySelector('select[aria-label="Nearby category"]')).toBeNull();
  });
  it('keeps both Piramida platforms and limits accessibility search to explicitly tagged stops',()=>{
    const onDestination=vi.fn();
    mount({player:pyramid,onDestination});
    clickText('Nearby');category('bus');
    expect(button('Find services near selected pin').disabled).toBe(true);
    expect(nearbyRows()[0].textContent).toContain('Piramida');
    expect(nearbyRows()[0].textContent).toContain('TEG');
    expect(nearbyRows()[1].textContent).toContain('Barrikadat');
    category('accessible');
    expect(nearbyRows().length).toBeGreaterThan(0);
    for(const row of nearbyRows()){
      expect(row.textContent).toContain('Accessible');
      act(()=>row.querySelector('button:last-child').click());
    }
    for(const [stop] of onDestination.mock.calls){
      expect(ACCESSIBLE_PLATFORMS.has(stop.node)).toBe(true);
    }
  });
  it('browses around a pin in a read-only atlas and never starts navigation without a player',()=>{
    const onDestination=vi.fn();
    mount({player:undefined,destination:nine,onDestination});
    clickText('Nearby');
    expect(nearbyRows()).toHaveLength(0);
    press('Find services near selected pin');category('bank');
    expect(nearbyRows()).toHaveLength(6);
    expect(nearbyRows().every(row=>row.querySelector('button:last-child').disabled)).toBe(true);
    act(()=>nearbyRows()[0].querySelector('button').click());
    expect(selected().value).toContain('Intesa');
    expect(onDestination).not.toHaveBeenCalled();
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

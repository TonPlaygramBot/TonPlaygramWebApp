import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {buildArenaChair} from '../webapp/src/games/shared/arenaFurniture.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {createTablePlayers,placementPoint} from '../webapp/src/pages/Games/shared/tablePlayers.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';

// Exercise the real public runtime without loading a room or a WebGL context.
// Keep the table, tile, perspective and camera constants in one place.
const source=readFileSync(new URL('../webapp/public/domino-royal-game.js',import.meta.url),'utf8');
function block(from,to){
  const i=source.indexOf(from),j=source.indexOf(to,i);
  assert.ok(i>=0&&j>i,from);
  return source.slice(i,j);
}
function helper(name){return block('function '+name+'(', '\n}')+'\n}';}
const mount=new Function('THREE','N','local','width','height','baseOnly',[
  block('const MODEL_SCALE =','function normalizeAvatarSource'),
  block('const TABLE_PLAYFIELD_SIDE_EXPANSION =',';')+';',
  block('const LANDSCAPE_BADGE_INSET =',';')+';',
  block('const TABLE_OUTER_RADIUS =','(function buildTable()'),
  block('const SCALE = MODEL_SCALE *','function getTileSpanAlongChain'),
  'human=local; const createTablePlayers=true,controls={target:CAMERA_TARGET.clone()},drawAnimations=[];let current=human;',
  'const camera=new THREE.PerspectiveCamera(width<height && height>=740 && !baseOnly ? CAMERA_PORTRAIT_FOV:CAMERA_FOV,width/height,CAMERA_NEAR,CAMERA_FAR);',
  'function getViewportMetrics(){return {isPortrait:width<height,height:baseOnly?0:height}}',
  `const players=[], rail={height:56}, status={bottom:51}, canvas={width:width*.97,height:height*.97,top:height*.015};
  const renderer={domElement:{getBoundingClientRect:()=>canvas}};
  const document={getElementById:id=>({getBoundingClientRect:()=>id==='railControls'?rail:status})};
  function fitCamera(){camera.aspect=canvas.width/canvas.height;camera.updateProjectionMatrix();}
  controls.update=()=>camera.lookAt(controls.target);`,
  block('const turnFocusTarget =',"controls.addEventListener('start'"),
  'function applyQueuedPortraitWidening() {}',
  ...['seatBasisForAngle','seatBasisForIndex','visualSeat','getActiveCameraConstraints',
    'getActiveCameraTarget','computeDesiredCameraPosition','clampCameraPosition',
    'getSeatedCameraLockedPosition','applySeatedCameraLookAtTarget','getTurnSeatTarget','updateTurnCameraFocus',
    'fitTopDownCamera','getTopDownFramingOffset','computeTopDownCameraPosition','topDownRackScale',
    'positionCameraForViewport','applyCameraConstraints','getDesiredCameraPosition','applyCameraZoomScale',
    'layoutSeat','computeHandSlotPosition','fitLocalDominoRack','layoutLocalDominoRack',
    'findPickRoot','pickDominoTarget'].map(helper),
  `return {visualSeat,camera,drawAnimations,pick:pickDominoTarget,
  view(mode,railTop){
    cameraViewMode=mode;
    rail.top=railTop;
    positionCameraForViewport({force:true});
    camera.updateMatrixWorld();
  },
  flatRack(hand){
    const scale=topDownRackScale(hand.length);
    hand.forEach(({mesh},i)=>{
      mesh.position.copy(computeHandSlotPosition(human,i,hand.length));
      mesh.scale.set(DOMINO_WIDTH,DOMINO_LENGTH/2,DOMINO_WIDTH).multiplyScalar(scale);
      mesh.rotation.x=-Math.PI/2;
      mesh.updateMatrixWorld();
    });
  },
  rimTop:RIM_TOP, markerEdge:XMAX+DOMINO_LENGTH/2, surface:CHAIN_TILE_Y,
  zoom:applyCameraZoomScale,
  fit(hand,railTop){
    players[human]={hand};
    rail.top=railTop;
    layoutLocalDominoRack();
  },focus(i){
    current=i;
    for(let k=0;k<140;k++)updateTurnCameraFocus();
    camera.updateMatrixWorld();
  },rack(i){
    const p=computeHandSlotPosition(human,i,7);
    return p.add(new THREE.Vector3((i===0?-1:1)*DOMINO_WIDTH*HUMAN_PLAYER_HAND_TILE_SCALE/2,0,0));
  },tableHeight:TABLE_HEIGHT, outerRadius:TABLE_OUTER_RADIUS, side:TABLE_LEFT_RIGHT_SHRINK_FACTOR,
  head:new THREE.Vector3(0,1.35,-TABLE_OUTER_RADIUS-.30)}`
].join('\n'));

test('Domino places the correct touch rack on every local seat and a lone opponent across it',()=>{
  for(const n of [2,3,4])for(let local=0;local<n;local++){
    const {visualSeat,rack}=mount(T,n,local,390,844);
    assert.equal(visualSeat(local),0);
    assert.equal(new Set(Array.from({length:n},(_,i)=>visualSeat(i))).size,n);
    if(n===2)assert.equal(visualSeat(1-local),2);
    assert.ok(rack(0).x<0&&rack(6).x>0&&rack(0).z>0);
  }
});

function makeHand(count, owner) {
  const body = new T.BoxGeometry(1, 2, .22);
  return Array.from({length:count}, () => {
    const mesh = new T.Mesh(body);
    mesh.scale.z = .016 / .22 / .1;
    mesh.userData.owner = owner;
    return {mesh};
  });
}

test('overhead fits both end markers, keeps the flat hand above the rim and restores seated framing', () => {
  for (const [w,h,rail] of [[320,568,373],[390,844,649],[390,844,615],[430,932,737],[844,390,330],[667,320,240]]) {
    const local=1;
    const {view,camera,flatRack,pick,rimTop,markerEdge,surface,zoom}=mount(T,2,local,w,h);
    const original = camera.projectionMatrix.clone();
    view('2d',rail);
    const fits = point => {
      const {x,y}=point.project(camera);
      const screenY = h * (.5 - .485*y);
      assert.ok(Math.abs(x)<1 && screenY>51 && screenY<rail, [w,h,x,screenY].join(','));
    };
    for (const x of [-markerEdge,markerEdge]) for (const z of [-markerEdge,markerEdge]) {
      fits(new T.Vector3(x,surface,z));
    }
    for (const count of [1,7,12,21]) {
      const hand=makeHand(count,local);
      flatRack(hand);
      const meshes=hand.map(t=>t.mesh);
      let previous=-Infinity;
      for (const mesh of meshes) {
        const box=new T.Box3().setFromObject(mesh);
        assert.ok(box.min.y>rimTop && box.min.x>previous);
        previous=box.max.x;
        fits(box.min);
        fits(box.max);
        const pointer=mesh.position.clone().project(camera);
        assert.equal(pick(new T.Raycaster(),camera,pointer,meshes,{},local),mesh);
      }
    }
    const fitted=camera.position.clone();
    zoom(.75);
    assert.ok(camera.position.y<fitted.y);
    zoom(1/.75);
    assert.ok(camera.position.distanceTo(fitted)<1e-6);
    view('3d',rail);
    camera.projectionMatrix.elements.forEach((v,i)=>assert.ok(Math.abs(v-original.elements[i])<1e-10));
  }
});

test('a forced draw keeps both rows above the buttons and each physical tile tappable', () => {
  for (const [w,h,rail] of [
    [320,568,373],[360,800,605],[390,844,649],[390,844,615],[430,932,737],[844,390,330]
  ]) {
    for (const local of [0,1]) {
      const {camera,focus,pick,fit} = mount(T,2,local,w,h);
      focus(local);
      for (const count of [1,7,8,9,10,12,15,21]) {
        const hand = makeHand(count,local);
        fit(hand,rail);
        const meshes = hand.map(t=>t.mesh);
        const rows = new Set(meshes.map(m=>m.position.y));
        if (count === 7 || w > h) assert.equal(rows.size,1);
        if (count === 12 && w === 390) assert.equal(rows.size,2);
        for (const mesh of meshes) {
          const point = mesh.position.clone().project(camera);
          const hit = pick(new T.Raycaster(),camera,point,meshes,{},local);
          assert.equal(hit?.uuid,mesh.uuid);
          for (const x of [-.5,.5]) for (const y of [-1,1]) {
            const face = mesh.localToWorld(new T.Vector3(x,y,.11)).project(camera);
            const screenY = h * (.5 - .485 * face.y);
            if (w>h) assert.ok((face.x + 1) * w * .485 > 110, 'clear of the selfie and seat name');
            assert.ok(Math.abs(face.x)<.98 && screenY < rail && screenY > h*.53,
              [w,h,count,face.x,screenY].join(','));
          }
        }
      }
    }
  }
});

test('rotation retargets the pending draw without moving the airborne tile or replacing the hand', () => {
  const phone = mount(T,2,0,390,844);
  const wide = mount(T,2,0,844,390);
  const hand = makeHand(13,0);
  const tile = hand.at(-1);
  const draw = {tile,end:new T.Vector3(),endScale:tile.mesh.scale.clone()};
  phone.drawAnimations.push(draw);
  wide.drawAnimations.push(draw);
  phone.fit(hand,649);
  assert.ok(draw.end.y < hand[0].mesh.position.y);
  wide.fit(hand,330);
  assert.equal(draw.end.y,hand[0].mesh.position.y);
  assert.equal(draw.end.x,-hand[0].mesh.position.x);
  assert.deepEqual(draw.endScale,hand[0].mesh.scale);
  assert.equal(tile.mesh.position.length(),0);
  assert.equal(tile.mesh.scale.x,1);
});

test('the seated view contains both ends of the local hand and the opposite face',()=>{
  for(const [w,h] of [[360,800],[390,844],[430,932],[844,390]]){
    for(const n of [2,4])for(let i=0;i<n;i++){
      const {camera,rack,focus,head}=mount(T,n,i,w,h);
      focus(i);
      assert.ok(rack(3).project(camera).y<-.22);
      for(const point of [rack(0),rack(6),head]){
        const {x,y,z}=point.project(camera);
        assert.ok(Math.abs(x)<.98&&Math.abs(y)<.91&&Math.abs(z)<1,[w,h,x,y,z].join(','));
      }
    }
  }
});


test('Domino enlarges projected procedural chair without moving floor or cushion into the table', () => {
  const create=new Function('buildArenaChair','TABLE_HEIGHT','THREE',`
    const DEFAULT_CHAIR_THEME={seatColor:'#8b0000',legColor:'#1f1f1f'};
    const arenaChairStyle=()=> 'club';
    let chairTemplateBounds;
    ${helper('buildProceduralChairTemplate')}
    return buildProceduralChairTemplate().chairTemplate;
  `);
  function projectWidth(box,camera,width,height) {
    const xs = [];
    for (const x of [box.min.x,box.max.x]) {
      for (const y of [box.min.y,box.max.y]) {
        for (const z of [box.min.z,box.max.z]) {
          xs.push((new T.Vector3(x,y,z).project(camera).x+1)*.5*width*.97);
        }
      }
    }
    const span=Math.max(...xs)-Math.min(...xs);
    assert.ok(xs.every(x=>x>=0&&x<=width));
    return span;
  }
  for (const [w,h] of [[360,800],[390,844],[430,932]]) {
    const {view,camera,tableHeight,outerRadius,side}=mount(T,2,0,w,h);
    const unit=tableHeight/.76;
    const chair=create(buildArenaChair,tableHeight,T);
    const prior=buildArenaChair({width:.74*unit,depth:.65*unit,seatY:.46*unit,backHeight:.78*unit}).chairTemplate;
    const bounds=new T.Box3().setFromObject(chair);
    assert.ok(Math.abs(bounds.min.y)<1e-6);
    assert.equal(chair.userData.arenaChair.seatY,prior.userData.arenaChair.seatY);
    assert.ok(bounds.max.z<.365*unit,'pad stays outside the table edge even for short-side seats');
    assert.ok(outerRadius*side+.365*unit-bounds.max.z>outerRadius*side);
    view('3d',h*.83);
    const previousBox=new T.Box3().setFromObject(prior).translate(new T.Vector3(0,0,-outerRadius-.365*unit));
    const afterBox=bounds.clone().translate(new T.Vector3(0,0,-outerRadius-.365*unit));
    const previous=projectWidth(previousBox,camera,w,h);
    const after=projectWidth(afterBox,camera,w,h);
    assert.ok(after/previous>1.15);
    console.log(`Domino ${w}x${h} far-chair bounding projection: ${previous.toFixed(1)} -> ${after.toFixed(1)} CSS px`);
  }
});

test('Domino seated tile stays steady through release and lies flat at supported cloth contact', () => {
  const timing=new Function("THREE", `
    ${helper('smoothPlacementStep')}
    ${block('const PLACE_ANIM_LIFT_END =',';')};
    ${block('const PLACE_ANIM_LOWER_END =',';')};
    ${helper('dominoPlacementRotation')}
    return {rotation:dominoPlacementRotation,previous:t=>smoothPlacementStep(PLACE_ANIM_LIFT_END,PLACE_ANIM_LOWER_END,t)};
  `)(T);
  const from=new T.Vector3(0,1,2), pick=new T.Vector3(0,1.01,2), launch=new T.Vector3(0,1.2,1);
  const move={from,pick,launch,slide:new T.Vector3(0,.72,.1),to:new T.Vector3(0,.72,0),arc:.14};
  const point=new T.Vector3();
  assert.equal(timing.rotation(.48,true),0);
  assert.ok(timing.rotation(.65,true)>.3 && timing.rotation(.65,true)<.6);
  assert.ok(placementPoint(move,.885,point).y>move.slide.y);
  assert.equal(placementPoint(move,.89,point).y,move.slide.y);
  assert.equal(timing.rotation(.89,true),1);
  assert.equal(timing.rotation(.95,true),1);
  for(let i=0;i<=100;i++) assert.equal(timing.rotation(i/100,false),timing.previous(i/100));
});

test('Domino enlarges its bundled far actor and keeps the animated grip on the real tile', async () => {
  const loader=new GLTFLoader();
  loader.register(()=>({name:'TEST_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const load=async url=>{
    const data=readFileSync(new URL('../webapp/public'+url,import.meta.url));
    return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
  };
  const options={};
  for (const key of ['actorStature','seatedAnkleAdvance']) {
    const config=source.match(new RegExp(key+': \\{local: ([\\d.]+), opponent: ([\\d.]+)\\}'));
    assert.ok(config,key);
    options[key]={local:Number(config[1]),opponent:Number(config[2])};
  }
  const initial=mount(T,2,0,390,844);
  async function make(configuration, exerciseParent=false) {
    const parent=new T.Group();
    const world=new T.Group();
    world.add(parent);
    if (exerciseParent) {
      parent.position.set(-3,2,5);
      parent.rotation.y=.71;
      parent.scale.setScalar(1.25);
    }
    const chairs=Array.from({length:exerciseParent?4:2},(_,i)=>{
      const chair=new T.Group();
      const angle=i*(exerciseParent?Math.PI/2:Math.PI);
      const radius=initial.outerRadius*(i%2 && exerciseParent ? initial.side : 1)+.365*initial.tableHeight/.76;
      chair.position.set(Math.sin(angle)*radius,0,Math.cos(angle)*radius);
      chair.rotation.y=angle+Math.PI;
      parent.add(chair);
      return chair;
    });
    const controller=createTablePlayers({parent,chairs,kind:'domino',human:0,tableHeight:initial.tableHeight,
      load, deferLocal:false,...configuration,motion:{matches:false}});
    const actors=await controller.ready;
    const [local,far]=actors;
    assert.ok(local && far,'load the real Turi and Ready Player Me rigs');
    return {controller,local,far,parent,world,actors};
  }
  const before=await make({}), after=await make(options);
  function positions(actor,keys) {
    return keys.map(key=>actor.bones.get(key).getWorldPosition(new T.Vector3()));
  }
  for(const [w,h] of [[360,800],[390,844],[430,932]]) {
    const {camera,view}=mount(T,2,0,w,h);
    view('3d',h*.83);
    function shoulder(state) {
      const [a,b]=positions(state.far,['leftarm','rightarm']).map(p=>p.project(camera));
      return Math.hypot((a.x-b.x)*w*.5,(a.y-b.y)*h*.5)*.97;
    }
    const prior=shoulder(before), current=shoulder(after);
    assert.ok(current>prior*1.08);
    const [head]=positions(after.far,['head']).map(p=>p.project(camera));
    assert.ok(Math.abs(head.x)<.98 && Math.abs(head.y)<.91);
    console.log(`Domino ${w}x${h} far shoulder projection: ${prior.toFixed(1)} -> ${current.toFixed(1)} CSS px`);
  }
  const tile=new T.Vector3();
  after.controller.slot(1,2,7,tile);
  const target=new T.Vector3(0,.728,.25);
  const move=after.controller.begin(1,tile,target,0,1000);
  for(const phase of [.2,.31,.405,.48]) {
    after.controller.update(phase*1000,null,1);
    const position=after.controller.place(move,phase,new T.Vector3());
    const [finger]=positions(after.far,['righthandmiddle1']);
    assert.ok(position.distanceTo(finger)<.055,`right grip follows tile at ${phase}`);
  }
  for (const setup of [{},options]) {
    const checked=await make(setup,true);
    let maxKnee=0, maxSole=0;
    for (const time of [0,415]) {
      checked.controller.update(time,null,2);
      checked.world.updateMatrixWorld(true);
      for (const [index,actor] of checked.actors.entries()) {
        const frame=actor.root.parent;
        const relative=key=>frame.worldToLocal(positions(actor,[key])[0]);
        assert.ok(Math.abs(relative('hips').y-(index===0?.189:.108))<1e-5,'hip stays seated');
        for (const side of ['left','right']) {
          const knee=relative(side+'leg'), ankle=relative(side+'foot');
          assert.ok(knee.y>ankle.y+.35);
          assert.ok(knee.y<.215,'keeps the knee joint below the table apron');
          maxKnee=Math.max(maxKnee,knee.y);
        }
        const sole=Math.abs(new T.Box3().setFromObject(actor.root,true).min.y-checked.parent.position.y);
        assert.ok(sole<.005*initial.tableHeight/.76,'original skinned shoe stays on floor');
        maxSole=Math.max(maxSole,sole);
      }
    }
    console.log(`Domino ${setup.actorStature?'enlarged':'baseline'} strict seat: max knee ${maxKnee.toFixed(5)} / max sole error ${maxSole.toFixed(5)}`);
    checked.controller.dispose();
  }
  for (const run of [before,after]) run.controller.dispose();
});

test('portrait lens preserves physical rack rays and clear, readable tile faces above the rail', () => {
  let maxCenter=0, maxCorner=0, minRailGap=Infinity, maxRailGap=0;
  for (const [w,h,rail] of [[360,800,605],[390,844,649],[390,844,615],[430,932,737]]) {
    for (const count of [7,8,12,21]) {
      const baseline=mount(T,2,0,w,h,true);
      const lens=mount(T,2,0,w,h);
      const hands=[makeHand(count,0),makeHand(count,0)];
      [baseline,lens].forEach((game,i)=>{game.focus(0);game.fit(hands[i],rail);});
      const distance=(a,b)=>Math.hypot((a.x-b.x)*w*.485,(a.y-b.y)*h*.485);
      const targetMesh=hands[1].map(x=>x.mesh);
      let lowest=Infinity;
      for (let j=0;j<count;j++) {
        const a=hands[0][j].mesh,b=hands[1][j].mesh;
        const center=b.position.clone().project(lens.camera);
        maxCenter=Math.max(maxCenter,Math.abs(a.position.clone().project(baseline.camera).x-center.x)*w*.485);
        assert.equal(lens.pick(new T.Raycaster(),lens.camera,center,targetMesh,{},0)?.uuid,b.uuid);
        for (const x of [-.5,.5]) for(const y of [-1,1]) {
          const p=new T.Vector3(x,y,.11);
          const x0=a.localToWorld(p.clone()).project(baseline.camera);
          const x1=b.localToWorld(p.clone()).project(lens.camera);
          maxCorner=Math.max(maxCorner,Math.abs(x0.x-x1.x)*w*.485);
          lowest=Math.min(lowest,x1.y);
          const screenY=h*(.5-.485*x1.y);
          assert.ok(screenY<rail && screenY>h*.53,'tile face is within the lower touch region');
        }
      }
      const gap=rail-h*(.5-.485*lowest);
      minRailGap=Math.min(gap,minRailGap); maxRailGap=Math.max(gap,maxRailGap);
    }
  }
  console.log(`Local-turn rack: max horizontal center delta ${maxCenter.toFixed(3)}px, max horizontal corner delta ${maxCorner.toFixed(3)}px; reserve ${minRailGap.toFixed(2)}–${maxRailGap.toFixed(2)}px above rail`);
  assert.ok(maxCenter<14);
  assert.ok(maxCorner<16);
  assert.ok(minRailGap>=2 && maxRailGap<26);
});

test('portrait camera rejects late chain and projected legal ends beyond the safe gutter',()=>{
  const guard=new Function(helper('dominoPortraitFitsPoints')+'\nreturn dominoPortraitFitsPoints;')();
  const {camera,focus,surface}=mount(T,2,0,390,844);
  focus(0);
  const project=([x,z])=>new T.Vector3(x,surface,z).project(camera);
  assert.equal(guard([[0,0],[.18,0],[-.18,0]],project),true);
  assert.equal(guard([[0,0],[.18,0],[1.23,.48]],project),false);
  assert.equal(guard([[.35,0],[.5,.05],[1.06,.2]],project),false);
});

test('portrait fallback waits for pointer and selection release, then stays wide',()=>{
  const mountWiden=new Function(`
    const VIEW_MODES={threeD:'3d',twoD:'2d'};
    let cameraViewMode='3d', portraitBoardWide=false, widenPortraitAfterGesture=true;
    let contacts=0, selectedTile=null, changes=0, relayouts=0;
    const hasDominoPointerContact=()=>contacts>0;
    const positionCameraForViewport=()=>changes++;
    const layoutLocalDominoRack=()=>relayouts++;
    ${helper('applyQueuedPortraitWidening')}
    return (touch, selection, mode) => {
      contacts=touch; selectedTile=selection;cameraViewMode=mode;
      applyQueuedPortraitWidening();
      return {changes,relayouts,wide:portraitBoardWide,pending:widenPortraitAfterGesture};
    }
  `)();
  assert.deepEqual(mountWiden(1,null,'3d'),{changes:0,relayouts:0,wide:false,pending:true});
  assert.deepEqual(mountWiden(0,{},'3d'),{changes:0,relayouts:0,wide:false,pending:true});
  assert.deepEqual(mountWiden(0,null,'2d'),{changes:0,relayouts:0,wide:false,pending:true});
  assert.deepEqual(mountWiden(0,null,'3d'),{changes:1,relayouts:1,wide:true,pending:false});
  assert.deepEqual(mountWiden(0,null,'3d'),{changes:1,relayouts:1,wide:true,pending:false});
});

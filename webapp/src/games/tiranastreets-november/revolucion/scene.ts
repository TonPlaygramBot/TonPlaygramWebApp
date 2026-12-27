import { createCityRelayView } from './cityRelayView';
import { relayHoldSeconds, relayView, type startRelay } from './cityRelay.mjs';
import { createStreetMarks } from './streetMarks';
import { WalkingPavement } from '../WalkingPavement';
import { createAmbulanceView } from './ambulanceView';
import { createAidPost } from './aidPostView';
import { createStreetRails } from './streetRails';
import { toptaniIndex, toptaniRails } from './toptani.mjs';
import { createSupplyView } from './streetSuppliesView';
import { createDistrictFleet } from './districtFleet';
import { visibleDistricts } from './districtLife.mjs';
import { posing } from './arcadeGrip.mjs';
import { arcadeCamera } from './arcade.mjs';
import { createArcadeEffects } from './arcadeEffects';
import { createInkArc } from './inkArc';
import { createSurgeFX } from './surgeFX';
import { createStreetObstaclesView } from './streetObstaclesView';
import * as THREE from 'three';
import { createCityKarts } from './cityKarts';
import { streetResolution, type StreetQuality } from './frameBudget';
import { createPressFlight } from './pressFlight';
import { createPressView } from './pressView';
import { createDynamicCast } from './dynamicCast';
import { createSessionEffects } from './sessionEffects';
import { createInteractionProps } from './interactionProps';
import { propFrame } from './session.mjs';
import { positionCamera } from './sessionCamera.mjs';
import { createCameraBoom } from './cameraBoom.mjs';
import { custodyBayFor } from './parkedVan.mjs';
import { createCityGait, createCityFraming } from './cityContinuity.mjs';
import { createWaterFleet } from './waterFleet';
import { createPatrolScene } from './patrolScene';
import { createRainStreet } from './rainStreet';
import { createStepSpray } from './stepSpray';
import { createCrowdWater } from './crowdWater';
import { previewBreakdown, previewStep, previewTrucks } from './waterCycle.mjs';
import { createFootRipples } from './weatherEffects';
import { createHazardView, createRallyRings, disc } from './groundMarkers';
import { keepInLane } from './streetLayout.mjs';
import { assemblyZ } from './formation.mjs';
import { createOfficerGroup } from './officerGroup';
import { createGearDisplays } from './gearDisplays';
import { cheerDuration, cheerPulse } from './cheer.mjs';
import { crowdSize } from './contact.mjs';
import { CityRenderer } from '../renderer';
import { environmentAt } from '../../tirana-environment/weatherCore.mjs';
import { loadCrowd, createDrone, poseDrone } from './cast';
import { createAmbientCity } from './ambientCity';
import { begin, goal, radius, distance, prints, slipDuration } from './campaign.mjs';
import { loadTuri } from './turi';
import { loadPolice } from './police';
import { routeFor } from './route.mjs';
import { artDuration, isPrint, paintTime, releaseTime } from './artActions.mjs';
import { createStreetArt } from './streetArt';
import { createFireworks } from './fireworks';
import { createFestivalGlow } from './festivalGlow';
import { displayKind, livePrintTile } from './firstPerson.mjs';
import { starGesture } from './mistLight.mjs';
import { createStarMist } from './starMistView';
import { createStreetTraffic } from './streetTraffic';
import { createSupportFleet } from './supportFleet';
import { createFallenKit } from './fallenKit';
import { createCityMarkers } from './cityMarkers';
import { districts, toWorld } from './cityWalk.mjs';
import { createToptaniFrontages } from './toptaniFrontages';
import { createParkFrontages } from './parkFrontages';
import { createNeonShow } from './neonShow';
import { neonActive } from './neon.mjs';
import { createCivicScene } from './civicScene';
import { civicRadius } from './civicMission.mjs';

type March = ReturnType<typeof begin>;
const gold = 0xffd351;
const mint = 0x51f3c6;

// Keep the shadows soft on the mobile renderer without enabling a full shadow pass.
function vehicleShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowColor = '#111426';
  ctx.shadowBlur = 15;
  ctx.fillStyle = '#111426';
  ctx.fillRect(22, 24, 84, 208);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, opacity: .46,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
    }));
  return mesh;
}

// Silk-screen style collectible street prints, with a high-contrast silhouette at distance.
function poster(index: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff4d4';
  ctx.fillRect(9, 0, 110, 128);
  ctx.fillStyle = ['#46578a', '#8b3690', '#ee852f', '#e6645b', '#16a291', '#db3347'][index];
  ctx.fillRect(16, 7, 96, 114);
  ctx.fillStyle = '#fff4d4';
  ctx.fill(new Path2D([
    'M25 74L45 40 76 30 97 75 80 96 46 94Z',
    'M64 15L71 48 99 29 81 57 106 64 79 72 93 99 70 80 64 113 57 80 32 99 47 70 23 64 46 55 32 28 58 48Z',
    'M64 21C35 26 11 102 64 103C117 102 93 26 64 21Z',
    'M65 42Q35 30 30 60Q23 104 65 101Q108 104 98 59Q93 33 72 43L86 24 66 33 49 21Z',
    'M38 20L64 55 89 20 99 31 72 70 72 106 56 106 56 70 28 31Z',
    'M44 51Q49 61 53 59Q68 42 57 15Q87 27 84 61L95 48Q116 97 66 105Q13 99 44 51Z'
  ][index]));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.setScalar(.95);
  return sprite;
}

// Keep a single city and one set of rigs alive through retries and chapter changes.
export async function createStreet(host: HTMLDivElement, signal: AbortSignal, progress: (line: string) => void) {
  const city = new CityRenderer(host, { sceneryOnly: true });
  const destroy = () => city.destroy();
  signal.addEventListener('abort', destroy, { once: true });
  const player = loadTuri(signal);
  const forces = loadPolice(signal);
  const citizens = loadCrowd(signal);
  const art = createStreetArt();
  try {
    // Keep the lighter city geometry and shadow policy. Free Protest chooses
    // its own drawing buffer after the city's initial resize and on each draw.
    city.setQuality('battery');
    // No flying camera here. Fade out beyond the street instead of rendering
    // the several-kilometre skyline used for vehicles and aircraft in Career.
    city.camera.far = 260;
    const [turi, police, crowd] = await Promise.all([player, forces, citizens, city.load(progress), art.ready]);
    signal.throwIfAborted();
    return buildMarch(city, turi, police, crowd, art);
  } catch (error) {
    void player.then(actor => actor.dispose(), () => {});
    void forces.then(actors => actors.dispose(), () => {});
    void citizens.then(crowd => crowd.dispose(), () => {});
    void art.ready.finally(() => disposeVisuals(art.group)).catch(() => {});
    destroy();
    throw error;
  } finally {
    signal.removeEventListener('abort', destroy);
  }
}

function buildMarch(
  city: CityRenderer, turi: Awaited<ReturnType<typeof loadTuri>>, police: Awaited<ReturnType<typeof loadPolice>>,
  crowd: Awaited<ReturnType<typeof loadCrowd>>, art: ReturnType<typeof createStreetArt>
) {
  const { camera } = city;
  const pavement = new WalkingPavement(city), feet = new THREE.Vector3();
  const sampleResolution = streetResolution(city.renderer);
  let sharpCity = false;
  // Mission offsets are in metres relative to the start of each route.
  const street = new THREE.Group(), scene = new THREE.Group();
  city.scene.add(street);
  const karts = createCityKarts(turi,police);
  street.add(scene,karts.group);
  scene.add(turi.group);
  let arcade: ReturnType<typeof createArcadeEffects> | undefined;
  let relayMarkers: ReturnType<typeof createCityRelayView> | undefined;
  let carried: March['duel']['player'] | undefined;
  let inkArc: ReturnType<typeof createInkArc> | undefined;
  let surge: ReturnType<typeof createSurgeFX> | undefined;
  let obstacles: ReturnType<typeof createStreetObstaclesView> | undefined;
  crowd.shareHeadgear(turi.displayModels);
  const { createPerson } = crowd;
  const fireworks = createFireworks();
  const festivalGlow = createFestivalGlow();
  turi.group.add(festivalGlow.group);
  const neon = createNeonShow();
  const displayMist = createStarMist(scene);
  const journey = new THREE.Group();
  const markers = createCityMarkers();
  street.add(journey, markers.group);
  let frame = -1;
  let walking = false;
  const supplies = createSupplyView();
  scene.add(supplies.group);
  const palm = new THREE.Vector3();
  scene.add(art.group, fireworks.group, neon.group);
  const people: ReturnType<typeof createPerson>[] = [];
  function actor(role: Parameters<typeof createPerson>[0], seed: number, protester = false) {
    const person = createPerson(role, seed, protester);
    scene.add(person.group);
    people.push(person);
    return person;
  }
  const partners = [actor('reporter', 4), actor('marcher', 4)];
  for (const partner of partners) disc(partner.group, 0x66dfff, .96, .83).scale.setScalar(.76);

  const marchers = Array.from({ length: crowdSize }, (_, i) => actor('marcher', i + 5, true));
  const bystanders = Array.from({ length: 4 }, (_, i) => [
    actor('marcher', 18 + i * 5), actor('marcher', 4),
    actor('marcher', 20 + i * 5), actor('reporter', 4)
  ]);
  const shadeTemplate = vehicleShadow();
  const ambient = createAmbientCity(createPerson, shadeTemplate);
  const aidPost = createAidPost(createPerson);
  let frontage: ReturnType<typeof createToptaniFrontages> | undefined;
  let parks: ReturnType<typeof createParkFrontages> | undefined;
  let rails:ReturnType<typeof createStreetRails> | undefined;
  city.scene.add(ambient.group,aidPost.group);
  const fleet = createWaterFleet(shadeTemplate);
  const support = createSupportFleet(shadeTemplate);
  const ambulance = createAmbulanceView(createPerson);
  street.add(ambulance.group);
  let onStretcher=false;
  const fallen = createFallenKit(scene);
  let marks: ReturnType<typeof createStreetMarks> | undefined;
  let traffic: ReturnType<typeof createStreetTraffic> | undefined;
  const nearbyFleet = createDistrictFleet(fleet,support,shadeTemplate);
  street.add(support.group,nearbyFleet.group);
  street.add(fleet.reserve, fleet.white, fleet.black);
  const unit = createOfficerGroup(scene, police);
  const patrol = createPatrolScene(police.vehicle, shadeTemplate);
  street.add(patrol.group);
  // The live and travelling cameras share one set of humanoid rigs.
  const streetCast = new THREE.Group();
  streetCast.name = 'Free Protest · continuous cast';
  street.add(streetCast);
  const castActors = [...marchers,...unit.officers];
  let dynamic: ReturnType<typeof createDynamicCast> | undefined;
  let press: (ReturnType<typeof createPressView> & { flight: ReturnType<typeof createPressFlight> }) | undefined;
  let props: ReturnType<typeof createInteractionProps> | undefined;
  const atmosphere = createSessionEffects();
  scene.add(atmosphere.group);
  const characters = [turi, ...people, ...unit.officers];
  // Soft contact shadows for the mobile renderer, shared by the entire crowd.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const falloff = ctx.createRadialGradient(32,32,2,32,32,32);
  falloff.addColorStop(0, '#120f14ef');
  falloff.addColorStop(.44, '#14132485');
  falloff.addColorStop(1, '#120e1600');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, 64, 64);
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
    }), characters.length + 100);
  shadows.frustumCulled = false;
  scene.add(shadows);
  const matrix = new THREE.Matrix4();

  const drone = createDrone();
  drone.position.set(5, 5.1, -16);
  const landingShade = shadeTemplate.clone();
  landingShade.visible = false;
  landingShade.scale.set(.59, 1, .46);
  scene.add(drone, landingShade);
  function drawFlyer(air: March['duel']['drone'], elapsed:number, calm:boolean) {
    poseDrone(drone,air,elapsed,calm);
    landingShade.visible = drone.visible && air.y < 1.9;
    if (landingShade.visible) {
      landingShade.position.set(air.x,.032,air.z);
      landingShade.rotation.y = drone.rotation.y;
    }
  }
  const hazards = Array.from({ length: 4 }, () => createHazardView(scene));
  const ripples = createFootRipples();
  const stepSpray = createStepSpray();
  const crowdWater = createCrowdWater();
  scene.add(ripples.mesh, stepSpray.group, crowdWater.group);
  const destination = new THREE.Group();
  scene.add(destination);
  const rallyRings = createRallyRings(destination, mint);
  // One camera-facing marker. Its point is over the same world-space
  // centre as the ground ring, even when looking back along the street.
  const chevron = new THREE.Shape();
  chevron.moveTo(-.4, .22);
  chevron.lineTo(0, 0);
  chevron.lineTo(.4, .22);
  chevron.lineTo(.4, .08);
  chevron.lineTo(0, -.16);
  chevron.lineTo(-.4, .08);
  chevron.closePath();
  const beacon = new THREE.Mesh(new THREE.ShapeGeometry(chevron), new THREE.MeshBasicMaterial({
    color: gold, side: THREE.DoubleSide, toneMapped: false
  }));
  destination.add(beacon);
  const guide = new THREE.Mesh(new THREE.ConeGeometry(.35, .85, 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: gold }));
  scene.add(guide);
  const halo = disc(scene, gold, 1, .9);
  halo.scale.setScalar(.61);
  const marcherHalo = disc(scene, 0xff8429, 1, .86);
  marcherHalo.scale.setScalar(.56);
  // Let the sprint pickup share Turi's model, without inheriting his wrist
  // pose or animation. Only the floating mount belongs to the street.
  const souvenir = turi.souvenir.clone();
  souvenir.visible = true;
  souvenir.position.set(0, .91, 0);
  souvenir.rotation.set(0, 0, -.18);
  souvenir.scale.setScalar(3.1);
  const souvenirStand = new THREE.Group();
  souvenirStand.add(souvenir);
  disc(souvenirStand, 0x53ffdf, .81, .91).scale.setScalar(.51);
  const posters = prints.map((_, i) => {
    if (i === 0) return art.collectible('stone');
    if (i === 4) return souvenirStand;
    if (i === 5) return art.collectible('flame');
    return poster(i);
  });
  scene.add(...posters);
  const displayGear = createGearDisplays(scene, turi.displayModels);
  const breeze = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .22),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 190);
  breeze.frustumCulled = false;
  const scrap = new THREE.Object3D();
  for (let i = 0; i < breeze.count; i++) breeze.setColorAt(i, new THREE.Color([0xfd2536, 0xffce6d, 0xfaf1dd][i % 3]));
  scene.add(breeze);

  const focus = new THREE.Vector3();
  const boom = createCameraBoom();
  const gait = createCityGait(), framing = createCityFraming();
  const closeup = new THREE.Vector3();
  const tile = { x: 0, z: 0 };
  const paving = new THREE.Vector3();
  let framedPrint: March['art'] = null;
  let placed = false;
  const view = { target: new THREE.Vector3(), elapsed: 0 };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let time = 0, stage = -1, exhibitView = 0, clashView = 0, truckView = 0;
  let profileSide = 1;
  let avenue: ReturnType<typeof createCivicScene> | undefined;
  let wetView: ReturnType<typeof createRainStreet> | undefined;
  type Truck = 'white' | 'black' | 'pair' | 'leak' | 'patrol';
  let gallery: Truck | undefined, galleryTime = 0;
  let displayTrucks: ReturnType<typeof previewTrucks> = [];
  const afternoon = { ...environmentAt(57), fog: .006 };
  const overcast = { ...afternoon, cloud: 1, fog: .014, wetness: .87 };
  city.atmosphere.setPresentation(() => gallery ? overcast : atmosphere.presentation ?? afternoon);
  const spectators: ReturnType<typeof createPerson>[] = [];
  function draw(march: March, dt: number, intro: boolean, previewRows = 0, previewTruck?: Truck, quality: StreetQuality = 'auto', relay: ReturnType<typeof startRelay> | null = null) {
    const session = march.session;
    const free = session?.mode === 'free';
    const activeField=free && !intro && !previewRows && !previewTruck && !march.tour?.walking ? session?.field : null;
    const medical=activeField?.ambulance;
    ambulance.update(medical,march.elapsed,reduceMotion.matches);
    if (onStretcher) {
      turi.group.rotation.set(0,session?.playerYaw ?? 0,0);
      onStretcher=false;
    }
    const activeRelay = !intro && !previewRows && !previewTruck ? relay : null;
    if (activeRelay && !relayMarkers) {
      relayMarkers = createCityRelayView();
      city.scene.add(relayMarkers.group);
    }
    relayMarkers?.update(activeRelay, reduceMotion.matches);
    karts.update(march,dt,reduceMotion.matches);
    fleet.reserve.visible = false;
    // Only explicit Sharp mode raises the shared renderer's shadow and
    // facade budgets. Return galleries and the automatic profile to battery.
    const high = session?.mode === 'free' && quality === 'sharp';
    if (sharpCity !== high) {
      city.setQuality(high ? 'high' : 'battery');
      sharpCity = high;
    }
    sampleResolution(dt, !!session, window.devicePixelRatio || 1, session?.mode === 'free' ? quality : undefined);
    atmosphere.update(march, reduceMotion.matches);
    if (!session) dynamic?.reset();
    if (props) props.group.visible = !!session;
    fallen.update(session?.field && !march.tour?.walking && !intro && !previewRows && !previewTruck
      ? session.crowd.kit.drops : [], reduceMotion.matches);
    ambient.group.visible = false;
    aidPost.group.visible = false;
    const district = march.tour?.district ?? -1;
    support.group.visible = nearbyFleet.group.visible = false;
    supplies.group.visible = false;
    const neighbours = visibleDistricts(march);
    // Both approaches are fixed to the shared world. Entering a district
    // rotates the street root but must not duplicate or move the barriers.
    const atCorner = !!march.tour?.life && !intro && !previewRows && !previewTruck &&
      (district===toptaniIndex || neighbours.some((r:{index:number})=>r.index===toptaniIndex));
    if (atCorner && !rails) {
      const d=districts[toptaniIndex];
      rails=createStreetRails(toptaniRails);
      rails.group.position.set(d.x,d.y,d.z);
      rails.group.rotation.y=d.yaw;
      city.scene.add(rails.group);
    }
    if (rails) rails.group.visible=atCorner;
    // Scenery stays in city coordinates when the local protest frame rotates.
    // Build each batch once on approach and let Three cull the individual sites.
    if (march.tour?.life && !intro && !previewRows && !previewTruck) {
      const here = toWorld(district, march.player);
      const mall = Math.hypot(here.x - 379, here.z - 39) < 205;
      const garden = Math.hypot(here.x + 80, here.z - 330) < 195 ||
        Math.hypot(here.x - 541, here.z - 160) < 160;
      if (mall && !frontage) {
        frontage = createToptaniFrontages();
        city.scene.add(frontage.group);
      }
      if (garden && !parks) {
        parks = createParkFrontages();
        city.scene.add(parks.group);
      }
      if (frontage) frontage.group.visible = mall;
      if (parks) parks.group.visible = garden;
    } else {
      if (frontage) frontage.group.visible = false;
      if (parks) parks.group.visible = false;
    }
    const remote=march.tour?.walking ? neighbours[0] : null;
    const crew=remote ? remote.distance<62 && remote.field.press :
      !march.tour?.walking && session?.field?.press;
    if (crew && !intro && !previewRows && !previewTruck) {
      if (!press) {
        press={...createPressView(turi,crowd,shadeTemplate),flight:createPressFlight()};
        street.add(press.group,press.flight.group);
      }
      press.group.position.set(remote?.x??0,remote?.y??0,remote?.z??0);
      press.group.rotation.y=remote?.yaw??0;
      const interview=!!remote && !!march.tour?.report?.lens && march.tour.report.district===remote.index;
      press.update(crew,dt,march.elapsed,reduceMotion.matches,camera.position,interview);
      press.flight.update(crew,press.group,march.elapsed,reduceMotion.matches);
    } else if (press) {
      press.group.visible=false;
      press.flight.group.visible=false;
    }
    if (marks) marks.mesh.visible = false;
    if (traffic) {
      traffic.group.visible = false;
      if (!march.tour?.walking && march.tour?.traffic.leaving) traffic.update(march,dt,reduceMotion.matches);
    }
    landingShade.visible = false;
    journey.visible = !!march.tour?.walking;
    markers.group.visible = journey.visible || !!march.tour?.guided;
    if (!journey.visible && march.tour?.guided)
      markers.update(march.tour, march.player, time, reduceMotion.matches);
    if (walking !== journey.visible) {
      walking = journey.visible;
      (walking ? journey : scene).add(turi.group, drone, landingShade);
      for (const actor of castActors) (walking ? streetCast : scene).add(actor.group);
      (walking ? streetCast : scene).add(shadows);
      dynamic?.reset();
    }
    if (arcade) arcade.group.visible = false;
    if (inkArc) inkArc.group.visible = false;
    if (surge) surge.group.visible = false;
    if (obstacles) obstacles.group.visible = false;
    // The third route starts on the bridge but the last scene is at street level.
    const floor = march.stage === 2 ? -.08 : 0;
    if (stage !== march.stage || gallery !== previewTruck || district !== frame) {
      frame = district;
      stage = march.stage;
      gallery = previewTruck;
      displayTrucks = gallery ? previewTrucks(stage) : [];
      galleryTime = gallery === 'patrol' || gallery === 'leak' ? 0 : 1.45;
      if (gallery && !wetView) {
        wetView = createRainStreet();
        street.add(wetView.group);
        // Small groups on the distant sidewalks give the vehicles scale.
        for (const [seed, x, z, yaw] of [
          [22, -6.7, -23, -.6], [12, -6, -24.4, -.3], [16, -5.2, -23.7, -.1],
          [6, -.92, -49.2, .25], [21, .17, -47, 2.8], [15, .93, -48.3, -.32],
          [30, 7.3, -24.2, .6], [17, 8.4, -26, 2.9], [22, 6.6, -23, .2]
        ]) {
          const person = createPerson('marcher', seed);
          person.group.position.set(x, .02, z);
          person.group.rotation.y = yaw;
          wetView.group.add(person.group);
          spectators.push(person);
        }
      }
      if (wetView) wetView.group.visible = !!gallery;
      const route = frame < 0 ? routeFor(stage) : districts[frame];
      street.position.set(route.x, route.y, route.z);
      street.rotation.y = route.yaw;
      scene.visible = !gallery;
      patrol.group.position.set(0,gallery ? 0 : floor,0);
      patrol.group.rotation.y = 0;
      patrol.group.visible = gallery === 'patrol';
      for (const bay of displayTrucks) {
        const truck = fleet[bay.model];
        // Centre the selected vehicle on a clear stretch of the same street.
        if (gallery === 'leak') truck.position.set(bay.model === 'white' ? -3 : 3, 0, -17);
        else if (gallery === 'pair') truck.position.set(bay.model === 'white' ? -2.45 : 2.45, 0, bay.model === 'white' ? -17.5 : -17);
        else truck.position.set(Math.sign(bay.x) * .5, 0, -17);
        truck.visible = gallery === 'pair' || gallery === 'leak' || gallery === bay.model;
      }
      street.updateMatrixWorld(true);
    }
    scene.visible = !gallery && !walking;
    if (gallery) {
      pavement.reset();
      boom.reset();
      gait.reset();
      framing.reset();
      galleryTime += dt;
      if (gallery === 'patrol') patrol.update(reduceMotion.matches ? 4 : galleryTime % 14 - .85, reduceMotion.matches, true);
      else if (gallery === 'leak') previewBreakdown(displayTrucks, galleryTime, reduceMotion.matches);
      else if (!reduceMotion.matches) previewStep(displayTrucks, dt);
      for (const display of displayTrucks) {
        const truck = fleet[display.model];
        const offset = gallery === 'pair' && display.model === 'white' ? -.5 : 0;
        truck.position.z = display.z + offset;
        const angle = gallery === 'leak' ? Math.sign(truck.position.x) * .52 :
          gallery === 'pair' ? .27 : Math.sign(display.x) * .28;
        const turn = 1 - THREE.MathUtils.smoothstep(display.homeZ - display.z, 0, 4);
        truck.rotation.y = Math.PI + angle * turn;
      }
      if (gallery !== 'patrol') fleet.update(galleryTime, reduceMotion.matches, gallery === 'pair', displayTrucks);
      wetView?.update(galleryTime, reduceMotion.matches);
      for (const person of spectators) person.animate(reduceMotion.matches ? 0 : galleryTime, 0, 0);
      const sway = reduceMotion.matches ? 0 : Math.sin(galleryTime * .42) * .07;
      // Street-level view with room for the spray above both cabs and the tabs below.
      const freeHeight = Math.max(.45, 1 - 138 / window.innerHeight);
      if (gallery === 'leak' || gallery === 'patrol') {
        const leak = gallery === 'leak';
        // Limit the camera distance on tall phones so the cars don't disappear
        // in the mist and the near edge of the wet avenue stays out of frame.
        const fov = Math.atan(.345 / camera.aspect) * 2;
        camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(fov), 36, 80);
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const span = Math.max((leak ? 3.6 : 2.58) / (half * freeHeight),
          (leak ? 6.12 : 4.12) / (camera.aspect * half) + (leak ? 1.1 : 1.42));
        focus.set(0, leak ? 1.03 : 1.45, -17);
        const lift = (leak ? 1.7 : .9) * (1 - THREE.MathUtils.smoothstep(camera.aspect, .45, 1.12));
        camera.position.set(span * sway, (leak ? 2.24 : 1.84) + lift, focus.z + span);
      } else if (gallery === 'pair') {
        const fov = Math.atan(.345 / camera.aspect) * 2;
        camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(fov), 27, 80);
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const span = Math.max(15.5, 5.7 / (camera.aspect * half) + 2.5, 10.2 / freeHeight);
        focus.set(.55, 1.4, -17.25);
        camera.position.set(.22 + span * sway * .4, 1.84, focus.z + span);
      } else {
        const { x } = fleet[gallery].position;
        const side = Math.sign(x);
        const angle = -.42 + sway;
        const span = Math.max(13.6, 14.1 / camera.aspect, 10.3 / freeHeight);
        camera.fov = 33;
        focus.set(x + side * 1.25, 1.44, -17.36);
        camera.position.copy(focus);
        camera.position.x += side * span * Math.sin(angle);
        camera.position.y = 1.91;
        camera.position.z += span * Math.cos(angle);
      }
      camera.updateProjectionMatrix();
      camera.position.applyMatrix4(street.matrixWorld);
      camera.lookAt(focus.applyMatrix4(street.matrixWorld));
      camera.updateMatrixWorld();
      view.target.copy(focus);
      view.elapsed = time + galleryTime;
      city.render(null, '', dt, false, view);
      return displayTrucks;
    }
    time += dt;
    const tall = camera.aspect < .9;
    const p = march.player, friend = march.companion;
    const driving = (march.tour?.ride?.active ?? -1) >= 0;
    const travel = gait.sample(march,reduceMotion.matches);
    turi.group.rotation.y += travel.rebase;
    // Both the open streets and each gathering use local metres. Sample
    // once in city space, then apply the same rise to Turi and his view.
    feet.set(p.x, march.tour?.walking ? march.tour.y : 0, p.z).applyMatrix4(street.matrixWorld);
    const rise = session?.mode === 'free' && !intro && !previewRows && !driving
      ? pavement.update(feet.x, feet.y, feet.z, dt) : pavement.reset();
    const viewRise = session?.camera.kind === 'spectator' || session?.camera.kind === 'overview' ? 0 : rise;
    if (session && march.tour?.walking) {
      const t = march.tour, calm = reduceMotion.matches;
      drone.visible = session.mode === 'free';
      if (drone.visible) drawFlyer(march.duel.drone, march.elapsed, calm);
      const first = session.camera.kind === 'first';
      if (!traffic) {
        traffic = createStreetTraffic(police, shadeTemplate);
        street.add(traffic.group);
      }
      traffic.update(march,dt,calm);
      const bag = t.streetKit;
      if (bag?.marks.length) {
        if (!marks) {
          marks = createStreetMarks();
          street.add(marks.mesh);
        }
        marks.update(bag,march.elapsed,calm);
      }
      const closest = neighbours[0];
      patrol.group.visible = !!closest && closest.distance < 58;
      if (patrol.group.visible) {
        patrol.group.position.set(closest.x,closest.y,closest.z);
        patrol.group.rotation.y = closest.yaw;
        patrol.update(closest.patrolAge,calm);
      }
      fleet.white.visible = fleet.black.visible = false;
      festivalGlow.group.visible = false;
      const link = activeRelay && activeRelay.progress>0 ? relayView(activeRelay,march) : null;
      const linking = !!(link?.nearby && link.settled && !link.blocked);
      const carrying = !linking && !t.report?.lens && t.kit && !driving && !march.contact.risk && session.camera.kind !== 'overview' &&
        session.camera.kind !== 'spectator' && !(t.traffic.hit > 0) && !march.stagger;
      turi.group.visible = !first || !!carrying || linking;
      turi.group.position.set(p.x,t.y + rise,p.z);
      const car = t.traffic.car;
      const stamp = car && t.traffic.hit > 0;
      const facing = stamp ? Math.atan2(p.x-car.x,p.z-car.z) : linking && !first ? link!.yaw : session.playerYaw;
      const angle = facing - turi.group.rotation.y;
      if (driving || first) turi.group.rotation.y = facing;
      else turi.group.rotation.y += Math.atan2(Math.sin(angle),Math.cos(angle)) * (1-Math.exp(-14*dt));
      turi.wear(march.equipped);
      const last = bag?.marks.at(-1);
      const markAge = last && !driving && !stamp && !march.contact.risk ? march.elapsed-last.time : Infinity;
      const cheer = last?.kind==='cheer';
      turi.animate(dt,travel.stride,!cheer && markAge<.65,false,
        stamp ? .2+(.52-t.traffic.hit)*1.4 : -1,cheer && markAge<1.5 ? markAge : -1,-1,calm,-1,first,march.contact.risk,-1,false,0,march.feedback,t.care,carrying || linking ? 0 : travel.lean,
        linking ? activeRelay!.progress / relayHoldSeconds : 0);
      if (carrying) {
        // Pose the existing rig, without mutating the inactive encounter.
        carried ??= { ...march.duel.player };
        Object.assign(carried,march.duel.player);
        carried.selected = t.kit;
        carried.facing = -turi.group.rotation.y;
        turi.arcade(carried,calm,0,march.contact);
        arcade ??= createArcadeEffects();
        if (arcade.group.parent !== journey) journey.add(arcade.group);
        arcade.group.position.y = t.y + rise;
        arcade.carry(p,carried,march.duel.pebbles,calm,turi.carryOffset);
      } else turi.arcade(march.duel.player,calm,0,march.contact);
      markers.update(t, p, time, calm);
      const eye = driving && t.ride?.rear ? {...session.camera,yaw:session.camera.yaw+Math.PI} : session.camera;
      positionCamera(eye, camera, focus, p, car ? [car] : []);
      framing.apply(march,camera,focus,false,calm);
      boom.place(march,camera.position,focus,dt,false,calm);
      const lift = t.y + viewRise - (driving && first ? .52 : 0);
      camera.position.y += lift;
      focus.y += lift;
      camera.updateProjectionMatrix();
      nearbyFleet.update(neighbours,camera.position,march.elapsed,calm,true);
      dynamic ??= createDynamicCast(streetCast,marchers,unit.officers,turi.rescue.sockets);
      dynamic.draw(march,camera,dt,0,calm,focus,neighbours,true);
      let castCount = 0;
      if (turi.group.visible && !driving) {
        shadows.setMatrixAt(castCount++, matrix.makeScale(.57, 1, .74)
          .setPosition(p.x + .05, turi.group.position.y + .03, p.z + .09));
      }
      const shadowY = (neighbours[0]?.y ?? 0) + .03;
      for (const person of castActors) {
        if (person.group.visible) {
          const {x,z} = person.group.position;
          shadows.setMatrixAt(castCount++,matrix.makeScale(.57,1,.74).setPosition(x,shadowY,z));
        }
      }
      for (const person of dynamic.shadows) {
        shadows.setMatrixAt(castCount++,matrix.makeScale(.52,1,.64).setPosition(person.x,shadowY,person.z));
      }
      shadows.count = castCount;
      shadows.instanceMatrix.needsUpdate = true;
      camera.position.applyMatrix4(street.matrixWorld);
      camera.lookAt(focus.applyMatrix4(street.matrixWorld));
      camera.updateMatrixWorld();
      turi.group.getWorldPosition(view.target);
      view.elapsed = time;
      ambient.update(t,view.target,dt,time);
      if (t.care) aidPost.update(view.target,time,calm,t.care.treatment>0);
      city.render(null,'',dt,false,view);
      return;
    }
    const contact = march.contact;
    const ending = contact.surrenderTime > 0;
    const civic = previewRows ? null : march.civic;
    const escort = !!p.custodyPose || !!session?.inCustody;
    const play = !intro && !previewRows && !civic && !ending && !escort;
    const duel = march.duel;
    const star = play ? starGesture(duel.light,-1) : 0;
    const rescue=activeField?.player.rescue;
    const carriedByCrew=rescue==='loading' && medical?.patient===-1 && medical.cot.carrying;
    const equipped = play && !rescue && !!duel.player.selected && session?.camera.kind !== 'spectator' && session?.camera.kind !== 'overview';
    const eyeView = equipped && (session ? session.camera.kind === 'first' : march.view.enabled);
    if (civic && !avenue) {
      avenue = createCivicScene(crowd);
      scene.add(avenue.group);
    }
    if (avenue) {
      avenue.group.visible = !!civic;
      if (civic) avenue.update(civic, march.elapsed, reduceMotion.matches);
    }
    const speed = Math.hypot(p.vx, p.vz);
    const stride = Math.min(1, speed / 4);
    turi.group.position.set(p.x, escort ? p.custodyPose?.rise ?? 0 : rise, p.z);
    const action = march.art;
    const tossAge = action && action.kind !== 'fireworks' ? action.age : session?.item.poseAge ?? -1;
    const exhibit = action && isPrint(action.kind) ? action : null;
    const showAge = action?.kind === 'fireworks' ? action.age : -1;
    const lens = march.view;
    const liveArt = !!session && !rescue && (!!action || neonActive(march.neon) || march.cheer.age >= 0);
    const first = !intro && !previewRows && (session ? liveArt && session.camera.kind === 'first'
      : lens.enabled && !!displayKind(march));
    // In the mural mission the panel belongs to the objective. Looking
    // around it can never move the assigned panel.
    const panel = civic?.printAt;
    const yaw = session ? session.camera.yaw :
      first ? lens.yaw + (panel ? Math.atan2(panel.x - p.x, p.z - panel.z) : 0) : 0;
    const right = Math.sin(yaw), ahead = Math.cos(yaw);
    const clash = march.clash;
    const rushing = clash.active && clash.call > 0;
    const answered = rushing && !reduceMotion.matches ? Math.sin(Math.PI * clash.call / .58) : 0;
    const recoil = clash.active && !reduceMotion.matches ? Math.sin(Math.PI * clash.counter / .58) : 0;
    const cheerAge = march.cheer.age;
    const cheer = ending || cheerAge >= 0 || march.chanting || rushing || march.outcome === 'win' || (showAge > .2 && showAge < artDuration('fireworks') - .5)
      || neonActive(march.neon);
    // Keep the original heading as the feet leave the ground.
    const age = march.slip.age;
    const slipView = !reduceMotion.matches && age >= 0
      ? THREE.MathUtils.smoothstep(age, 0, .43) * (1 - THREE.MathUtils.smoothstep(age, .63, slipDuration))
      : 0;
    const angle = session ? session.playerYaw : march.slip.age >= 0 ? turi.group.rotation.y
      : showAge >= 0 ? 0
      : stride > .1 && !(tossAge >= 0 && tossAge < .72) ? Math.atan2(-p.vx, -p.vz) : 0;
    const turn = angle - turi.group.rotation.y;
    if (escort) turi.group.rotation.y = angle;
    else if (equipped) turi.group.rotation.y = -duel.player.facing;
    else if (first || liveArt || star) turi.group.rotation.y = -yaw;
    else if (intro) turi.group.rotation.y = Math.PI - (tall ? .12 : .38);
    else turi.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-16 * dt));
    const brace = session?.guard || session && session.pushTime > .25;
    const hit = session && session.impact > 1.18;
    turi.wear(march.equipped,!!(activeField?.player.eyeSting && activeField.player.help));
    turi.animate(dt, escort ? 0 : march.tour ? travel.stride : Math.min(1, speed / 7.6), !escort && cheer && showAge < 0, intro, tossAge, cheerAge, showAge, reduceMotion.matches,
      first ? -1 : march.slip.age, first || !!eyeView, escort ? 0 : brace ? .56 : hit ? .52 : contact.risk,
      -1,false,0, play && !equipped && !star && !duel.player.fall && !duel.player.reaction && !session?.item.carried
        ? march.feedback : undefined, march.tour?.care, equipped || brace || star ? 0 : travel.lean, 0,
      session?.calling && !equipped && !star && !session.item.carried ? session.progress : -1);
    if (carriedByCrew && medical) {
      // Use Turi's idle skeleton on the moving stretcher. The seated
      // contact pose would fold his knees through the mattress.
      const c=medical.cot;
      turi.group.rotation.set(Math.PI/2,c.yaw+Math.PI,0,'YXZ');
      turi.group.position.set(c.x+.86*Math.sin(c.yaw),c.y+.135,c.z+.86*Math.cos(c.yaw));
      turi.restOnCot();
      onStretcher=true;
    } else if (play || escort) turi.arcade(duel.player, reduceMotion.matches, star, march.contact, p.custodyPose);
    if (tossAge >= 0 || session?.item.carried) scene.worldToLocal(turi.handPosition(palm));
    if (session) {
      if (!props) {
        props = createInteractionProps();
        scene.add(props.group);
      }
      props.update(session.item, propFrame(march), reduceMotion.matches, session.camera.kind === 'first' ? undefined : palm, !free);
    }
    if (first && action && tossAge >= 0) {
      // Seat the rounded produce above the palm, clear of the thumb.
      if (action?.kind === 'egg' || action?.kind === 'tomato') {
        const inset = action.kind === 'egg' ? .055 : .04;
        palm.x -= ahead * inset + right * .018;
        palm.z -= right * inset - ahead * .018;
        palm.y += .042;
      }
    }
    if (framedPrint !== action) {
      framedPrint = action;
      placed = false;
      art.group.position.set(0,0,0);
      art.group.rotation.y = 0;
    }
    if (action && tossAge >= 0 && (first || session) && !placed) {
      // Live views can face any street. Seat the card in front of the
      // performer, then leave its print fixed as the player turns or walks.
      if (session) {
        livePrintTile(tile, p, yaw, first, march.trucks);
        art.group.position.set(p.x,0,p.z);
        art.group.rotation.y = -yaw;
        paving.set(tile.x,0,tile.z);
        art.group.worldToLocal(scene.localToWorld(paving));
        tile.x = paving.x;
        tile.z = paving.z;
        art.group.worldToLocal(scene.localToWorld(palm));
      } else {
        const span = exhibit ? 1.45 : 2.2;
        tile.x = p.x + right * span;
        tile.z = p.z - ahead * span;
        keepInLane(tile, stage, march.trucks);
      }
      placed = action.age >= releaseTime;
    }
    art.update(action, palm, reduceMotion.matches, panel ?? (first || session ? tile : undefined), first, lens.surface);
    fireworks.update(showAge, reduceMotion.matches, lens.blooms);
    // Without the camera move, frame a smaller display just below the HUD.
    const calm = reduceMotion.matches;
    festivalGlow.update(showAge, calm, showAge > 0 ? turi.group.worldToLocal(turi.festivalPosition(palm)) : undefined, first);
    // Live mode keeps its user-controlled camera. Fit the nine flowers
    // below the top edge of the normal follow view without a camera cut.
    fireworks.group.scale.setScalar(session && !first ? .55 : calm && !first ? .7 : 1);
    fireworks.group.position.set(p.x, first ? -1.9 : session ? -.84 : calm ? -.48 : -1.2,
      p.z - (!session && calm && !first ? 5 : 0));
    neon.group.position.copy(turi.group.position);
    neon.group.rotation.set(0, -yaw, 0, 'YXZ');
    if (session && first) {
      // Clear the eye position in first person.
      neon.group.position.x += right * 4.8;
      neon.group.position.z -= ahead * 4.8;
    }
    neon.update(march.neon.age, reduceMotion.matches, tall);
    const partner = partners[stage === 1 ? 0 : 1];
    crowdWater.beginFrame(march, turi.group);
    for (const person of partners) person.group.visible = !!friend && person === partner && !intro;
    if (friend) {
      partner.group.position.set(friend.x, 0, friend.z);
      partner.group.rotation.y = Math.atan2(friend.x - p.x, friend.z - p.z);
      crowdWater.react(partner.group, calm);
      partner.animate(time, friend.moving ? 1 : 0, 0);
    }
    patrol.group.position.set(0,floor,0);
    patrol.group.rotation.y = 0;
    patrol.group.visible = !civic && (!!previewRows || !!march.tour?.life || p.z < -16);
    if (patrol.group.visible) patrol.update(previewRows ? -1 : march.patrolAge, calm);
    if (civic) fleet.white.visible = fleet.black.visible = false;
    else fleet.update(time, calm, false, march.trucks, atmosphere.presentation?.night, !previewRows,
      session?.field ? march.hazards.find(h=>h.type==='water' && h.age<0)?.source : undefined, march.hazards);
    marcherHalo.visible = false;
    if (!session) marchers.forEach(({ group, animate, arcade: pose }, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const follower = contact.followers[i];
      const story = !intro && !civic;
      const risk = !story ? 0 : follower.held ? 1 : i === contact.marcherIndex ? contact.marcherRisk : 0;
      const offset = (intro ? 1.55 : 2.25) + row % 3 * 1.6 + .22 * Math.sin(time + i);
      const lane = p.x + (intro ? -side : side) * offset;
      group.visible = story ? follower.visible : intro || (i < 6 && lane > -4.6 && lane < 3.3);
      group.position.x = story ? follower.x : lane;
      group.position.z = story ? follower.z : p.z + (intro ? -1.4 - row * 1.6 : 1.5 + row * .87);
      const stepAside = crowdWater.react(group, calm);
      group.rotation.y = story ? (follower.duel?.action ? -follower.duel.facing : follower.yaw) : 0;
      if (story && !calm) {
        group.rotation.x -= follower.lean;
        group.rotation.z += follower.tilt;
      }
      group.position.x += stepAside * (1 - risk);
      keepInLane(group.position, stage, march.trucks);
      if (risk > 0 && group.visible) {
        marcherHalo.visible = true;
        marcherHalo.position.set(group.position.x, .09, group.position.z);
        marcherHalo.material.color.setHex(risk > .3 ? 0xff3c42 : 0xffa634);
        if (!calm) group.rotation.x += .19 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(risk, .3, .78));
      }
      animate(time, Math.max(story ? follower.stride : stride, Math.abs(stepAside) * .55, answered, recoil) * (1 - risk),
        cheer || intro ? 1 : story ? follower.rally : .16, cheerAge, risk, posing(follower.duel));
      if (story && play) pose(follower.duel, calm);
    });
    bystanders.forEach((row, i) => row.forEach(({ group, animate }, j) => {
      const stop = march.chapter.stops[i];
      const rescue = stop?.kind === 'rescue';
      const middle = stop?.kind === 'broadcast' ? 3 : 1;
      group.visible = !session && !ending && !civic && !!stop && i >= march.index && (j === middle || (!rescue && (j === 0 || j === 2)));
      if (!group.visible) return;
      const offset = j === middle ? 0 : j - 1;
      group.position.set(stop.x + offset * 1.7, 0, rescue ? stop.z : stop.z - (offset ? 2.3 : 3.3));
      if (j === 3) group.rotation.y = Math.PI;
      const stepAside = crowdWater.react(group, calm);
      group.position.x += stepAside;
      keepInLane(group.position, stage, march.trucks);
      animate(time, Math.abs(stepAside) * .64, march.index === i ? .9 : .1);
    }));
    turi.group.visible = rescue!=='aboard' && !session?.inCustody && !previewRows &&
      (!!rescue || eyeView || first || session?.camera.kind !== 'first');
    if (previewRows) for (const actor of people) actor.group.visible = false;
    const halfWidth = unit.draw(march, dt, previewRows, people, floor, calm);
    breeze.visible = !previewRows && !eyeView && session?.camera.kind !== 'first';
    drone.visible = !previewRows && !civic && !ending;
    if (session?.mode === 'free') {
      drawFlyer(duel.drone, march.elapsed, calm);
    } else {
      const overhead = march.hazards.find(h => h.type === 'drone');
      const follow = 1 - Math.exp(-dt * (overhead ? 3 : 1.6));
      drone.position.x += ((overhead?.x ?? 6 * Math.sin(time * .47)) - drone.position.x) * follow;
      drone.position.z += ((overhead?.z ?? p.z - 16) - drone.position.z) * follow;
      drone.position.y = 5.1 + .28 * Math.sin(time * 2);
      drone.rotation.set(0, time * .56, calm ? 0 : .12 * Math.sin(time * 3));
      drone.spin(calm ? 0 : time * 20.16);
    }
    hazards.forEach((area, i) => area.update(march.hazards[i], time, reduceMotion.matches, free));
    ripples.update(march.slip, reduceMotion.matches);
    stepSpray.group.position.copy(turi.group.position);
    stepSpray.update(march.slip.age, reduceMotion.matches);
    const { target, near, stop, waiting } = goal(march);
    const tint = waiting ? 0x66dfff : near || stop.kind === 'deliver' ? mint : gold;
    rallyRings(session, tint, civic ? civicRadius : radius);
    beacon.material.color.setHex(tint);
    guide.material.color.setHex(tint);
    const resolved = !!(march.tour && march.tour.contest?.zones[march.tour.district].owner);
    destination.visible = !intro && !previewRows && !first && !ending && !resolved;
    destination.position.set(target.x, 0, target.z);
    beacon.visible = !near && session?.camera.kind !== 'overview';
    beacon.position.y = 2.95 + (calm ? 0 : Math.sin(time * 3) * .09);
    beacon.rotation.y = -yaw;
    halo.visible = !free && (!session || contact.risk > 0 || cheerAge >= 0) && session?.camera.kind !== 'first' && !intro && !previewRows && !first && !ending && slipView < .3;
    halo.material.color.setHex(contact.risk >= .3 ? 0xff3446 : contact.risk ? 0xff8a32 : gold);
    halo.position.set(p.x, .055, p.z);
    halo.scale.setScalar(.61 + (reduceMotion.matches ? 0 : cheerPulse(cheerAge) * .28));
    guide.visible = !march.tour?.guided && destination.visible && !near && slipView < .3;
    const d = Math.max(.1, distance(p, target));
    guide.position.set(p.x + (target.x - p.x) / d * 2.45, .19, p.z + (target.z - p.z) / d * 2.45);
    guide.rotation.y = Math.atan2(p.x - target.x, p.z - target.z);
    // Keep a nearby floating collectible from obscuring the prop in midair.
    const inFlight = THREE.MathUtils.smoothstep(tossAge, .24, .5) *
      (1 - THREE.MathUtils.smoothstep(tossAge, .93, 1.2));
    const showClose = ending || first || (showAge > .12 && showAge < artDuration('fireworks') - .5 && !calm);
    if (!showClose) profileSide = p.x > 3.7 ? -1 : 1;
    if (civic || session) for (const print of posters) print.visible = false;
    march.pickups.forEach((item, i) => {
      const print = posters[item.type];
      print.visible = !intro && !previewRows && !item.taken && slipView < .3 && !showClose;
      if (!print.visible) return;
      const behindProp = Math.abs(item.x - p.x - .7) < 1.5 && Math.abs(item.z - p.z + 5) < 4;
      // Keep the two street sculptures grounded. Hide a nearby pickup while
      // the same section of paving is being used for a temporary exhibit.
      if (exhibit && distance(item, art.displayPosition) < 3.5) {
        print.visible = false;
        return;
      }
      if (print instanceof THREE.Group) {
        print.position.set(item.x, .055, item.z);
        print.rotation.y = reduceMotion.matches ? 0 : Math.sin(time * .8 + i) * .38;
        if (print === souvenirStand) souvenir.position.y = .91 + (calm ? 0 : .063 * Math.sin(time * 2.5));
        if (behindProp && inFlight > .5) print.visible = false;
        return;
      }
      print.material.opacity = behindProp ? 1 - .9 * inFlight : 1;
      print.position.set(item.x, 1.2 + .16 * Math.sin(time * 3 + i), item.z);
      print.material.rotation = Math.sin(time * 2 + i) * .13;
    });
    breeze.count = intro || cheer || march.pulse > 0 ? 190 : 52;
    for (let i = 0; i < breeze.count; i++) {
      scrap.position.set((i * 11.37 % 24) - 12 + Math.sin(i + time), 10 - (i * .79 + time * 1.62) % 10, p.z - i * 3.1 % 35);
      scrap.rotation.set(time + i, time * 3, i + time * 1.75);
      scrap.updateMatrix();
      breeze.setMatrixAt(i, scrap.matrix);
    }
    breeze.instanceMatrix.needsUpdate = true;

    // Open on a side view of the hand-held light, then return to the skyline.
    clashView = calm || intro || previewRows || civic ? 0 : THREE.MathUtils.damp(clashView, clash.active || ending ? 1 : 0, 7, dt);
    const sky = reduceMotion.matches ? 0 : THREE.MathUtils.smoothstep(showAge, 0, .6) *
      THREE.MathUtils.smoothstep(artDuration('fireworks') - showAge, 0, .65);
    // Ease into a closer three-quarter view for the small handheld props.
    const close = reduceMotion.matches ? 0 : THREE.MathUtils.smoothstep(tossAge, 0, .52) *
      THREE.MathUtils.smoothstep(artDuration(exhibit?.kind ?? 'egg') - tossAge, 0, .77);
    // Move in only while Turi stands still. Walking or a nearby warning
    // immediately starts easing back to the normal follow camera.
    if (session || !exhibit || reduceMotion.matches || intro) exhibitView = 0;
    else {
      const clear = !march.hazards.some(h => distance(p, h) < 8);
      const still = clear && speed < .3 && distance(p, art.displayPosition) < 5;
      const targetView = still ? THREE.MathUtils.smoothstep(tossAge, paintTime - .35, paintTime + .55) : 0;
      exhibitView = THREE.MathUtils.damp(exhibitView, targetView, 9, dt);
    }
    const detail = exhibit ? exhibitView * THREE.MathUtils.smoothstep(artDuration(exhibit.kind) - tossAge, 0, .85) : 0;
    // Include the first row of marchers while the group celebrates.
    const chorus = reduceMotion.matches ? 0 : THREE.MathUtils.smoothstep(cheerAge, 0, .5) *
      (1 - THREE.MathUtils.smoothstep(cheerAge, 1.6, cheerDuration));
    camera.fov = previewRows ? 39 : intro ? 49 : (tall ? 65 : 58) + sky * 6 - close * 5 - detail * 10 + chorus * 4;
    if (equipped || session) {
      if (equipped) {
        const lens = arcadeCamera(march);
        const {eye, back, center} = lens;
        const shake = !calm && duel.shake ? Math.sin(march.elapsed*49)*.038*duel.player.reaction : 0;
        const bob = !calm && duel.bob ? Math.sin(march.elapsed*11)*.022*stride : 0;
        const zoom = session?.camera.zoom ?? 1;
        const fov = eyeView ? tall ? 94 : 76 : tall ? 65 : 56;
        camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))/(eyeView ? zoom : 1)));
        // A raised shoulder view keeps the centre clear of Turi's head.
        // Focus remains on the same line as the actual tag in either view.
        camera.position.set(back.x+shake,back.y+bob+floor,back.z);
        if (eyeView) focus.set(eye.x+lens.x,eye.y+lens.y+floor,eye.z+lens.z);
        else focus.set(center.x,center.y+floor,center.z);
      } else if (session) positionCamera(session.camera, camera, focus, p, march.trucks);
      if (rescue && medical && session && session.camera.kind!=='spectator' && session.camera.kind!=='overview') {
        // A temporary view keeps the volunteer and the loading doors in
        // shot, even when the saved player camera is in first person.
        const service=medical.patient===-1 && medical.phase!=='idle';
        const handover=service ? THREE.MathUtils.smoothstep(medical.age,1.85,4.7) : 0;
        const side=p.x>0 ? -1 : 1;
        const x=THREE.MathUtils.lerp(p.x,medical.x,handover);
        const z=THREE.MathUtils.lerp(p.z,medical.z-medical.direction*2,handover);
        const widening=service ? THREE.MathUtils.smoothstep(medical.age,0,1.65) : 0;
        camera.fov=tall ? 66 : 54;
        camera.position.set(x+side*(tall ? 4.65 : 3.65)*(1+widening*.41),2.38+widening,
          z-(service ? medical.direction : 1)*(1.1+1.55*widening));
        focus.set(x,.75+.32*handover,z);
        if (!handover) boom.place(march,camera.position,focus,dt,false,calm);
      } else if (escort) {
        // Keep both walkers framed, then hold the eye outside the door.
        // A camera pivot inside the van would collapse the ordinary boom.
        const bay=custodyBayFor(duel.van?.district);
        const side=-Math.sign(bay.x);
        const reach=Math.hypot(p.x-bay.x,p.z-bay.z);
        const x=bay.x+side*Math.max(1.3,side*(p.x-bay.x));
        const blend=calm ? 1 : session?.escortBlend ?? 1;
        const angle=THREE.MathUtils.lerp(session?.escortAngle ?? 0,-.51,blend);
        const radius=THREE.MathUtils.lerp(tall ? 3.25 : 2.68,tall ? 4.75 : 4.25,blend);
        camera.position.set(x+side*radius*Math.cos(angle),1.67+.68*blend,
          p.z+side*radius*Math.sin(angle)-.24*blend);
        focus.set(x+.1*side*(1-blend),.98+.1*blend,p.z-.24*side);
        if (reach>3.6) boom.place(march,camera.position,focus,dt,false,calm);
      } else {
        framing.apply(march,camera,focus,equipped,calm);
        boom.place(march,camera.position,focus,dt,equipped,calm);
      }
      if (session) {
        camera.position.y += viewRise;
        focus.y += viewRise;
        if (session.mode === 'free') nearbyFleet.update(neighbours,camera.position,march.elapsed,calm,false,district);
        dynamic ??= createDynamicCast(streetCast, marchers, unit.officers,turi.rescue.sockets);
        dynamic.draw(march, camera, dt, floor, calm, focus, neighbours);
      }
    } else if (first) {
      // Stable eye height for both Turi rigs. Keep the horizon level and
      // let the player pan independently of walking and rally controls.
      const inspect = exhibit && !calm ? THREE.MathUtils.smoothstep(tossAge, .78, 1.6) *
        (1 - THREE.MathUtils.smoothstep(speed, .3, 3.2)) *
        (1 - THREE.MathUtils.smoothstep(distance(p, art.displayPosition), 1.75, 2.3)) : 0;
      const follow = calm ? 0 : THREE.MathUtils.smoothstep(tossAge, .42, 1.15);
      const down = Math.atan2(exhibit?.kind === 'flame' ? 1.16 : 1.44, Math.max(.7, distance(p, art.displayPosition)));
      const base = showAge >= 0 ? .015
        : calm ? (exhibit ? -.55 : -.38) : THREE.MathUtils.lerp(-.28, -down, follow);
      const pitch = THREE.MathUtils.clamp(base + lens.pitch, -1.32, 1.18);
      camera.fov = THREE.MathUtils.lerp(tall ? 91 : 78, exhibit?.kind === 'stone' ? (tall ? 41 : 32) : 49, inspect);
      camera.position.set(p.x + right * .065, 1.605, p.z - ahead * .065);
      focus.set(p.x + right, 1.605 + Math.tan(pitch) * .935, p.z - ahead);
      // Confetti and a nearby spectator should not cover the lens.
      breeze.visible = false;
      for (const { group } of people) {
        if (group.visible && distance(group.position, p) < 1.12) group.visible = false;
      }
    } else if (previewRows) {
      // Keep every member in frame, including the expansion between layouts.
      const fit = halfWidth * 1.16 / (camera.aspect * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      const span = Math.max(9, fit);
      const height = span * (tall ? .42 : .36);
      const sway = reduceMotion.matches ? 0 : Math.sin(time * .32) * .075;
      camera.position.set(span * sway, height + 1.4, assemblyZ + span);
      focus.set(0, .86, assemblyZ - .76);
    } else if (intro) {
      const offset = tall ? 0 : -1.38;
      camera.position.set(offset + Math.sin(time * .24) * .45, tall ? 1.85 : 1.45, tall ? 4.8 : 3.65);
      focus.set(offset, tall ? -1.2 : .96, -4);
    } else if (civic) {
      // Frame the meetings and the two festival gates on opposite sides of
      // the avenue. Blend by position so a new objective never cuts the shot.
      const meetings = THREE.MathUtils.smoothstep(-p.z, 8, 16) *
        (1 - THREE.MathUtils.smoothstep(-p.z, 49, 58));
      const offset = THREE.MathUtils.lerp(2.85, -3.12, meetings);
      const tile = civic.printAt;
      const printView = tile ? close * (1 - THREE.MathUtils.smoothstep(distance(p, tile), 6.1, 8.1)) : 0;
      // Look past Turi's shoulder to keep the ink and flour visible on phones.
      camera.position.set(p.x + printView * 1.8, 4.45 - printView * .46, p.z + (tall ? 9.3 : 7.6) - printView * 3.5);
      focus.set(p.x + offset * (tall ? 1 : .62) * (1 - printView), 1.48 - printView * .86, p.z - 5 + printView * 2.2);
      if (tile) focus.x = THREE.MathUtils.lerp(focus.x, tile.x, printView * .8);
    } else {
      const zoom = tall ? 1.17 : 1;
      camera.position.set(p.x * .89 + close * (tall ? .95 : 1.75), (5.5 - sky * 1.7) * zoom - close * 2.55,
        p.z + (7.3 - sky * 1.4) * zoom - close * 3.35);
      // Ease the view towards the street centre when a roof would hide Turi.
      for (const bay of march.trucks) {
        if (bay.state === 'refill' || bay.offStreet) continue;
        const past = bay.z - p.z;
        const near = 1 - THREE.MathUtils.smoothstep(Math.abs(bay.x - p.x), 1, 4.8);
        const blend = THREE.MathUtils.smoothstep(past, -1, 4) * (1 - THREE.MathUtils.smoothstep(past, 9, 14));
        camera.position.x -= Math.sign(bay.x) * near * blend * 3.9;
      }
      focus.set(p.x * .89 + close * .36, 2 - close * .78, p.z - 5 + close * 2.85 + chorus * 3.7);
      const streetView = clashView * (1 - sky) * (1 - close);
      camera.position.lerp(closeup.set(p.x + .45, tall ? 3.25 : 2.85, p.z + (tall ? 6.9 : 5.5)), streetView);
      focus.lerp(closeup.set(p.x * .79, 1.05, p.z - 3.35), streetView);
      // While Turi rests after a push, include the stopped truck in the
      // same shot. Never swing back to a vehicle the march has passed.
      const stopped = march.trucks.find(t => t.state === 'draining' && t.drainAge < 3.6);
      if (!stopped || calm) truckView = 0;
      else {
        const reveal = THREE.MathUtils.smoothstep(stopped.drainAge, 0, .84) *
          (1 - THREE.MathUtils.smoothstep(stopped.drainAge, 2, 3.53)) *
          THREE.MathUtils.smoothstep(p.z - stopped.z, -1.8, 1.4) *
          (1 - THREE.MathUtils.smoothstep(distance(p, stopped), 13, 21));
        const clear = speed < .3 && !march.hazards.some(h => distance(p,h) < 8);
        truckView = THREE.MathUtils.damp(truckView, clear ? reveal : 0, 7, dt);
        const share = truckView * (1 - close) * (1 - sky) * (1 - streetView) * (1 - chorus);
        if (share > .001) {
          const dx = stopped.x - p.x;
          const turn = tall ? Math.atan2(dx, Math.max(2, p.z - stopped.z)) * .7 : 0;
          camera.position.lerp(closeup.set(p.x - 9 * Math.sin(turn), tall ? 4.9 : 3.45,
            p.z + 9 * Math.cos(turn)), share);
          focus.lerp(closeup.set(p.x + .46 * dx, 1.15, p.z - (tall ? 1.5 : 3.45)), share);
        }
      }
      if (sky > 0) {
        const profile = THREE.MathUtils.smoothstep(showAge, .12, .85)
          * (1 - THREE.MathUtils.smoothstep(showAge, 1.89, 3.12));
        // See the length of the light and the hands from the side while
        // keeping the camera on the inside of the street near parked vehicles.
        const offset = profileSide * (tall ? 3.42 : 2.21);
        camera.position.lerp(closeup.set(p.x + offset, 1.17, p.z - offset * .56), profile);
        focus.lerp(closeup.set(p.x - .25, 1.08, p.z - .39), profile);
      }
      if (detail > 0) {
        const { x, y, z } = art.displayPosition;
        const stone = exhibit?.kind === 'stone';
        // Keep the camera on the inside of the street beside parked vehicles.
        const sweep = THREE.MathUtils.smoothstep(tossAge, 1.08, 2.9);
        const offset = (x > 4 ? -1 : 1) * (.67 - .84 * sweep);
        closeup.set(x + offset * (stone ? .42 : 1), y + (stone ? .52 : 1), z + (tall ? 2.65 : 1.96) * (stone ? .47 : 1));
        camera.position.lerp(closeup, detail);
        focus.lerp(closeup.set(x, y + (stone ? .08 : .42), z), detail);
      }
      if (slipView > 0) {
        const side = march.slip.x > 0 ? -1 : 1;
        camera.position.lerp(closeup.set(p.x + side * (tall ? 5.3 : 3.55), 1.12, p.z - .77), slipView);
        focus.lerp(closeup.set(p.x, 1.02, p.z), slipView);
      }
      const encounter = calm || action || slipView ? 0 : THREE.MathUtils.smoothstep(
        Math.max(contact.risk, contact.marcherRisk), 0, .26);
      if (encounter > 0) {
        // Keep the affected marcher and the front row in the same shot.
        const lead = contact.marcherIndex >= 0 && !contact.risk ? contact.followers[contact.marcherIndex] : p;
        const centre = (p.x + lead.x) / 2;
        camera.position.lerp(closeup.set(centre + (centre > 3 ? -1.4 : 1.4), 2.65, p.z + (tall ? 5 : 4.1)), encounter);
        focus.lerp(closeup.set(centre, 1.05, p.z - .85), encounter);
      }
      if (slipView > 0 || sky > 0 || streetView > .1 || encounter > 0) {
        // Exclude only bystanders crossing the view as we pass the first row.
        const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
        const span = Math.hypot(dx, dz);
        for (const {group} of people) {
          const x = group.position.x - p.x, z = group.position.z - p.z;
          const depth = (dx * x + dz * z) / span;
          if (depth > 0 && depth < span + .6 && Math.abs(dx * z - dz * x) < 1.3 * span) {
            group.visible = false;
          }
        }
      }
    }
    if (ending) {
      // Rise over the march, then settle on the open hands. A static cut
      // keeps the same finish visible when reduced motion is requested.
      const blend = calm ? 1 : THREE.MathUtils.smoothstep(contact.surrenderTime, 0, 1.58);
      // Allow room for both outstretched arms and the outside pair in
      // landscape. Portrait focuses on the leading pair and the city above.
      const fov = tall ? 52 : 44;
      const halfWidth = tall ? 2.34 : 5.14;
      const depth = 2.1 + Math.max(6.2, halfWidth / (camera.aspect * Math.tan(fov * Math.PI / 360)));
      camera.position.lerp(closeup.set(.12, 2.7, contact.line + depth), blend);
      if (!calm) camera.position.y += 1.55 * Math.sin(Math.PI * blend);
      focus.lerp(closeup.set(0, .97, contact.line), blend);
      camera.fov = THREE.MathUtils.lerp(camera.fov, fov, blend);
      if (blend > .52) {
        for (const {group} of people) group.visible = false;
        turi.group.visible = false;
      }
    }
    camera.updateProjectionMatrix();
    if (play && (obstacles || duel.obstacles.length)) {
      if (!obstacles) {
        obstacles = createStreetObstaclesView();
        scene.add(obstacles.group);
      }
      obstacles.group.position.y = floor;
      obstacles.update(march,calm);
    }
    if (play && (equipped || duel.engaged || duel.walls.length > 0)) {
      arcade ??= createArcadeEffects();
      if (arcade.group.parent !== scene) scene.add(arcade.group);
      arcade.group.position.y = floor;
      arcade.update(march, calm,turi.carryOffset);
      if (duel.player.selected === 'ink') {
        if (!inkArc) {
          inkArc = createInkArc();
          scene.add(inkArc.group);
        }
        inkArc.group.position.y = floor;
        inkArc.update(march,calm,turi.carryOffset);
      }
      if (surge || duel.engaged || duel.player.selected === 'nova' || duel.player.selected === 'flare') {
        if (!surge) {
          surge = createSurgeFX();
          scene.add(surge.group);
        }
        surge.group.position.y = floor;
        surge.update(march,calm,turi.carryOffset);
      }
    }
    crowdWater.finish(calm, session ? dynamic?.wet : undefined);
    let count = 0;
    for (const { group } of characters) {
      if (!group.visible) continue;
      const { x, z } = group.position;
      shadows.setMatrixAt(count++, matrix.makeScale(.57, 1, .74).setPosition(x + .05, group.position.y + .03, z + .09));
    }
    if (session && dynamic) {
      for (const person of dynamic.shadows) {
        shadows.setMatrixAt(count++, matrix.makeScale(.52, 1, .64).setPosition(person.x, floor + .03, person.z));
      }
    }
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
    if (session) support.update(march, calm, camera.position);
    camera.position.applyMatrix4(scene.matrixWorld);
    camera.lookAt(focus.applyMatrix4(scene.matrixWorld));
    camera.updateMatrixWorld();
    if (march.tour?.supplies && !intro && !previewRows) supplies.update(march);
    displayGear(march, time, calm, intro || !!previewRows || !!civic || slipView > .3 || ending ||
      (!session && showClose), tall, first || eyeView, camera);
    displayMist(march, calm, intro || !!previewRows || !!previewTruck);
    if (previewRows || session?.camera.kind === 'spectator') view.target.copy(focus);
    else turi.group.getWorldPosition(view.target);
    view.elapsed = time;
    if (march.tour && !intro && !previewRows) ambient.update(march.tour,view.target,dt,time);
    if (march.tour?.care && !intro && !previewRows && !previewTruck)
      aidPost.update(view.target,time,calm,march.tour.care.treatment>0);
    city.render(null, '', dt, false, view);
  }

  function dispose() {
    street.removeFromParent();
    souvenir.removeFromParent();
    for (const model of Object.values(turi.displayModels)) model.removeFromParent();
    arcade?.dispose();
    surge?.dispose();
    inkArc?.dispose();
    obstacles?.dispose();
    supplies.dispose();
    relayMarkers?.dispose();
    nearbyFleet.dispose();
    press?.dispose();
    dynamic?.dispose();
    marks?.dispose();
    traffic?.dispose();
    ambulance.dispose();
    aidPost.dispose();
    rails?.dispose();
    frontage?.dispose();
    parks?.dispose();
    ambient.dispose();
    props?.dispose();
    atmosphere.dispose();
    festivalGlow.dispose();
    karts.dispose();
    turi.dispose();
    police.dispose();
    fireworks.dispose();
    for (const hazard of hazards) hazard.dispose();
    fleet.dispose();
    patrol.dispose();
    neon.dispose();
    support.dispose();
    fallen.dispose();
    crowd.dispose();
    disposeVisuals(street);
    city.destroy();
  }
  return { draw, dispose };
}

function disposeVisuals(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  const maps = new Set<THREE.Texture>();
  root.traverse(obj => {
    if (obj instanceof THREE.SkinnedMesh) obj.skeleton.dispose();
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      obj.geometry.dispose();
      for (const mat of [obj.material].flat()) materials.add(mat);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) maps.add(value);
    material.dispose();
  }
  maps.forEach(map => map.dispose());
}

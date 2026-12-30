import * as THREE from 'three';
import { extinguisherGrip } from './fireKit.mjs';
import { escortBaton, escortBoot, escortCycle } from './custodyMotion.mjs';
import type { CustodyPose } from './custody.mjs';
import type { OfficerSpray } from './officerSpray';
import { sprayTiming } from './sprayTiming.mjs';
import { batonFrame } from './officerBaton.mjs';
import { humanoidBones, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { isClub, arcadeGrip, fallPose, inkGesture, novaFrame, posing, staffFrame } from './arcadeGrip.mjs';
import { bodyFrame, expressionFrame } from './responseBeat.mjs';
import { contestFrame, joinWeight, panelFrame, warningWeight, type streetPose } from './ensemblePose.mjs';
import { respiteTime, type startContact } from './contact.mjs';

export type OfficerContact = Pick<ReturnType<typeof startContact>,
  'ownerId'|'attendingId'|'risk'|'marcherRisk'|'resistance'|'pressAge'|'releasedId'|'respite'> &
  { pepper?:ReturnType<typeof startContact>['pepper'];
    baton?:ReturnType<typeof startContact>['baton']; tug?:number; marcherId?:number; marcherEffort?:number; marcherTug?:number };

type Action = {
  kind: string, age: number, wind: number, active: number, follow: number, recovery: number,
  batonZone?: 'head'|'body'|'leg', charge?: number, pulses?:number, variant?: import('./arcade.mjs').Action['variant']
};
export type ArcadePose = {
  pitch?: number, panelHit?: number, novaBrace?: number, selected?: string | null, action?: Action | null, guard?: number, panelDown?: boolean, reach?: number,
  shieldLost?: boolean, shieldShock?: number, contactSpan?: number, contactSide?: number, contactZone?: string, softContact?: boolean,
  stun?: number, fall?: number, reaction?: number, dx?: number, dz?: number
};
type State = ArcadePose | undefined | null;
const { smoothstep, lerp } = THREE.MathUtils;
const sides = ['left','right'] as const;

// The mixers keep running underneath this layer. Restore every changed
// channel even if the next mixer tick has zero duration or no matching track.
export function createArcadePose(
  group: THREE.Group, model: THREE.Object3D, rig: 'turi'|'police'|'marcher',
  shield?: THREE.Group, curled?: Map<THREE.Bone,THREE.Quaternion>, baton?: THREE.Mesh, holster?: THREE.Mesh,
  spray?: THREE.Mesh, emitter?: OfficerSpray
) {
  const bones: Map<string,THREE.Bone> = humanoidBones(model);
  if (rig === 'police') {
    for (const side of sides) {
      const suffix = side === 'left' ? 'L' : 'R';
      for (const [key, name] of Object.entries({
        arm:'upperarm01', forearm:'lowerarm01', hand:'wrist',
        upleg:'upperleg01', leg:'lowerleg01', foot:'foot'
      })) bones.set(side + key, model.getObjectByName(name + suffix) as THREE.Bone);
    }
  }
  const base = bones.get(rig === 'police' ? 'root' : rig === 'marcher' ? 'body' : 'hips')!;
  const back = bones.get(rig === 'police' ? 'spine2' : rig === 'marcher' ? 'abdomen' : 'spine1')!;
  const chest = bones.get(rig === 'police' ? 'spine' : rig === 'marcher' ? 'chest' : 'spine2')!;
  const head = bones.get('head')!;
  // The original officer has a weighted jaw. Turi and the crowd instead
  // express the wince through the existing neck and clavicles.
  const jaw = bones.get('jaw'), neck = bones.get('neck');
  const joints = [base,back,chest,head];
  if (jaw) joints.push(jaw);
  if (neck) joints.push(neck);
  const limbs = sides.map(side => {
    const foot = bones.get(side+'foot')!;
    const shoulder = bones.get(side+'shoulder') ?? bones.get(side==='left'?'shoulderl':'shoulderr');
    if (shoulder) joints.push(shoulder);
    // The marcher's shoes are independent IK controls. Give the solver a
    // point on the shin that follows the knee, preserving the planted shoe.
    const shin = bones.get(side+'leg')!;
    const ankle = rig === 'marcher' ? new THREE.Bone() : null;
    if (ankle) {
      ankle.name = side+'AnkleTarget';
      shin.add(ankle);
      bones.set(side+'foot',ankle);
    }
    const hand = bones.get(side+'hand')!;
    const upper = bones.get(side+'arm')!, lower = bones.get(side+'forearm')!;
    joints.push(upper,lower,hand,foot,bones.get(side+'upleg')!,bones.get(side+'leg')!);
    const fingers: {bone:THREE.Bone, open:THREE.Quaternion, curl?:THREE.Quaternion}[] = [];
    hand.traverse(part => {
      if (part === hand || !(part instanceof THREE.Bone)) return;
      const open = part.quaternion.clone();
      let curl = curled?.get(part);
      // Marcher fingers have no mixer channels. Derive the closed shape
      // from the same GLB knuckles as the existing cheer pose, on both hands.
      if (rig === 'marcher' && /^(Index|Middle|Ring|Pinky)[234][RL]$/i.test(part.name)) {
        const angle = /4[RL]$/i.test(part.name) ? -.78 : -1.23;
        curl = open.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),angle));
      }
      if (rig === 'police' && /^finger[2-5]-[123]/.test(part.name)) {
        // Same finger chain as the panel pose, sampled once before playback.
        const angle = (side === 'left' ? 1 : -1) * (part.name.includes('-1') ? .91 : 1.18);
        curl = open.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle));
      }
      // The calibrated Turi map contains all ten closed digits. The
      // pointing gesture is local to the souvenir animation.
      fingers.push({bone:part,open,curl});
      joints.push(part);
    });
    // Measure each skin's own wrist-to-knuckle direction before animation.
    const knuckle = bones.get(side+'handmiddle1') ?? bones.get(side+'handmiddle2') ??
      hand.getObjectByName('finger3-1'+(side === 'left'?'L':'R'));
    const axis = new THREE.Vector3(0,1,0);
    if (knuckle) hand.worldToLocal(knuckle.getWorldPosition(axis)).normalize();
    return {
      side,shoulder,sign:side === 'left' ? -1 : 1,foot,hand,upper,lower,axis,fingers,ankle,shin,
      localFoot:ankle && foot.position.clone(), anchor:new THREE.Vector3(), shoe:new THREE.Quaternion(),
      a:upper.quaternion.clone(), b:lower.quaternion.clone(), c:hand.quaternion.clone()
    };
  });
  const stroke = {x:0,y:0,z:0,pitch:0,yaw:0,roll:0,turn:0,show:0};
  const wristGrip = baton?.quaternion.clone().invert();
  const tracks = joints.map(bone => ({bone, rotation:bone.quaternion.clone()}));
  const origin = new THREE.Vector3(), panel = new THREE.Vector3();
  const oldPanel = new THREE.Quaternion(), orientation = new THREE.Quaternion();
  const turn = new THREE.Quaternion(), inverse = new THREE.Quaternion(), goal = new THREE.Quaternion();
  const point = new THREE.Vector3(), axis = new THREE.Vector3(), aim = new THREE.Vector3();
  const angles = new THREE.Euler();
  const lightFrame = new THREE.Quaternion(), wristFrame = new THREE.Quaternion();
  const expression = {shrug:0,fold:0,jaw:0,hand:0};
  const struggle = {hold:0,press:0,turn:0,release:0,finish:0};
  const previous = rig==='turi' ? {id:-1,hold:0,press:0,turn:0,finish:0} : undefined;
  const contactPose = {lift:0,settle:0,catch:0};
  const panelPose = {x:0,y:0,z:0,roll:0,pitch:0,yaw:0,seat:0};
  let applied = false, stepping = false;
  function restore() {
    emitter?.hide();
    if (baton) baton.visible = false;
    if (holster) holster.visible=true;
    if (spray) spray.visible=true;
    if (shield) shield.visible=true;
    if (!applied) return;
    for (const {ankle,foot,localFoot} of limbs) {
      ankle?.position.set(0,0,0);
      if (stepping && localFoot) foot.position.copy(localFoot);
    }
    stepping=false;
    for (const track of tracks) track.bone.quaternion.copy(track.rotation);
    base.position.copy(origin);
    if (shield) {
      shield.position.copy(panel);
      shield.quaternion.copy(oldPanel);
    }
    applied = false;
  }

  // Express the extra rotation in the character frame. The police rig and
  // Turi's skin have differently oriented spines and different scene scales.
  function tilt(bone: THREE.Bone, x: number, y: number, z: number) {
    turn.setFromEuler(angles.set(x,y,z,'YXZ'));
    inverse.copy(orientation).invert();
    turn.premultiply(orientation).multiply(inverse);
    bone.getWorldQuaternion(goal).premultiply(turn);
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
  }

  // Take the gait from the route instead of time or mixer ownership. A
  // stop, pause or camera cut leaves both soles at the same street points.
  function escortPose(cue: CustodyPose, calm: boolean, dropped: boolean) {
    const escort=cue.role==='escort', hit=calm || escort ? 0 : cue.impact;
    const {stride,duck}=cue;
    // The first grip closes while the pair is still at rest. Route the
    // wrists around the hips once, never in reverse at the open van.
    const gather=!escort && cue.step===0 && !duck && !calm ? 1-cue.grip : 0;
    const cycle=escortCycle(cue.step);
    const shift=calm ? 0 : stride*Math.sin(2*Math.PI*cycle);
    const batonMove=escortBaton(stroke,cue.strike,calm);
    const coil=escort ? batonMove.turn : 0;
    const sink=.048+.02*stride+.015*shift*shift+.057*hit+.142*duck;
    stepping=true;
    group.getWorldQuaternion(orientation);
    for (const {foot,anchor,shoe,ankle,shin,localFoot,sign} of limbs) {
      if (ankle && localFoot) {
        // Quaternius shoes have their own translation controls. The shin
        // still needs its weighted knee to move with that same target.
        localFoot.copy(foot.position);
        shin.worldToLocal(foot.getWorldPosition(ankle.position));
      }
      group.worldToLocal(foot.getWorldPosition(anchor));
      foot.getWorldQuaternion(shoe);
      escortBoot(anchor,cycle,sign,stride,duck);
    }
    group.worldToLocal(base.getWorldPosition(point));
    point.y-=sink;
    point.x+=.022*shift-.029*hit;
    base.position.copy(base.parent!.worldToLocal(group.localToWorld(point)));
    for (const {side,foot,anchor,shoe,ankle} of limbs) {
      group.localToWorld(anchor);
      solveHumanoidLimb(model,bones,side,anchor,true);
      if (ankle) foot.position.copy(foot.parent!.worldToLocal(anchor));
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert().multiply(shoe));
    }
    const bow=(escort ? .045 : .144)+.25*duck+.19*hit;
    tilt(back,-bow,.55*coil+.044*shift,.057*hit);
    tilt(chest,-.062*duck-.098*hit,.54*coil-.021*shift,.04*hit);
    tilt(head,-.094*duck-.12*hit,escort ? .19*cue.grip-.19*coil : -.077*cue.grip,.105*hit);
    if (shield && !dropped) {
      shield.position.set(0,.94-sink,.34);
      shield.rotation.set(-.16-bow*.5,Math.PI+.32*coil,0,'YXZ');
    }
    if (baton && escort && !dropped) {
      if (holster) holster.visible=false;
      baton.visible=true;
      baton.scale.setScalar(1);
    }
    for (const arm of limbs) {
      const {hand,side,sign}=arm;
      const swinging=escort && sign>0;
      if (swinging) point.set(batonMove.x,batonMove.y-sink,batonMove.z);
      else if (escort) {
        point.set(-.324,1.02-sink,-.207+.07*shift);
        point.lerp(aim.set(-.344,1.29-sink,-.164),cue.grip);
      } else {
        // Keep the wrists together behind the pelvis, clear of the coat.
        const around=Math.sin(Math.PI*gather);
        point.set(sign*(.064+.153*gather+.227*around),
          .972-sink+.029*sign+.316*gather-.072*around,.232+.034*hit-.553*gather);
      }
      solveHumanoidLimb(model,bones,side,group.localToWorld(point));
      if (swinging && wristGrip) {
        goal.setFromEuler(angles.set(batonMove.pitch,batonMove.yaw,batonMove.roll,'YXZ'))
          .multiply(wristGrip).premultiply(orientation);
      } else {
        hand.getWorldQuaternion(goal);
        axis.copy(arm.axis).applyQuaternion(goal);
        if (escort) aim.set(-.69,-.16,-.59);
        else aim.set(-sign*.74,-.59,.14);
        aim.normalize().applyQuaternion(orientation);
        goal.premultiply(turn.setFromUnitVectors(axis,aim));
      }
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
      for (const finger of arm.fingers) {
        if (finger.curl) finger.bone.quaternion.copy(finger.open).slerp(finger.curl,swinging ? .94 : escort ? .46 : .28);
      }
    }
  }

  function arcade(state: State, calm: boolean, contact?: OfficerContact, id = -1, street?: ReturnType<typeof streetPose>, mistRange=1.4) {
    restore();
    const dropped=!!street?.dropped;
    if (shield && state?.shieldLost) shield.visible=false;
    if (dropped) {
      if (shield) shield.visible=false;
      if (holster) holster.visible=false;
      if (spray) spray.visible=false;
    }
    const officer = rig === 'police' && id >= 0;
    const owner = officer && contact?.ownerId === id;
    const batonAction = owner && contact.baton?.ownerId === id && contact.baton.age >= 0
      ? contact.baton : undefined;
    // A contact and a standalone pad response use distinct clocks.
    // Neither the clip nor the particle phase can apply a gameplay hit.
    const canSpray=officer && emitter && !batonAction && !dropped && !state?.fall && !state?.stun &&
      !street?.limping && !street?.extinguisher;
    const pepper=canSpray && !state?.action && contact?.pepper?.ownerId===id ? contact.pepper : undefined;
    const mistAction=canSpray && state?.action?.kind==='pad' && state.action.variant==='mist' ? state.action : undefined;
    const age=mistAction ? mistAction.age-mistAction.wind : pepper?.age;
    const duration=mistAction?.active ?? sprayTiming.emit;
    const range=pepper?.range ?? mistRange;
    const draw=age==null ? 0 : smoothstep(age,-(mistAction?.wind ?? sprayTiming.raise),0)*
      (1-smoothstep(age,duration,duration+(mistAction?.follow ?? sprayTiming.lower)));
    const attending = officer && contact?.attendingId === id;
    const respite = officer && contact?.releasedId === id ? contact.respite : 0;
    const out = (1-respite)*respiteTime;
    const released = respite && !state?.action ? 1-smoothstep(out,.16,.68) : 0;
    const cue = street?.active && !batonAction && !state?.action && !state?.fall ? street : null;
    const player = rig === 'turi' && contact && !(contact.baton && contact.baton.age >= 0) && !state?.action && !state?.fall &&
      (contact.ownerId >= 0 && contact.risk > 0 || contact.releasedId >= 0 && contact.respite > 0);
    if (!street?.custodyPose && (!state || !(holster || cue || player || pepper || owner || attending || released || state.panelHit || posing(state)))) return;
    applied = true;
    for (const track of tracks) track.rotation.copy(track.bone.quaternion);
    origin.copy(base.position);
    if (shield) {
      panel.copy(shield.position);
      oldPanel.copy(shield.quaternion);
    }
    if (street?.custodyPose) {
      escortPose(street.custodyPose,calm,dropped);
      return;
    }
    if (!state) return;
    const action = state.action ?? batonAction;
    const kind = action?.kind ?? state.selected;
    const pad = kind === 'pad', ink = kind === 'ink', staff = isClub(kind);
    const nova = kind === 'nova', flare = kind === 'flare', toss = flare || kind === 'chalk';
    const glyph = ink ? inkGesture(state) : undefined;
    const stick = nova ? novaFrame(state,calm) : undefined;
    const light = stick?.pulse ?? 0;
    // These envelopes use the simulation's phase and last accepted input.
    // Pausing, dropping frames and reusing a pooled actor cannot add a beat.
    const reach = Math.max(state.reach ?? 0,officer ? cue?.reach ?? 0 : 0);
    const risk = owner && !batonAction ? contact.risk : attending ? contact.marcherRisk : 0;
    const warning = Math.max(cue?.warn ?? 0,warningWeight(risk))*(1-reach);
    const paired = rig === 'marcher' ? cue?.pair ?? 0 : 0;
    const held = cue?.held ?? 0;
    const beacon = cue?.beacon ?? 0;
    const crown = rig === 'police' ? beacon : 0;
    const palm = rig === 'turi' ? beacon : 0;
    const effort = cue?.effort ?? 0;
    const gait = cue?.gait ?? 0, run = cue?.sprint ?? 0, steady = cue?.brace ?? 0;
    const settle = cue?.settle ?? 0, unwind = cue?.unwind ?? 0;
    const pivot = cue?.pivot ?? 0, lateral = cue?.lateral ?? 0;
    const cycle = (cue?.cycle ?? 0)*2*Math.PI;
    const wave = gait ? Math.sin(cycle) : 0, swingFoot = gait ? Math.cos(cycle) : 0;
    const stretch = cue ? cue.reach*smoothstep(cue.span,.34,.575) : 0;
    const advance = cue?.advance ?? 0, cover = cue?.cover ?? 0;
    const care = cue?.care ?? 0, temple = cue?.temple ?? 0, limp = cue?.limp ?? 0;
    const assist = cue?.assist ?? 0;
    const collapsed = street?.collapsed ?? 0;
    const supported=cue?.supportGrip ?? 0;
    const limping=!!cue?.limping;
    const walking=cue?.escort ? assist : supported;
    const inward=cue?.inside || 1;
    const crouch=cue?.escort ? 0 : assist;
    const duck=cue?.duck ?? 0;
    // Keep the shield on the back as the helper lets go of the patient.
    // Moving it to the hand here would sweep it through the open panel.
    const panic=cue?.panic ?? 0, beat=cue?.flinchBeat ?? 0;
    const extinguisher=cue?.extinguisher;
    const sling=limping || cue?.passage || extinguisher ? 1 : Math.max(assist,panic);
    const retreat = cue?.retreat ?? 0, fatigue = cue?.fatigue ?? 0, breath = cue?.breath ?? 0;
    const role = player ? 'player' : owner && !batonAction ? 'owner' : attending ? 'attending' : paired ? 'marcher' : '';
    const contest = contestFrame(struggle,contact,role,calm,previous);
    const finish = contest.finish;
    const tug = owner ? contest.press : cue?.tug ?? 0;
    const pull = player ? Math.max(contest.hold,contest.press) : 0;
    const releasePlayer = player ? contest.release : 0;
    const twist = (paired || player ? -1 : 1)*contest.turn;
    const separate = released ? smoothstep(out,0,.21) : 0;
    const signal = Math.max(reach+warning,released,draw);
    const guard = (state.guard ?? 0)*(1-signal);
    const fall = fallPose(state.fall);
    const recovering = 1-smoothstep(state.fall ?? 0,.4,.85);
    const body = bodyFrame(contactPose,state,calm);
    const pain = expressionFrame(expression,body,state,calm);
    const react = state.panelHit ? 0 : state.contactSpan ? body.lift :
      Math.max(Math.sin(Math.PI*smoothstep(state.reaction ?? 0,0,.4)),
        .48*Math.sin(Math.PI*smoothstep(state.stun ?? 0,0,.35)));
    const motion = calm ? 0 : 1;
    // Both standard marchers and Career guests use the same response
    // envelope. Keep the full-body collapse in charge of the get-up.
    const flinch=!officer && state.contactSpan ? motion*body.lift : 0;
    const buckle=state.contactZone==='leg' ? flinch : 0;
    const headJolt=state.contactZone==='head' ? flinch : 0;
    const tuck=state.contactZone==='body' ? flinch : 0;
    const sideHit=officer && state.contactSpan ? motion*react*(state.contactSide ?? 0) : 0;
    const roll=state.contactZone==='arm' ? .17*sideHit:state.contactZone==='leg'?-.105*sideHit:0;
    const yaw = group.rotation.y;
    const x = (state.dx ?? 0)*Math.cos(yaw) - (state.dz ?? 0)*Math.sin(yaw);
    const z = (state.dz ?? 0)*Math.cos(yaw) + (state.dx ?? 0)*Math.sin(yaw);
    const wind = action ? smoothstep(action.age,0,action.wind) : 0;
    const active = action ? smoothstep(action.age-action.wind,0,action.active) : 0;
    const release = action ? smoothstep(action.age-action.wind-action.active,0,action.follow) : 0;
    // NPCs enter directly from their walk cycle. Ease their hands in as
    // the windup starts; an equipped player already holds the prop.
    const carry = action && !state.selected ? joinWeight(action) : kind ? 1 : 0;
    const panelActive = shield && !state.shieldLost && !dropped && (sling || guard || state.panelDown || state.panelHit || signal || carry);
    const seat = panelActive ? panelFrame(panelPose,state,calm,x,signal,carry).seat : 0;
    // Ease each participant's weight over the feet. A flash can pulse
    // several times without restarting the long transition into the action.
    const join = rig === 'marcher' && action ? motion*carry : 0;
    const transfer = join * (wind*(1-release) - .72*Math.sin(Math.PI*wind));
    const variant = rig === 'police' && pad ? action?.variant : undefined;
    const strike = baton && !dropped && variant === 'jab' && action && !fall && !state.stun && !signal && !guard
      ? batonFrame(stroke,action,calm) : undefined;
    // When the right hand leaves the shield the baton is ready at the
    // hip. Mount it on the belt instead during an arrest, guard or rescue.
    const ready=holster && !(dropped || sling || signal || guard || action ||
      state.stun || state.fall || state.panelHit || react || care || crown || run || owner || attending ||
      cover || retreat || unwind || settle || steady);
    if (baton && (ready || strike)) {
      if (holster) holster.visible=false;
      const size=holster ? 1 : strike?.show ?? 0;
      baton.visible=size>.001;
      baton.scale.setScalar(size);
    }
    const anticipate = Math.sin(Math.PI*wind);
    const pulse = variant && action ?
      smoothstep(action.age,action.wind*.6,action.wind+.43*action.active) *
      (1-smoothstep(action.age,action.wind+.57*action.active,action.wind+action.active+action.follow)) : 0;
    const feint = variant === 'feint' && !calm ? pulse : 0;
    const press = variant === 'press' ? pulse : 0;
    const jab = variant === 'jab' ? pulse : 0;
    const mist = variant === 'mist' ? pulse : 0;
    const sore=cue?.legHit?.side ?? 0, bend=cue?.bend ?? 0;
    const hop=cue?.hop ?? 0, load=cue?.compress ?? 0;
    const hobble=sore ? .058*bend+.044*load-.049*hop : limping ? .063 : 0;
    const lowJab = action && 'batonZone' in action && action.batonZone==='leg' ? jab : 0;
    const brace = .118*buckle + .247*crouch + .049*walking + hobble + motion*(.135*lowJab + .064*press + .037*jab + .035*signal + .057*tug + .034*feint +
      .041*paired + .029*retreat + .031*cover + .021*advance + .019*fatigue +
      .055*pull + .034*contest.press + .021*Math.abs(twist) + .04*releasePlayer);
    // Follow the prop through the turn, including the held charge and each
    // distinct light pulse. The free shoulder leads before the hand arcs out.
    const swing = strike ? strike.turn : variant ? -.32*anticipate+.62*jab+.36*mist-.27*feint :
      glyph ? -.47*glyph.charge+.13*glyph.open :
      nova ? .38*carry+.17*anticipate-.12*light :
      toss ? -.96*anticipate+.87*wind*(1-release) :
      anticipate - .82*Math.sin(Math.PI*(active+release)*.5);
    const recoil = motion * (react*.30 + fall*.38 - .079*body.settle);
    const sink = .041*gait+.058*run+.051*steady+.047*unwind+.066*settle+.155*duck;
    const drop = sink + .64*fall*(dropped ? 1 : motion) + motion * (.065*guard + .035*react + .042*body.catch + .045*anticipate + .04*seat) + brace + .019*join;
    group.getWorldQuaternion(orientation);
    if (drop) {
      for (const {foot,anchor,shoe,ankle,shin} of limbs) {
        if (ankle) shin.worldToLocal(foot.getWorldPosition(ankle.position));
        group.worldToLocal(foot.getWorldPosition(anchor));
        foot.getWorldQuaternion(shoe);
      }
      group.worldToLocal(base.getWorldPosition(point));
      point.y -= drop;
      point.x += inward*.062*walking-.035*gait*swingFoot+.045*lateral-.033*pivot;
      point.x -= sore*bend*(.111-.093*supported);
      point.z += -.102*crouch + .037*unwind-.032*steady-.031*run;
      point.z += .12*fall + motion*(.045*tug+.075*released*separate-.068*press +
        .052*retreat-.041*advance+.044*effort-.062*stretch+.067*releasePlayer+
        .051*pull+.045*z*body.catch) + .048*seat - .061*transfer;
      point.x += .024*x*seat - .091*feint - .033*transfer + .053*x*body.catch + .059*twist;
      base.position.copy(base.parent!.worldToLocal(group.localToWorld(point)));
      for (const {foot,side,sign,anchor,shoe,ankle} of limbs) {
        if (!ankle) {
          // The loaded sole stays low while the other knee clears it.
          // This uses the walk clip's quarter-cycle extrema for both GLBs.
          if (gait) {
            const lift = Math.max(0,sign*swingFoot)**2;
            // The GLB rolls the boot onto the toe at full extension.
            // Preserve that pitch and lift the ankle by the sole offset.
            const toe = .006*Math.abs(wave)+.043*Math.max(0,-sign*wave)**2;
            anchor.y = lerp(anchor.y,.104+toe+lift*(.071+.135*run),gait);
            // Bring the leading boot clear of the running board without
            // offsetting both feet from the simulated floor together.
            anchor.y += .15*lift*duck*gait;
            anchor.z = lerp(anchor.z,-sign*wave*(.228+.09*run)*(1-.72*Math.abs(lateral)),gait);
            anchor.x += .13*lateral*sign*wave;
          }
          if (bend) {
            // Fold the injured knee forward, heel tucked behind. Keep the
            // other ankle under the hip and clear the step on the hop.
            const raised=sign===sore;
            anchor.x=lerp(anchor.x,sign*(raised ? .176 : .117),bend);
            anchor.z=raised ? lerp(anchor.z,.146+.043*hop,bend) : anchor.z+(cue?.plant ?? 0);
            anchor.y+=raised ? .257*bend+.049*hop-.026*load : (.084+.078*duck)*hop;
          }
          anchor.x += (.075*fall+.03*steady)*sign;
          anchor.z = lerp(anchor.z,sign < 0 ? -.40 : .25,fall);
          if (sign > 0 && feint) {
            anchor.y += .29*feint;
            anchor.z -= .39*feint;
          }
        }
        solveHumanoidLimb(model,bones,side,group.localToWorld(anchor),true);
        if (!ankle) foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert().multiply(shoe));
        if (bend && sign===sore) tilt(foot,-.50*bend-.11*hop,.055*sign*bend,0);
        if (sign > 0 && feint) tilt(foot,.19*feint,0,0);
      }
    }
    const thrust = variant ? .16*press+.11*jab+.042*mist-.093*feint :
      glyph ? .065*glyph.charge : nova ? .061*carry+.043*wind*(1-release)+.021*light :
      toss ? .147*wind*(1-release)+(flare ? -.07 : .067)*anticipate : .20*active*(1-release);
    const lean = motion*(.13*guard + .11*reach + thrust + fall*(.28+.37*recovering)
      - .12*tug - .165*released*separate + .13*advance + .067*cover - .084*retreat
      + .105*fatigue + .027*breath - .094*paired + .146*held
      + stretch*(.126+.083*tug) - .12*pull - .064*releasePlayer + (player ? .21 : -.07)*finish
      + (paired ? -.085 : .042)*contest.press);
    const balance = glyph ? carry*(.14+.034*glyph.charge) : 0;
    tilt(back, z*recoil-lean+.126*seat-.122*pain.fold, motion*swing*(pad ? .41 : .22) + .14*tug+.129*twist,
      balance-x*(recoil+.068*seat)+.104*feint+.04*transfer-.077*twist);
    // The two torsos counter-rotate on the shared resistance beat. The
    // hand targets below move together even as the shoulders turn away.
    tilt(chest,.122*tuck+.085*buckle+.025*guard+.042*seat-.035*breath-.058*body.catch,
      motion*(swing*.14+.08*reach+.126*warning-.15*retreat+(paired ? -.22 : .13)*effort+.151*x*(body.catch-body.settle))+.074*x*seat-.72*roll,
      (-.055*wind*(1-release)+.074*cover-.056*retreat)*motion-.046*transfer+roll);
    tilt(head,.155*headJolt-.071*tuck+lean*.4-z*recoil*.35-.067*seat-motion*(.12*held+.095*fatigue+.15*finish),
      (-.11*swing-.081*warning+.14*retreat+.095*paired)*motion, .15*x*recoil-.8*balance-.42*roll+.092*headJolt*x);
    // The chest follows the impact after the first head turn. Move the
    // shoulders before solving the wrists, keeping the panel hand attached.
    if (gait || run || steady || settle || unwind) {
      // Lead a change of heading with the eyes. Weight travels through
      // the spine while both hand targets stay in the actor frame.
      const turn = .13*wave*run+.107*pivot;
      tilt(back,-.187*run-.092*steady-.12*settle+.114*unwind,turn,.107*pivot-.065*lateral);
      tilt(chest,.028*run-.056*unwind,.54*turn+.147*unwind,-.062*steady);
      tilt(head,.093*run-.073*settle+.071*steady,.253*pivot-.12*wave*run-.195*unwind,.034*lateral);
    }
    if (cue && !calm && (cue.glance || cue.nod || cue.lean)) {
      // The gaze leads. Rotate shoulders away from the crossing walker,
      // preserving the planted gait and the authored arm swing.
      tilt(head,-cue.nod,.74*cue.glance,-.053*cue.lean);
      tilt(chest,.032*Math.abs(cue.lean),.26*cue.glance-.19*cue.lean,.082*cue.lean);
      for (const {shoulder,sign} of limbs) {
        if (shoulder) tilt(shoulder,0,.085*cue.lean,.14*sign*Math.max(0,-sign*cue.lean));
      }
    }
    if (duck) {
      tilt(back,-.22*duck,0,0);
      tilt(chest,-.135*duck,0,0);
      tilt(head,-.16*duck,0,0);
    }
    if (crouch) {
      tilt(back,-.32*crouch,0,0);
      tilt(chest,-.185*crouch,0,0);
      tilt(head,-.105*crouch,0,0);
    }
    if (walking || limping) {
      const lean=inward*walking*(limping ? 1.27 : .84);
      tilt(back,-.08*walking-hobble,0,-.123*lean+.107*sore*bend*(1-supported));
      tilt(chest,-.045*walking,.061*lean,-.075*lean-.046*load*lean);
      tilt(head,limping ? -.155 : .046*walking,-.28*lean,.082*lean);
    }
    if (collapsed) {
      tilt(chest,-.17*collapsed,0,.065*collapsed);
      tilt(head,-.42*collapsed,-.1*collapsed,.14*collapsed);
    }
    if (care) {
      // Keep the feet on the ground. Take weight off one side in step
      // with the gait and let the shoulders fold towards the injury.
      const shift = motion*limp*(.078+.064*Math.sin(cycle));
      tilt(back,-.083*care,0,shift);
      tilt(chest,-.063*care,.119*(care-temple),-.052*care);
      tilt(head,-.121*care,-.064*care,.13*temple-.48*shift);
    }
    if (pain.hand || contest.press || twist) {
      tilt(chest,-.073*pain.fold-.046*contest.press,.18*twist,.052*x*pain.fold);
      if (neck) tilt(neck,-.083*pain.fold,-.082*x*pain.shrug,.051*twist);
      tilt(head,-.144*pain.shrug+.064*body.settle-.098*contest.press,
        .168*x*pain.shrug-.145*twist,-.081*x*pain.shrug);
      if (jaw && (pain.jaw || contest.press)) tilt(jaw,-.18*pain.jaw-.083*contest.press,0,0);
      for (const {shoulder,sign} of limbs) {
        if (!shoulder) continue;
        const raise = pain.shrug*(.77-.23*x*sign)+.31*contest.press;
        tilt(shoulder,0,.092*sign*pain.fold+.079*twist,.184*sign*raise);
      }
    }
    if (panic) {
      tilt(back,-.14*panic,.13*beat*panic,-.09*beat*panic);
      tilt(chest,-.085*panic,.17*beat*panic,.07*beat*panic);
      tilt(head,-.19*panic,-.31*beat*panic,.12*beat*panic);
    }
    if (crown && !calm) {
      tilt(chest,.092*crown,0,0);
      tilt(head,.28*crown,0,0);
    }
    if (palm) {
      // Rotate the shoulder into reach without stretching the rig.
      tilt(back,-.12*palm,.16*palm,0);
      tilt(chest,-.06*palm,.14*palm,0);
      tilt(head,-.14*palm,-.48*palm,.031*palm);
    }

    if (draw && !calm) {
      tilt(chest,-.041*draw,.16*draw,0);
      tilt(head,.024*draw,-.127*draw,0);
    }
    const grip = carry && !variant ? glyph?.orb ?? arcadeGrip(state,calm) : undefined;
    if (shield && panelActive) {
      // Set an absolute centre instead of adding another lift to the base
      // animation. Both wrists solve against this same transformed panel.
      const shock=state.shieldShock ?? 0;
      const kick=shock>0 ? motion*Math.sin((.22-shock)*61)*shock/.22 : 0;
      shield.position.set(panelPose.x+.033*kick, panelPose.y-.22*fall*motion-.055*tug,
        panelPose.z+motion*(-.055*press+.044*released*separate));
      shield.rotation.set(panelPose.pitch-.32*fall*motion,panelPose.yaw+.14*kick,panelPose.roll-.09*kick,'YXZ');
      if (sling) {
        // Sling the shield behind the torso to free either inside arm.
        shield.position.lerp(aim.set(-.045*inward*walking,.91-.035*crouch-hobble,.34),sling);
        shield.position.x-=.47*Math.sin(Math.PI*sling);
        angles.set(-.16-.19*crouch,Math.PI,-.11*inward*walking,'YXZ');
        shield.quaternion.slerp(turn.setFromEuler(angles),sling);
      }
    }
    if (shield && crown) {
      // Set the panel upright beside the foot before the supporting
      // fingers open. Retrace the same motion as the signal fades.
      const rest = smoothstep(crown,0,.26);
      shield.position.lerp(point.set(-.42,.588,-.34),rest);
      shield.quaternion.slerp(turn.setFromEuler(angles.set(.028,.61,0,'YXZ')),rest);
    }
    if (stick) lightFrame.setFromEuler(angles.set(stick.pitch,stick.yaw,0,'YXZ'));
    for (const arm of limbs) {
      const {side,sign,upper,lower,hand,a,b,c} = arm;
      const support = sign < 0;
      const lift = smoothstep(crown,support ? .23 : .065,1);
      const catching = support ? 0 : palm;
      const hold = support && !(ink || nova || staff) ? 0 : carry;
      const lit = rig === 'turi' && stick && hold && !guard && !signal && !fall;
      // A lowered panel stays on the support arm. The other arm rejoins
      // the second handle smoothly as the panel rises.
      const stance = Math.max(.66*advance,.92*cover,.85*retreat,.94*run,.88*unwind,.68*steady,.67*settle);
      const protect = !hold && !signal && !guard && !paired && !held && !support ? Math.max(pain.hand,care) : 0;
      const freePlayer = player && !hold ? Math.max(pull,releasePlayer) : 0;
      const batonHand=!support && (ready || holster && strike);
      const linked=walking && sign===inward;
      const sprayHand=!support && draw && emitter;
      const freeArm=sling || dropped || state.shieldLost || batonHand || sprayHand;
      const seated = shield && !freeArm && !hold && !signal && !guard && !support && stance < .01;
      const panelHand = shield && !freeArm && !hold && (support || !signal && !protect && (guard || stance < .01));
      const second = panelActive && !support ? smoothstep(guard,0,.20) : 1;
      const weight = panelHand || seated || freeArm ? 1 : Math.max(lift,catching,hold,guard,signal,react,protect,freePlayer,fall,Math.min(1,paired+held),stance,variant ? carry : 0,
        support ? .68*wind*(1-release) : 0);
      if (!weight) continue;
      a.copy(upper.quaternion);
      b.copy(lower.quaternion);
      c.copy(hand.quaternion);
      if (panelHand && shield) {
        shield.localToWorld(point.set(sign*.18,.16,.209));
        if (second<1) point.lerp(group.localToWorld(aim.set(.27,1.04,-.265)),1-second);
      } else {
        if (hold && grip && glyph) {
          if (support) {
            const g = glyph.anchor;
            point.set(g.right-.049,g.height-.075,-g.forward+.069);
          } else {
            point.set(grip.right+.098,grip.height-.036,-grip.forward+.048+.026*glyph.charge);
          }
        } else if (hold && grip && staff) {
          const shaft=staffFrame(state),band=support ? .18 : 0;
          point.set(grip.right+shaft.right*band+sign*.041,
            grip.height+shaft.height*band-.046,-grip.forward-shaft.forward*band+.042);
        } else if (hold && grip && stick) {
          // The original festival pose separates the hands along the stick.
          // Follow the same light band through pitch, lift and each beat.
          const band = support ? .083 : -.112;
          if (lit) {
            // In the Turi rigs local +Y points along the fingers. Keep the
            // palm wrapped to the enamel even as the walk clip rolls.
            wristFrame.setFromEuler(angles.set(support ? -.39 : -.17,0,sign*.41)).premultiply(lightFrame);
            point.set(sign*.055,-.086,-.006).applyQuaternion(wristFrame);
          } else point.set(sign*.071,-.044,.043);
          point.x += grip.right + band*stick.right;
          point.y += grip.height + band*stick.height;
          point.z -= grip.forward + band*stick.forward;
        } else if (hold && grip) {
          const offset = flare ? .056 : kind === 'chalk' ? .092 : pad ? .024 : .13;
          point.set(grip.right+(flare ? .058 : .021),grip.height-offset,
            -Math.min(.59,grip.forward-(pad ? .122 : .062)));
        } else if (support && toss) {
          point.set(-.30-.14*anticipate,1.15+.161*anticipate,-.16-.23*anticipate);
        } else point.set(sign*.34,1.16+.14*wind,-.19+.08*swing);
        if (variant) {
          if (support) {
            point.set(-.27-.11*feint,1.26+.12*anticipate,-.265-.31*press+.08*feint);
          } else if (strike) {
            point.set(strike.x,strike.y,strike.z);
            if (shield && state.panelDown) point.lerp(aim.set(.27,1.04,-.265),1-carry);
          } else {
            // Glove and forearm follow the moving glow. Only the light ring
            // stretches beyond the avatar during the active tag.
            point.set(.27+.072*anticipate-.13*jab-.08*press+.13*mist,
              1.19+.1*wind+.115*jab+.18*mist-.085*press,
              -.31+.083*anticipate-.32*jab-.255*press-.144*mist-.105*feint);
          }
        }
        if (stance) point.set(sign*(.24+.075*retreat),1.15+.14*advance+.22*cover+.265*retreat,
          -.21-.14*advance-.045*cover);
        if (run) point.lerp(aim.set(sign*.296,1.16-.12*sign*wave,-.139+.234*sign*wave),run);
        if (settle) point.lerp(aim.set(sign*.39,1.05,-.25),settle);
        if (unwind) point.lerp(aim.set(sign*.33,1.28,-.37),unwind);
        if (warning) point.lerp(aim.set(sign*.29,support ? 1.2 : 1.52,support ? -.29 : -.39),
          warning/(warning+stance));
        if (reach) point.lerp(aim.set(sign*.24,1.32,-(support ? .48 : .63)),reach);
        if (owner && tug) point.lerp(aim.set(sign*.33,1.24,-.36),tug*.83);
        if (owner && finish) point.lerp(aim.set(sign*.25,1.12,-.46),finish);
        if (paired) point.set(sign*.32,support ? 1.38 : 1.28+.12*effort,-.28-.076*effort);
        if (cue?.reach && (paired ? support : !support)) {
          point.lerp(aim.set(sign*(.18+.05*tug),1.285-.055*tug,
            -cue.span+.032+(paired ? 1 : -1)*.043*tug),cue.reach);
        }
        if (paired && !support) {
          point.x += .135*contest.press;
          point.y += .127*contest.press;
          point.z += .089*twist;
        }
        if (held) point.lerp(aim.set(sign*.108,1.03,-.27),paired ? held : 1);
        if (released) point.set(sign*(.24+.18*separate),1.32+.105*separate,-.53+.32*separate);
        if (guard) point.lerp(aim.set(sign*.21,1.46,-.31),guard);
        if (freePlayer) {
          // Turi still owns his heading. Both free hands react in his local
          // frame, so movement and camera rotations never get overwritten.
          const away = contest.press+releasePlayer;
          point.set(sign*(.19+.16*away)+.05*twist,
            1.31-.092*contest.press+.084*releasePlayer+.06*sign*twist,
            -.46+.23*away + sign*.064*contest.press);
          if (finish) point.lerp(aim.set(sign*.135,1.03,-.29),finish);
        }
        if (react && !lit) {
          // The wrists follow the shoulder turn and release before the feet.
          const offset = .056*sign*x*body.catch;
          point.lerp(aim.set(sign*.39,1.34+offset,-.23-offset),react);
        }
        if (protect) {
          // Leave and return to the exact resting wrist anchor on this
          // shield. A single frame of a fading cue must not pop the arm.
          if (seated && shield) {
            if (second<1) point.set(.27,1.04,-.265);
            else group.worldToLocal(shield.localToWorld(point.set(.18,.16,.209)));
          }
          if (care) {
            if (temple) aim.set(.167,rig==='police' ? 1.625 : 1.51,-.246);
            else if (limp) aim.set(.237,.954,-.19);
            else aim.set(-.051,1.265,-.294);
            if (!seated) group.worldToLocal(hand.getWorldPosition(point));
            point.lerp(aim,care);
          } else {
            const h = state.softContact ? 1.34 : 1.06;
            point.lerp(aim.set(.04-.096*x,h-.04*pain.fold,-.235-.045*pain.fold),protect);
          }
        }
        if (batonHand && !strike) point.set(state.panelDown ? .295 : .37,1.08,-.232);
        if (fall) point.lerp(aim.set(sign*.37,calm ? 1.35 : .27,-.25),fall);
        // The held star uses the camera-aligned local point (.37,1.12,-.54).
        // Set Turi's wrist just behind and beneath its centre.
        if (catching) point.set(.35,1.04,-.452);
        group.localToWorld(point);
      }
      if (collapsed) point.lerp(group.localToWorld(aim.set(sign*.39,.64,-.075)),collapsed);
      if (cue && sling) {
        // First solve a plausible reach in the actor frame. After both
        // detailed skeletons are sampled, refine it to their actual joints.
        if (crouch) {
          aim.set(cue.assistSide+.103*sign,.821+.08*sign,-cue.assistSpan);
          point.lerp(group.localToWorld(aim),crouch);
        } else {
          point.lerp(group.localToWorld(aim.set(sign*(.282+.071*bend),.98-hobble,-.123-.078*load)),sling);
          if (linked) {
            aim.set(cue.assistSide-.19*sign,limping ? 1.49 : 1.18,.103-cue.assistSpan);
            point.lerp(group.localToWorld(aim),walking);
          }
        }
      }
      if (lift) {
        const arc = Math.sin(Math.PI*lift);
        point.lerp(group.localToWorld(aim.set(sign*.30,1.99,-.14)),lift);
        point.addScaledVector(axis.set(.13*sign,0,-.27).applyQuaternion(orientation),arc);
      }
      if (panic) {
        // Alternate a shoulder pat and a lifted palm without replacing
        // the retreat clip or moving the planted feet.
        const raised=.5+.5*sign*beat;
        aim.set(sign*(-.085+.56*raised),1.21+.57*raised,-.32-.104*(1-raised));
        point.lerp(group.localToWorld(aim),panic);
      } else if (extinguisher) {
        point.copy(group.localToWorld(support ? extinguisherGrip(aim,cue?.fireAim,cue?.fireSpray,calm) : aim.set(.24,1.13,-.35)));
      }
      if (sprayHand) {
        // Shorten the reach and tuck the elbow toward the centre line
        // at close range to keep the nozzle inside a narrow portrait view.
        const span=THREE.MathUtils.clamp(range-.45,.22,.48);
        const right=THREE.MathUtils.clamp(.03+.25*(range-span),.11,.264);
        point.lerp(group.localToWorld(aim.set(right,1.456,-span)),draw);
      }
      solveHumanoidLimb(model,bones,side,point);
      const armWeight = strike && shield && state.panelDown && !support ? 1 : weight;
      upper.quaternion.slerp(a,1-armWeight);
      lower.quaternion.slerp(b,1-armWeight);
      if ((strike || batonHand) && !support && wristGrip) {
        // Invert the fixed hand socket so the shaft, curled fingers and
        // wrist share the same turn even as the officer changes heading.
        goal.setFromEuler(angles.set(strike?.pitch ?? -.34,strike?.yaw ?? -.12,strike?.roll ?? 0,'YXZ'))
          .multiply(wristGrip).premultiply(orientation);
      } else if (lit) {
        goal.copy(wristFrame).premultiply(orientation);
      } else {
        hand.getWorldQuaternion(goal);
        axis.copy(arm.axis).applyQuaternion(goal);
        aim.set(ink ? -sign*.76 : -.1*sign, panelHand || seated || guard || signal || pad ? .92 : .34, -.67);
        if (hold && !guard && !signal) {
          if (glyph) aim.set(support ? .45 : -.73,support ? .79 : .28,-.71);
          if (stick) aim.set(-sign*.071,support ? .044 : .031,-.043);
          if (flare) aim.set(-.68,.57,-.64);
          if (kind === 'chalk') aim.set(-.24,.86,-.62);
        }
        if (warning && !support) aim.set(.09-.19*reach,1,-.09-.58*reach);
        if (crouch) aim.set(-.22*sign,-.25,-.91);
        if (collapsed || sling && !crouch) aim.set(-.12*sign,-.94,-.31);
        if (linked) aim.set(.89*sign,limping ? -.14 : .11,.19);
        if (paired || held) {
          const rest = paired ? held : 1;
          aim.set(-sign*lerp(.19,.69,rest),lerp(.71,-.14,rest),-.57);
        }
        if (freePlayer) aim.set(-.43*sign,.62,-.55);
        if (temple && !support) aim.set(-.38,1,.21);
        else if (protect) aim.lerp(point.set(-1,.18,.08),protect);
        if (variant === 'jab' && !support) aim.set(-.12,.28,-1);
        if (lift) aim.lerp(point.set(-sign*.39,1,.075),lift);
        if (catching) aim.set(.15,.32,-1);
        aim.normalize().applyQuaternion(orientation);
        goal.premultiply(turn.setFromUnitVectors(axis,aim));
      }
      if (sprayHand && wristGrip) {
        // Aim from the actual IK wrist, allowing for the nozzle above it.
        group.worldToLocal(hand.getWorldPosition(point));
        const yaw=Math.atan2(point.x-.03,point.z+range);
        const pitch=Math.atan2(1.59-point.y-sprayHand.nozzleHeight,Math.hypot(point.x,point.z+range));
        wristFrame.setFromEuler(angles.set(pitch,yaw,0,'YXZ')).multiply(wristGrip).premultiply(orientation);
        goal.slerp(wristFrame,draw);
      } else if (draw && panelHand && support && shield) {
        // Use the shield rig's left-hand socket as the panel swings aside.
        shield.getWorldQuaternion(wristFrame).multiply(turn.setFromEuler(angles.set(-Math.PI/2,Math.PI+.63,0,'XYZ')));
        goal.slerp(wristFrame,draw);
      }
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(inverse).invert().multiply(goal)).slerp(c,1-weight);
      if (sprayHand && age!=null && draw>.04) {
        if (spray) spray.visible=false;
        sprayHand.show(group.localToWorld(aim.set(0,1.59,-range)),age/duration,calm);
      }
      if (panelHand) {
        const open = Math.max(1-second,lift);
        if (open) for (const finger of arm.fingers) finger.bone.quaternion.slerp(finger.open,open);
        continue;
      }
      const open = 1-.86*active*(1-release);
      const gripCurl = staff ? .87 : pad ? .26 : glyph ? support ? .8 : .6-.53*glyph.open :
        nova ? (support ? .83 : .88)-.029*light : toss ? (flare ? .75 : .54)*open : .54;
      const curl = sprayHand ? .78*smoothstep(draw,0,.07) : extinguisher ? .79 : batonHand ? .92 : linked || crouch ? .36 : variant ? variant === 'jab' ? .89 : support ? .32 : .04 :
        hold && !signal && !guard ? gripCurl : held ? .42 : paired ? .33*effort :
        freePlayer ? .45*contest.press : protect ? .23*protect :
        signal ? reach*.38 : .61*run+.17*settle;
      for (const finger of arm.fingers) {
        const closing = finger.curl;
        goal.copy(finger.open);
        if (closing && curl > 0) goal.slerp(closing,curl);
        finger.bone.quaternion.slerp(goal,weight);
      }
    }
  }
  // Called only for a pair of detailed rigs after both mixers. Taking
  // the world-space socket here avoids a one-frame lag on turns, even
  // when camera priority puts the helper first in the render list.
  const sockets={group,arms:limbs};
  function grasp(peer:typeof sockets, weight:number) {
    if (!applied || !weight) return;
    // Track the near sleeve after both poses, including on turns and
    // during recoil. The palm is about 8 cm beyond the wrist socket.
    const sleeve=peer.arms[1], {hand,side}=limbs[0];
    sleeve.upper.getWorldPosition(aim).lerp(sleeve.lower.getWorldPosition(axis),.56);
    group.worldToLocal(aim);
    aim.x+=.085;
    aim.z+=.04;
    hand.getWorldPosition(point).lerp(group.localToWorld(aim),weight);
    hand.getWorldQuaternion(goal);
    solveHumanoidLimb(model,bones,side,point);
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
  }
  function link(peer:typeof sockets, cue:ReturnType<typeof streetPose>) {
    const weight=cue.assist || cue.supportGrip;
    if (!weight || !applied) return;
    const partner=peer.group.worldToLocal(group.getWorldPosition(point)).x<0 ? peer.arms[0] : peer.arms[1];
    for (const arm of limbs) {
      const {hand,sign,side}=arm;
      if (cue.escort || cue.limping) {
        if (sign!==cue.inside) continue;
        peer.group.worldToLocal(partner.upper.getWorldPosition(aim));
        aim.x+=sign*(cue.limping ? .104 : .083);
        aim.y+=cue.limping ? .052 : -.163;
        aim.z+=cue.limping ? -.166 : .161;
        peer.group.localToWorld(aim);
      } else {
        // Spread the hands along the same upper arm, one above the
        // elbow and one near the shoulder, leaving both wrists straight.
        partner.upper.getWorldPosition(aim).lerp(partner.lower.getWorldPosition(axis),sign<0 ? .86 : .29);
      }
      group.worldToLocal(aim);
      if (!cue.limping && !cue.escort) aim.z+=.043;
      else aim.x-=.057*sign;
      hand.getWorldPosition(point).lerp(group.localToWorld(aim),weight);
      hand.getWorldQuaternion(goal);
      solveHumanoidLimb(model,bones,side,point);
      if (cue.limping || cue.escort) {
        // Swing the elbow around the shoulder-to-wrist line without
        // moving the contact. The upper arm crosses behind the neck,
        // the lower supporting arm behind the waist.
        arm.upper.getWorldPosition(point);
        hand.getWorldPosition(axis).sub(point).normalize();
        arm.lower.getWorldPosition(aim).sub(point).projectOnPlane(axis).normalize();
        point.set(0,cue.limping ? .76 : -.29,cue.limping ? .71 : 1).applyQuaternion(orientation)
          .projectOnPlane(axis).normalize();
        turn.setFromUnitVectors(aim,point);
        arm.upper.getWorldQuaternion(goal);
        turn.multiply(goal);
        goal.slerp(turn,weight);
        arm.upper.quaternion.copy(arm.upper.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
        hand.getWorldQuaternion(goal);
        axis.copy(arm.axis).applyQuaternion(goal);
        aim.set(sign*.19,cue.limping ? -.96 : .18,cue.limping ? -.36 : .29)
          .normalize().applyQuaternion(orientation);
        goal.premultiply(turn.setFromUnitVectors(axis,aim));
      }
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
    }
  }
  return {restore, arcade, rescue:{sockets,link,grasp}};
}

import type {RecoveryInput,RecoveryPhase} from './SnowRecovery';
export type RecoveryAction='stand'|'push'|'mount'|'reverse'|'approach';
/** Independent touch ownership; cancelled/taken-over pointers cannot keep pushing after release. */
export class SnowRecoveryInput {
 private phase:RecoveryPhase|null=null;
 private holds=new Map<number,RecoveryAction>();
 private pulse=new Map<number,RecoveryAction>();
 setPhase(next:RecoveryPhase|null){
  if(next!==this.phase){this.phase=next;if(!next||next==='crashed'||next==='riding'){this.clear();return;}for(const [id,act] of this.holds){if(!this.allowed(act))this.holds.delete(id);}for(const [id,act] of this.pulse){if(!this.allowed(act))this.pulse.delete(id);}}
 }
 private allowed(action:RecoveryAction){
  if(!this.phase)return false;
  if(action==='stand')return this.phase==='settled';
  if(action==='mount')return this.phase==='pushing';
  if(action==='approach')return this.phase==='approaching';
  return ['standing','pushing','repositioning'].includes(this.phase);
 }
 press(id:number,action:RecoveryAction){
  if(!Number.isInteger(id)||this.holds.has(id)||this.pulse.has(id)||!this.allowed(action))return false;
  if(action==='stand'||action==='mount'){this.pulse.set(id,action);return true;}
  if([...this.holds.values()].includes(action==='push'?'reverse':'push'))return false;
  this.holds.set(id,action);return true;
 }
 release(id:number){this.holds.delete(id);}
 cancel(id:number){this.holds.delete(id);this.pulse.delete(id);}
 clear(){this.holds.clear();this.pulse.clear();}
 /** Only consume after an actual physics tick. Use peek across a substep accumulator. */
 peek():RecoveryInput{const acts=[...this.holds.values(),...this.pulse.values()];return {stand:acts.includes('stand'),push:acts.includes('push'),mount:acts.includes('mount'),reverse:acts.includes('reverse'),approach:acts.includes('approach')};}
 consume(){this.pulse.clear();}
}

import {expect,it,vi} from 'vitest';
import {StreetCareerRuntime} from '../street-career/StreetCareerRuntime';
import {createRoyaleInsertion,selectRoyaleDropTarget} from './royaleInsertion.mjs';

it('keeps the player motor stopped across a visible flight pause/resume and clears no pin',()=>{
 const route=createRoyaleInsertion({surface:()=>0,clearance:()=>true});
 expect(selectRoyaleDropTarget(route,.76,.28)).toBe(true);
 const target=route.target;
 // Run the production lifecycle against the real route, without a WebGL renderer.
 const g=Object.assign(Object.create(StreetCareerRuntime.prototype),{
  ready:true,paused:true,royaleInsertion:route,last:123,
  state:{phase:'active',players:{local:{}}},
  renderer:{suspendGameplayTiming:vi.fn()},pausedRenderBudget:{invalidate:vi.fn()},
  input:{setEnabled:vi.fn()},simulation:{pause:vi.fn(),resume:vi.fn()},
  audio:{suspend:vi.fn()},radio:{setContext:vi.fn()},settings:{volume:0},
  persist:vi.fn(),emit:vi.fn()
 });
 g.pause();
 expect(route.suspended).toBe(true);
 expect(g.input.setEnabled.mock.calls).toEqual([[false]]);
 g.clearRoyaleDropTarget();
 expect(route.target).toBe(target);
 const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
 try{
  g.resume();
  expect(route.suspended).toBe(true);
  hidden.mockReturnValue(false);
  g.resume();
  expect(route.suspended).toBe(false);
  expect(route.target).toBe(target);
  expect(g.last).toBe(0);
  expect(g.paused).toBe(true);
  expect(g.simulation.resume).not.toHaveBeenCalled();
  expect(g.input.setEnabled.mock.calls).toEqual([[false]]);
  expect(g.emit).toHaveBeenCalledTimes(2);
 }finally{hidden.mockRestore();}
});

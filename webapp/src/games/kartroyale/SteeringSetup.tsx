import React from 'react';
import {steeringProfile,type SteeringProfile} from './heldRaceInput.mjs';

export function SteeringSetup({mode,select}:{mode:SteeringProfile;select:(profile:SteeringProfile)=>void}){
 return <label className="kr-setting">
  <span>Touch steering</span>
  <select value={mode} onChange={e=>select(steeringProfile(e.currentTarget.value))}>
   <option value="balanced">Balanced</option>
   <option value="precision">Precision</option>
   <option value="quick">Quick</option>
  </select>
 </label>;
}

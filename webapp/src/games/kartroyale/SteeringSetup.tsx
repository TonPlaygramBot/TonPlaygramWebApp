import React, {useState} from 'react';
import {readSteeringGas,saveSteeringGas,steeringProfile,type SteeringProfile} from './heldRaceInput.mjs';

export function SteeringSetup({mode,select}:{mode:SteeringProfile;select:(profile:SteeringProfile)=>void}){
 const [gas,setGas]=useState(readSteeringGas);
 return <>
  <label className="kr-setting">
   <span>Touch steering</span>
   <select value={mode} onChange={e=>select(steeringProfile(e.currentTarget.value))}>
    <option value="balanced">Balanced</option>
    <option value="precision">Precision</option>
    <option value="quick">Quick</option>
   </select>
  </label>
  <label className="kr-setting kart-steering-gas">
   <span>Gas with steering
    <small>Hold the stick to accelerate. Pull down or lift your thumb to coast.</small>
   </span>
   <input type="checkbox" role="switch" aria-label="Gas with steering" checked={gas}
    onChange={e=>{const enabled=e.currentTarget.checked;saveSteeringGas(enabled);setGas(enabled);}}/>
  </label>
 </>;
}

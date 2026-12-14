import type {LineMode} from './drivingLine.mjs';
import './drivingLine.css';

export const drivingLineKey='racingRoyal.drivingLine';
export function readDrivingLine():LineMode{
 try{
  const mode=localStorage.getItem(drivingLineKey);
  if(mode==='off'||mode==='full')return mode;
 }catch{}
 return 'corners';
}

export function DrivingLineControl({mode,select}:{mode:LineMode;select:(m:LineMode)=>void}){
 return <div className="rr-path-setting">
  <div className="rr-path-picker" role="group" aria-label="Racing line">
   <strong>Racing line</strong>
   {(['off','corners','full'] as const).map((m,i)=>
    <button key={m} type="button" aria-pressed={mode===m} onClick={()=>select(m)}>
     {['Off','Corners','Full'][i]}
    </button>)}
  </div>
  <div className="rr-path-key">
   <span>Follow</span><span>Lift</span><span>Brake</span>
  </div>
 </div>;
}

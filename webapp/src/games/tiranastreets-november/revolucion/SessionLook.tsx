import {useCallback} from 'react';
import {CameraSurface} from '../CameraSurface';
import {resetCameraFraming, turnCamera, zoomCamera, type SessionCamera} from './sessionCamera.mjs';
import './viewControls.css';

// Both touch surfaces use the same standard response, including after a pinch.
export const dragScale = (zoom: number, span = Math.min(window.innerWidth, window.innerHeight)) =>
  2.5 / Math.max(320, span) / Math.max(1, zoom);

export function SessionLook({camera}:{camera:SessionCamera}){
  const zoom=useCallback((scale:number)=>zoomCamera(camera,scale),[camera]);
  return <CameraSurface owner={camera} mode={camera.kind} className="rv-view-drag"
    zoom={zoom} reset={()=>resetCameraFraming(camera)}
    drag={(e,point,{portrait,calm,span})=>{
      if(point.rebase)return;
      const scale=dragScale(camera.zoom,span);
      const gain=portrait&&!calm&&camera.kind==='first'&&!camera.arcade?1.5:1;
      turnCamera(camera,(e.clientX-point.x)*scale*gain,(point.y-e.clientY)*scale*.7);
    }}/>;
}

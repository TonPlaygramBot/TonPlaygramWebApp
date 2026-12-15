import type {streetOpticalView} from './street-career/streetOpticalView.mjs';
import './optical-sight.css';

// Render one passive centre marker. Scene prop visibility is independent
// of the visual mode and never decides which UI layer to show.
export function CameraOverlay({view}:{view:ReturnType<typeof streetOpticalView>}){
 // Keep the same element mounted when the camera changes magnification.
 return <>
   {(view.mode==='scope'||view.mode==='binoculars')&&<OpticalSight zoom={view.zoom} mode={view.mode}/>}
   {view.mode!=='binoculars'&&<i className="tsc-reticle" aria-hidden="true"/>}
 </>;
}

export function OpticalSight({zoom,mode='scope'}:{zoom:number;mode?:'scope'|'binoculars'}){
 return <div className={`optical-sight optical-sight--${mode}`} aria-label={mode==='binoculars'?'Binocular view':'Optical scope'}>
   <div className="optical-sight-lens"/><span>{zoom}×</span>
 </div>;
}

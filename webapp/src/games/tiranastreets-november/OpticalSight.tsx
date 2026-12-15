import type {streetOpticalView} from './street-career/streetOpticalView.mjs';
import './optical-sight.css';

// Render one passive centre marker. Scene prop visibility is independent
// of the visual mode and never decides which UI layer to show.
export function CameraOverlay({view,compact}:{view:ReturnType<typeof streetOpticalView>;compact:boolean}){
 if(view.mode==='scope'||view.mode==='binoculars')return <OpticalSight zoom={view.zoom} mode={view.mode}/>;
 return <div className={'tsc-reticle'+(compact?' is-aim':'')} aria-hidden="true"><i/><i/></div>;
}

export function OpticalSight({zoom,mode='scope'}:{zoom:number;mode?:'scope'|'binoculars'}){
 return <div className={`optical-sight optical-sight--${mode}`} aria-label={mode==='binoculars'?'Binocular view':'Optical scope'}>
   <div className="optical-sight-lens">{mode==='scope'&&<><i/><b/></>}</div><span>{zoom}×</span>
 </div>;
}

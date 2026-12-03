import './optical-sight.css';
export function OpticalSight({zoom,mode='scope'}:{zoom:number;mode?:'scope'|'binoculars'}){
 return <div className={`optical-sight optical-sight--${mode}`} aria-label={mode==='binoculars'?'Binocular view':'Optical scope'}>
   <div className="optical-sight-lens">{mode==='scope'&&<><i/><b/></>}</div><span>{zoom}×</span>
 </div>;
}

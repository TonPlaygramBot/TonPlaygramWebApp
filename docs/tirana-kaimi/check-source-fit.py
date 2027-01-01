"""Recompute the published approximate alignment from retained outlines and manual exterior roof annotations.
No source photographs, private plans or fitted texture data are read."""
import json, math
from pathlib import Path
import numpy as np
d=json.loads(Path(__file__).with_name('source-fit-qa.json').read_text())
def centroid(q):
 a=q[:,0]*np.roll(q[:,1],-1)-q[:,1]*np.roll(q[:,0],-1)
 return ((q+np.roll(q,-1,axis=0))*a[:,None]).sum(0)/(3*a.sum())
params=np.array(d['camera_approximate'])
loc=params[:3]; yaw,pitch,roll,fl=params[3:]
fo=np.array([math.sin(yaw)*math.cos(pitch),math.sin(pitch),math.cos(yaw)*math.cos(pitch)])
ri=np.cross(fo,[0,1,0]);ri/=np.linalg.norm(ri);up=np.cross(ri,fo)
ri0=ri.copy();ri=math.cos(roll)*ri+math.sin(roll)*up;up=-math.sin(roll)*ri0+math.cos(roll)*up
for r in d['results']:
 k=r['id'];p=np.array(next(o['retained_outline_cm'] for o in d['osm_records'] if o['id']==k))/100
 source=centroid(np.array(d['source_roof_perimeter_px'][k]))
 x,z=centroid(p);v=np.array([x-2500,d['center_dem_m'][k]-150+d['model_floor_height_estimate_m'],z-245])-loc
 proj=np.array([500+fl*(v@ri)/(v@fo),400-fl*(v@up)/(v@fo)])
 err=float(np.linalg.norm(proj-source));assert abs(err-r['centroid_error_px'])<1e-6
 print(k,r['type'],round(err,4))

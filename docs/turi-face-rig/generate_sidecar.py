#!/usr/bin/env python3
"""Build bounded sparse morphs for the exact canonical Turi c99d2b79 head.
Uses the local rendered landmark/raycast capture, not another person or a template.
Usage: python generate_sidecar.py turi-head-geometry.json turi-face-rig.bin
"""
import sys,json,struct,numpy as np,itertools,hashlib
from pathlib import Path
src=Path(sys.argv[1]);dest=Path(sys.argv[2]);d=json.loads(src.read_text())
p=np.array(d['positions'],dtype=np.float64).reshape(-1,3);tri=np.array(d['indices'],dtype=np.int32).reshape(-1,3)
assert len(p)==130154 and len(tri)==96102
L={int(k):np.array(v['raw']) for k,v in d['landmarks'].items()}
names=['browInnerUp','browDownLeft','browDownRight','mouthSmileLeft','mouthSmileRight','eyeSquintLeft','eyeSquintRight','mouthPucker','mouthPressLeft','mouthPressRight']
N=np.cross(p[tri[:,1]]-p[tri[:,0]],p[tri[:,2]]-p[tri[:,0]]);n2=np.sum(N*N,axis=1);valid=n2>1e-18
def bump(center,radii):
 r=np.sum(((p-center)/radii)**2,axis=1);return np.maximum(0,1-r)**3
def local(i,radii,shift):
 assert L[i][2]>.03,(i,L[i])
 return bump(L[i],np.array(radii))[:,None]*np.array(shift)
mouthMid=(L[13]+L[14])/2
def raw_shape(name):
 v=np.zeros_like(p);left=name.endswith('Left');s=1 if left else -1
 if name=='browInnerUp':
  for i in [55,285,65,295]:v+=local(i,[.026,.024,.021],[0,.0022 if i in (55,285) else .0010,.0005])
 elif name.startswith('browDown'):
  for i in ([285,295]if left else [55,65]):v+=local(i,[.024,.021,.020],[-s*.0012,-.0017,.0002])
 elif name.startswith('mouthSmile'):
  i=291 if left else 61;v+=local(i,[.030,.024,.026],[s*.0024,.0047,.0008])
  v+=local(425 if left else 205,[.027,.025,.026],[0,.0013,.0007])
 elif name.startswith('eyeSquint'):
  u,l=([386,374]if left else [159,145]);center=(L[u]+L[l])/2
  w=bump(center,[.025,.018,.021]);v[:,1]+=(center[1]-p[:,1])*.27*w
 elif name=='mouthPucker':
  w=bump(mouthMid,[.044,.022,.025]);v[:,0]+=(mouthMid[0]-p[:,0])*.20*w;v[:,2]+=.0028*w
  # Mouth remains anatomically closed; this is a pucker, not an open O/U.
 elif name.startswith('mouthPress'):
  center=(L[312]+L[317])/2 if left else (L[82]+L[87])/2
  w=bump(center,[.024,.020,.025]);v[:,1]+=(mouthMid[1]-p[:,1])*.17*w;v[:,2]-=.00165*w
 return np.clip(v,-.006,.006)
def ratio(v):
 q=p+v;M=np.cross(q[tri[:,1]]-q[tri[:,0]],q[tri[:,2]]-q[tri[:,0]])
 return float(np.min(np.sum(N[valid]*M[valid],axis=1)/n2[valid]))
def quantize(v):return np.round(v*1e6).astype(np.int16)
values={};reports=[]
for name in names:
 raw=raw_shape(name)
 scale=1.
 def evaluate(k):
  q=quantize(raw*k);actual=q.astype(np.float64)*1e-6
  return min(ratio(actual*t)for t in (.25,.5,.75,1))
 if evaluate(scale)<.42:
  lo,hi=0.,1.
  for _ in range(8):
   mid=(lo+hi)/2
   if evaluate(mid)>=.42:lo=mid
   else:hi=mid
  scale=lo
 q=quantize(raw*scale);actual=q.astype(np.float64)*1e-6;r=evaluate(scale)
 assert scale>=1/64,name
 ids=np.flatnonzero(np.any(q!=0,axis=1));assert len(ids)>20 and np.max(np.abs(q))>=250,(name,scale,np.max(np.abs(q)))
 values[name]=actual;reports.append({'name':name,'scale':scale,'vertices':int(len(ids)),'maxMm':float(np.max(np.linalg.norm(actual,axis=1))*1000),'minTriangleRatio':r,'indices':ids,'deltas':q[ids]})
# Representative runtime emotions, coarticulation and strongest paired expressions.
poses=[
 {'mouthSmileLeft':1,'mouthSmileRight':1},
 {'browDownLeft':1,'browDownRight':1},
 {'eyeSquintLeft':1,'eyeSquintRight':1},
 {'mouthPressLeft':1,'mouthPressRight':1},
 {'browInnerUp':.8,'mouthSmileLeft':.65,'mouthSmileRight':.65,'eyeSquintLeft':.4,'eyeSquintRight':.4},
 {'browDownLeft':.65,'browDownRight':.65,'mouthPressLeft':.5,'mouthPressRight':.5,'eyeSquintLeft':.25,'eyeSquintRight':.25},
 {'browInnerUp':.5,'mouthPucker':.75},
 {'mouthPucker':.5,'mouthPressLeft':.45,'mouthPressRight':.45},
 {'mouthSmileLeft':.55,'mouthSmileRight':.55,'mouthPucker':.4},
 {'browInnerUp':.4,'browDownLeft':.3,'eyeSquintLeft':.2},
]
minimum=1.;count=0
for pose in poses:
 for scale in (.25,.5,.75,1):
  v=sum((values[k]*x*scale for k,x in pose.items()),np.zeros_like(p));minimum=min(minimum,ratio(v));count+=1
assert minimum>0,minimum
buf=bytearray(struct.pack('<4sHHII',b'TPGF',1,len(names),len(p),len(tri)*3))
for i,r in enumerate(reports):
 ids=r.pop('indices').astype('<u4');delta=r.pop('deltas').astype('<i2')
 buf.extend(struct.pack('<HHI',i,0,len(ids)));buf.extend(ids.tobytes());buf.extend(delta.tobytes())
dest.write_bytes(buf)
samples=[0,199,4201,16001,40001,70001,100001,130153]
report={'assetSha256':'c99d2b79bfce81d707e347d39ed71fb143d347acedb1bd714ca0f4a6128870fa','sidecarSha256':hashlib.sha256(buf).hexdigest(),'bytes':len(buf),'vertices':len(p),'indexCount':len(tri)*3,'targets':reports,'testedBlends':count,'minBlendRatio':minimum,'shapeCPUBytes':len(names)*len(p)*3*4,'estimatedGPUTextureBytes':len(names)*len(p)*4*4,'fingerprint':[(int(i),p[i].tolist())for i in samples]}
dest.with_suffix('.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))

# Reproducible dev-only bake. Requires NumPy and SciPy, never a runtime dependency.
from scipy.spatial import cKDTree
import numpy as np,struct,json,sys,hashlib,base64
if len(sys.argv)!=2:
 raise SystemExit('Usage: python tools/blender/bake_turi_symmetry.py path/to/turi.glb')
p=sys.argv[1]
with open(p,'rb') as source:
 if hashlib.file_digest(source,'sha256').hexdigest()!='15aa91bb5206589087df60e47911f3b64ec1d95b4e380a685b3b025f21446f02':
  raise SystemExit('This bake is pinned to the original checked Turi asset.')
with open(p,'rb') as f:
 f.read(12);n=struct.unpack('<I',f.read(4))[0];f.read(4);d=json.loads(f.read(n));n=struct.unpack('<I',f.read(4))[0];f.read(4);data=f.read(n)
def attr(i):
 a=d['accessors'][i];b=d['bufferViews'][a['bufferView']]
 return np.ndarray((a['count'],3),dtype='<f4',buffer=data,offset=b.get('byteOffset',0)+a.get('byteOffset',0),strides=(b.get('byteStride',12),4)).astype(float)
def cubic(t):
 t=np.clip(t,0,1); return t*t*(3-2*t)
def tapered(pos):
 pos=pos.copy(); x,y,z=pos.T
 t=cubic((y-1.528)/.04); q=cubic((y-1.593)/.095)
 return np.stack((.00038+(x-.00038)*(1-t*(.14-.065*q)),y-.11*np.maximum(0,y-1.528)*t,.0021+(z-.0021)*(1-.052*t)),axis=1)
raw=np.unique(np.round(attr(d['meshes'][0]['primitives'][1]['attributes']['POSITION']),7),axis=0)
warped=tapered(raw)
axis=.00038
target=warped.copy();target[:,0]=2*axis-target[:,0]
td,ti=cKDTree(warped).query(target,k=1)
shift=warped[ti].copy();shift[:,0]=2*axis-shift[:,0];shift=(shift-warped)*.5
mask=(warped[:,1]>1.532)&(td<.012)
from scipy.interpolate import RegularGridInterpolator
lo=np.array([-.094,1.528,-.114]);step=np.array([.012,.012,.015]);dims=np.array([17,18,17])
coords=[lo[k]+step[k]*np.arange(dims[k]) for k in range(3)]
grid=np.stack(np.meshgrid(*coords,indexing='ij'),axis=-1).reshape(-1,3)
dd,di=cKDTree(warped[mask]).query(grid,k=20)
w=np.exp(-np.square(dd/.013)); blended=(w[:,:,None]*shift[mask][di]).sum(axis=1)/(w.sum(axis=1)[:,None]+1e-8)
blended*=np.clip(1-dd[:,:1]/.046,0,1)*cubic((grid[:,1:2]-1.528)/.038)
encoded=np.clip(np.round(blended.reshape(tuple(dims)+(3,))/.000075),-127,127).astype('int8')
interp=RegularGridInterpolator(coords,encoded*.000075,bounds_error=False,fill_value=0.)
after=warped+interp(warped)
check=(warped[:,1]>1.555)&(warped[:,1]<1.697)
for name,v in [('baseline',warped),('refined',after)]:
 mirrored=v.copy();mirrored[:,0]=2*axis-mirrored[:,0]
 dist,_=cKDTree(v).query(mirrored[check])
 print(name,'mirrored surface error mm',np.quantile(dist,[.5,.9,.95,.99])*1000,file=sys.stderr)
print('max displacement mm',np.max(np.linalg.norm(after-warped,axis=1))*1000,file=sys.stderr)
print(base64.b64encode(encoded.tobytes()).decode())

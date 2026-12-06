"""Extract root-motion-free foot paths from Quaternius Standard GLB, CC0 1.0."""
import bisect,hashlib,json,math,struct,sys
from pathlib import Path

source=Path(sys.argv[1]).read_bytes()
assert source[:4]==b'glTF'
size,kind=struct.unpack_from('<II',source,12)
assert kind==0x4E4F534A
g=json.loads(source[20:20+size])
binary=28+size
nodes=g['nodes']
parents={j:i for i,n in enumerate(nodes) for j in n.get('children',[])}
def norm(q):
 d=math.sqrt(sum(a*a for a in q));return [v/d for v in q]
def mul(a,b):
 x,y,z,w=a; X,Y,Z,W=b
 return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]
def rotate(q,v):
 return mul(mul(q,[*v,0]),[-q[0],-q[1],-q[2],q[3]])[:3]
def read(i,width):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
 assert not a.get('sparse') and a['componentType']==5126 and v['buffer']==0
 offset=binary+v.get('byteOffset',0)+a.get('byteOffset',0)
 stride=v.get('byteStride',width*4)
 return [struct.unpack_from('<'+'f'*width,source,offset+j*stride) for j in range(a['count'])]
def sample(track,t,is_rotation):
 ts,frames=track
 i=max(0,min(len(ts)-2,bisect.bisect_right(ts,t)-1))
 if len(ts)==1:return frames[0]
 a,b=frames[i],frames[i+1]
 mix=max(0,min(1,(t-ts[i])/(ts[i+1]-ts[i])))
 if is_rotation and sum(x*y for x,y in zip(a,b))<0:b=[-x for x in b]
 out=[x+(y-x)*mix for x,y in zip(a,b)]
 return norm(out) if is_rotation else out


assert hashlib.sha256(source).hexdigest()=='0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43'
animation=next(a for a in g['animations'] if a['name']=='ClimbUp_1m_RM')
ids={n['name']:i for i,n in enumerate(nodes) if 'name' in n}
channels={}
for c in animation['channels']:
 i,path=c['target']['node'],c['target']['path']
 if i==ids['root'] or path not in ('translation','rotation'):continue
 s=animation['samplers'][c['sampler']]
 assert s.get('interpolation','LINEAR')=='LINEAR'
 channels[i,path]=([t[0] for t in read(s['input'],1)],read(s['output'],4 if path=='rotation' else 3))
duration=max(ts[-1] for ts,_ in channels.values())
rows=[]
for frame in range(21):
 t=frame*duration/20
 cache={}
 def position(i):
  if i in cache:return cache[i]
  n=nodes[i]
  assert 'matrix' not in n and all(abs(x-1)<1e-5 for x in n.get('scale',[1,1,1]))
  q=sample(channels[i,'rotation'],t,True) if (i,'rotation') in channels else n.get('rotation',[0,0,0,1])
  p=sample(channels[i,'translation'],t,False) if (i,'translation') in channels else n.get('translation',[0,0,0])
  if i in parents:
   b,r=position(parents[i])
   p=[u+v for u,v in zip(b,rotate(r,p))]
   q=norm(mul(r,q))
  cache[i]=(p,q)
  return p,q
 h=position(ids['pelvis'])[0]
 row=[]
 for k in ('hand_l','hand_r','foot_l','foot_r','Head'):
  x,y,z=[a-b for a,b in zip(position(ids[k])[0],h)]
  if k=='Head':row.append(math.atan2(z,y))
  else:row.extend((x,y,z))
 rows.append([round(v,5) for v in row])
print('// Quaternius Universal Animation Library 2 Standard (CC0); see TURI-VAULT-LICENSE.md.')
print('export default '+json.dumps(rows,separators=(',',':'))+';')

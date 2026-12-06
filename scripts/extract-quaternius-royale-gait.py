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
selected={'Walk_Loop':'walk','Crouch_Fwd_Loop':'crouch','Jog_Fwd_Loop':'jog','Sprint_Loop':'sprint'}
feet={side:next(i for i,n in enumerate(nodes) if n.get('name')=='DEF-foot.'+c) for side,c in [('left','L'),('right','R')]}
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

result={}
for animation in g['animations']:
 if animation['name'] not in selected:continue
 channels={}
 for c in animation['channels']:
  n,path=c['target']['node'],c['target']['path']
  if path not in ('translation','rotation'):continue
  s=animation['samplers'][c['sampler']]
  assert s.get('interpolation','LINEAR')=='LINEAR'
  channels[n,path]=([t[0] for t in read(s['input'],1)],read(s['output'],4 if path=='rotation' else 3))
 duration=max(ts[-1] for ts,_ in channels.values())
 paths={k:[] for k in feet}
 for frame in range(33):
  t=duration*frame/32; cache={}
  def transform(i):
   if i in cache:return cache[i]
   n=nodes[i]
   assert 'matrix' not in n and all(abs(x-1)<1e-5 for x in n.get('scale',[1,1,1]))
   q=sample(channels[i,'rotation'],t,True) if (i,'rotation') in channels else n.get('rotation',[0,0,0,1])
   # All root translations are discarded, as are all root turns.
   p=sample(channels[i,'translation'],t,False) if (i,'translation') in channels else n.get('translation',[0,0,0])
   if i not in parents:
    pair=(p,q)
   else:
    if n.get('name')=='root':p=n.get('translation',[0,0,0]);q=n.get('rotation',[0,0,0,1])
    base,rotation=transform(parents[i])
    pair=([a+b for a,b in zip(base,rotate(rotation,p))],norm(mul(rotation,q)))
   cache[i]=pair
   return pair
  for side,joint in feet.items():paths[side].append(transform(joint)[0])
 tracks={}
 for side,points in paths.items():
  center=[(max(p[j] for p in points)+min(p[j] for p in points))/2 for j in range(3)]
  ground=min(p[1] for p in points)
  raw=[[round(p[0]-center[0],5),round(max(0,p[1]-ground),5),round(p[2]-center[2],5)] for p in points]
  # The source is a looping clip; seal exporter rounding at the seam.
  raw[-1]=raw[0]
  tracks[side]=raw
 result[selected[animation['name']]]={'source':animation['name'],'duration':round(duration,6),'tracks':tracks}
assert set(result)==set(selected.values())
print('// CC0 Quaternius Universal Animation Library Standard: only extracted foot trajectories.')
print('export const ROYALE_GAIT_SOURCE_SHA256 = '+json.dumps(hashlib.sha256(source).hexdigest())+';')
print('export const ROYALE_GAIT_CLIPS = '+json.dumps(result,separators=(',',':'))+';')

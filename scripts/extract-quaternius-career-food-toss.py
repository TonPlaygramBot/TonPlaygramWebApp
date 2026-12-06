import struct,json,sys,math,hashlib
from pathlib import Path
p=Path(sys.argv[1]).read_bytes()
sz,tag=struct.unpack_from('<II',p,12)
assert p[:4]==b'glTF' and tag==0x4e4f534a
j=json.loads(p[20:20+sz]); start=28+sz
nodes=j['nodes']; parents={child:i for i,n in enumerate(nodes) for child in n.get('children',[])}
clip=next(a for a in j['animations'] if a['name']=='OverhandThrow')
tracks={}
def read(i,w):
 a=j['accessors'][i]; b=j['bufferViews'][a['bufferView']]
 assert a['componentType']==5126 and b['buffer']==0 and not a.get('sparse')
 z=start+b.get('byteOffset',0)+a.get('byteOffset',0)
 return [struct.unpack_from('<'+'f'*w,p,z+k*b.get('byteStride',w*4)) for k in range(a['count'])]
for c in clip['channels']:
 n=c['target']['node']; path=c['target']['path']; s=clip['samplers'][c['sampler']]
 if path not in ('translation','rotation','scale'):continue
 t=read(s['input'],1)
 assert s.get('interpolation','LINEAR')=='LINEAR' and len(t)==41 and all(abs(time[0]-i/30)<1e-6 for i,time in enumerate(t))
 tracks[n,path]=read(s['output'],4 if path=='rotation' else 3)
def mul(a,b):
 x,y,z,w=a; X,Y,Z,W=b
 return (w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z)
hand=next(i for i,n in enumerate(nodes) if n['name']=='hand_r')
upper=next(i for i,n in enumerate(nodes) if n['name']=='upperarm_r')
def calc(f):
 pos=(0,0,0)
 # hand translation and tracked ancestor scales/rotations, but only from shoulder to hand.
 i=hand
 while True:
  n=nodes[i]
  def at(k,default):return tracks[i,k][f] if (i,k) in tracks else n.get(k,default)
  s=at('scale',(1,1,1)); q=at('rotation',(0,0,0,1))
  r=mul(mul(q,(*(x*y for x,y in zip(pos,s)),0)),(-q[0],-q[1],-q[2],q[3]))[:3]
  t=(0,0,0) if i==upper else at('translation',(0,0,0))
  pos=tuple(x+y for x,y in zip(r,t))
  if i==upper:break
  i=parents[i]
 # Rest-pose shoulder parents orient the upper-arm-parent space into rig space.
 i=parents[upper]
 while i in parents:
  q=nodes[i].get('rotation',(0,0,0,1))
  pos=mul(mul(q,(*pos,0)),(-q[0],-q[1],-q[2],q[3]))[:3]
  i=parents[i]
 return pos
base=calc(40)
samples=[[round(x-y,5) for x,y in zip(calc(f),base)] for f in range(10,41)]
print('// Quaternius UAL2 Standard (CC0), OverhandThrow follow-through, no root motion.')
print('export const FOOD_TOSS_SOURCE_SHA256='+json.dumps(hashlib.sha256(p).hexdigest())+';')
print('export const FOOD_TOSS_WRIST='+json.dumps(samples,separators=(',',':'))+';')

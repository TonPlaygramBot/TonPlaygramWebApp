"""Extract allowlisted presentation-only shoulder/spine tracks from Quaternius UAL1 (CC0).
Usage: python scripts/extract-quaternius-royale-motion.py path/to/original.glb > output.mjs
"""
import hashlib, json, math, struct, sys
from pathlib import Path

source=Path(sys.argv[1]).read_bytes()
traversal="--traversal" in sys.argv[2:]
athletic="--athletic" in sys.argv[2:]
assert source[:4]==b'glTF'
size,tag=struct.unpack_from('<II',source,12)
assert tag==0x4e4f534a
g=json.loads(source[20:20+size])
binary_at=28+size
nodes=g['nodes']
parents={child:idx for idx,n in enumerate(nodes) for child in n.get('children',[])}
allow={'DEF-spine.002':'spine1','DEF-spine.003':'spine2','DEF-shoulder.L':'leftshoulder','DEF-shoulder.R':'rightshoulder','DEF-upper_arm.L':'leftarm','DEF-upper_arm.R':'rightarm'}
if athletic:allow={'spine_02':'spine1','spine_03':'spine2','clavicle_l':'leftshoulder','clavicle_r':'rightshoulder','upperarm_l':'leftarm','upperarm_r':'rightarm'}
selected={'NinjaJump_Start':'takeoff','NinjaJump_Idle_Loop':'air'} if athletic else {'Jump_Land':'land','Crouch_Idle_Loop':'crouch'} if traversal else {'Pistol_Idle_Loop':'idle','Pistol_Aim_Neutral':'aim','Pistol_Reload':'reload'}

def mul(a,b):
    x,y,z,w=a; X,Y,Z,W=b
    return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]

def inv(q):return [-q[0],-q[1],-q[2],q[3]]
def qnorm(q):return [x/math.sqrt(sum(y*y for y in q)) for x in q]
def bind(i):
    n=nodes[i]
    assert 'matrix' not in n
    q=n.get('rotation',[0,0,0,1])
    return mul(bind(parents[i]),q) if i in parents else q

def read(idx,width):
    a=g['accessors'][idx]
    v=g['bufferViews'][a['bufferView']]
    assert a['componentType']==5126 and a['type']=={1:'SCALAR',4:'VEC4'}[width] and v['buffer']==0
    assert not a.get('sparse')
    pos=binary_at+v.get('byteOffset',0)+a.get('byteOffset',0)
    stride=v.get('byteStride',4*width)
    return [list(struct.unpack_from('<'+'f'*width,source,pos+i*stride)) for i in range(a['count'])]

idle=next((clip for clip in g['animations'] if clip.get('name')=='Pistol_Idle_Loop'),None)
idle_start={}
for c in idle['channels'] if idle else []:
    id=c['target']['node']
    if c['target']['path']=='rotation' and nodes[id].get('name') in allow:
        idle_start[id]=read(idle['samplers'][c['sampler']]['output'],4)[0]
out={}
for clip in g['animations']:
    if clip.get('name') not in selected:continue
    tracks={}
    for c in clip['channels']:
        target=c['target']; k=target['node']
        key=allow.get(nodes[k].get('name'))
        if not key or target['path']!='rotation':continue
        s=clip['samplers'][c['sampler']]
        assert s.get('interpolation','LINEAR')=='LINEAR'
        t=[x[0] for x in read(s['input'],1)]
        qs=read(s['output'],4)
        # Source local delta -> source rig frame, then apply to target rig frame at runtime.
        basis=qnorm(bind(k))
        relative=[qnorm(mul(mul(basis,mul(inv(qnorm(idle_start[k] if clip["name"]=="Pistol_Aim_Neutral" else qs[-1] if clip["name"]=="Jump_Land" else qs[0])),qnorm(q))),inv(basis))) for q in qs]
        tracks[key]=[[round(v,6) for v in t],[[(round(v,6) or 0) for v in q] for q in relative]]
    assert set(tracks)==set(allow.values())
    out[selected[clip['name']]]={'source':clip['name'],'duration':max(t[0][-1] for t in tracks.values()),'tracks':tracks}
assert set(out)==set(selected.values())
print('// Quaternius Universal Animation Library Standard (CC0 1.0). Extracted skeletal rotation deltas only.')
print('export const QUATERNIUS_ROYALE_SOURCE_SHA256 = '+json.dumps(hashlib.sha256(source).hexdigest())+';')
print(('export const QUATERNIUS_ROYALE_ATHLETIC = ' if athletic else 'export const QUATERNIUS_ROYALE_TRAVERSAL = ' if traversal else 'export const QUATERNIUS_ROYALE_CLIPS = ')+json.dumps(out,separators=(',',':'))+';')

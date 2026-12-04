from pathlib import Path
from PIL import Image
import io,struct,json
out=bytearray()
j=dict(asset={'version':'2.0','generator':'TonPlayGram CC0 ground cover packer'},scenes=[{'nodes':[]}],scene=0,nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],bufferViews=[],accessors=[],buffers=[])
def view(buf, props={}):
 while len(out)%4: out.append(0)
 k=len(j['bufferViews']);j['bufferViews'].append(dict(props,buffer=0,byteOffset=len(out),byteLength=len(buf)));out.extend(buf);return k
for k,(n,variants) in enumerate([('grass_bermuda_01',[(3,'grass-a'),(6,'grass-b'),(17,'grass-c')]),('weed_plant_02',[(2,'weed-a')])]):
 s=json.loads(Path(n+'.gltf').read_bytes()); raw=Path(n+'.bin').read_bytes()
 im=Image.open(n+'-diff.jpg').convert('RGB')
 im.putalpha(Image.open(n+'-alpha.png').convert('L').resize(im.size))
 im=im.resize((256,256),Image.Resampling.LANCZOS)
 b=io.BytesIO(); im.save(b,format='PNG',optimize=True)
 j['images'].append(dict(bufferView=view(b.getvalue()),mimeType='image/png'))
 j['textures'].append(dict(source=k,sampler=0))
 mat=dict(doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=k),metallicFactor=0,roughnessFactor=.94))
 mat.update(alphaMode='MASK',alphaCutoff=.40 if k else .27)
 j['materials'].append(mat)
 def copy(ai):
  a=s['accessors'][ai].copy();v=s['bufferViews'][a['bufferView']];beg=v.get('byteOffset',0)
  a['bufferView']=view(raw[beg:beg+v['byteLength']],{key:v[key] for key in ('byteStride','target') if key in v});aid=len(j['accessors']);j['accessors'].append(a);return aid
 for ix,label in variants:
  p=s['meshes'][ix]['primitives'][0]
  node=len(j['nodes']);j['nodes'].append(dict(name=label,mesh=node));j['scenes'][0]['nodes'].append(node)
  j['meshes'].append(dict(primitives=[dict(attributes={a:copy(p['attributes'][a]) for a in ('POSITION','NORMAL','TEXCOORD_0')},indices=copy(p['indices']),material=k)]))
while len(out)%4:out.append(0)
j['buffers']=[dict(byteLength=len(out))];b=json.dumps(j,separators=(',',':')).encode();b+=b' '*(-len(b)%4)
Path('tirana-ground-cover-v1.glb').write_bytes(struct.pack('<IIIII',0x46546c67,2,28+len(b)+len(out),len(b),0x4e4f534a)+b+struct.pack('<II',len(out),0x004e4942)+out)

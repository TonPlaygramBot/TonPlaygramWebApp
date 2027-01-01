import bpy, math, json, sys
from mathutils import Vector
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:];source=Path(args[0]);out=Path(args[1]);a=json.loads(source.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene
for i,m in enumerate(a['meshes']):
 xyz=m['xyz'];ind=m['index'];colors=m['colors'];vs=[(xyz[j],xyz[j+2],xyz[j+1]) for j in range(0,len(xyz),3)];fs=[tuple(ind[j:j+3]) for j in range(0,len(ind),3)]
 me=bpy.data.meshes.new('Exact mapped renderer mesh '+str(i));me.from_pydata(vs,[],fs);me.update();ob=bpy.data.objects.new(me.name,me);s.collection.objects.link(ob)
 ca=me.color_attributes.new(name='sourceRGB',type='FLOAT_COLOR',domain='POINT')
 for k,v in enumerate(ca.data):v.color=tuple(colors[k*3:k*3+3])+ (1.,)
 mat=bpy.data.materials.new('Geometry diagnostic '+str(i));mat.use_nodes=True
 n=mat.node_tree.nodes;bs=n.get('Principled BSDF');v=n.new('ShaderNodeVertexColor');v.layer_name='sourceRGB';mat.node_tree.links.new(v.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=m['roughness'];bs.inputs['Metallic'].default_value=m['metalness'];me.materials.append(mat)
# Neutral stage, not city assets. Same view for both model variants.
bpy.ops.mesh.primitive_plane_add(size=600,location=(0,0,-.25));floor=bpy.context.object;mat=bpy.data.materials.new('Neutral stage');mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.25,.27,.30,1);bs.inputs['Roughness'].default_value=.92;floor.data.materials.append(mat)
s.world=bpy.data.worlds.new('Diagnostic studio');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.73,.82,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.6
def point(o,v):o.rotation_euler=(Vector(v)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(-130,-80,165));l=bpy.context.object;l.data.energy=1600000;l.data.shape='DISK';l.data.size=110;point(l,(0,0,0))
bpy.ops.object.light_add(type='SUN',location=(60,-75,130));l=bpy.context.object;l.data.energy=1.8;l.data.angle=math.radians(12);point(l,(0,0,0))
vs=[v for b in a['rows'] if b['id'] in ['1184315630','1184315631'] for v in b['p']]
cx=sum(p[0] for p in vs)/len(vs)-a['center']['x'];cy=-(sum(p[1] for p in vs)/len(vs)-a['center']['z'])
target=Vector((cx,cy,13.5));camera=target+Vector((-118,18,72))
bpy.ops.object.camera_add(location=camera);c=bpy.context.object;c.data.type='ORTHO';c.data.ortho_scale=108;c.data.clip_end=1000;point(c,target);s.camera=c
s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False;s.render.threads_mode='FIXED';s.render.threads=2;s.render.resolution_x=1200;s.render.resolution_y=800;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.filepath=str(out);s.view_settings.view_transform='AgX'
bpy.ops.render.render(write_still=True)
from bpy_extras.object_utils import world_to_camera_view
labels={}
for b in a['rows']:
 if b['id'] in ['1184315630','1184315631']:
  px=sum(v[0] for v in b['p'])/len(b['p'])-a['center']['x'];pz=sum(v[1] for v in b['p'])/len(b['p'])-a['center']['z'];q=world_to_camera_view(s,c,Vector((px,-pz,b['h']+1)))
  labels[b['id']]=[float(q.x*1200),float((1-q.y)*800)]
out.with_suffix('.labels.json').write_text(json.dumps(labels))

"""Original two-sided pharmacists' and barbers' projecting signs, Blender 4.3+."""
import bpy, math, os
from mathutils import Vector
from math import pi, sin, cos
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def material(name,rgb,emission=False):
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=(*rgb,1)
 n.inputs['Roughness'].default_value=.34 if emission else .58
 if emission:
  n.inputs['Emission Color'].default_value=(*rgb,1);n.inputs['Emission Strength'].default_value=.26
 return m
body=material('Powder coated mounts',(.035,.043,.045))
green=material('Pharmacy glass',(.015,.75,.24),True)
white=material('Barber diffuser',(.85,.88,1),True)
red=material('Barber crimson',(.8,.035,.055))
blue=material('Barber blue',(.035,.18,.62))
def block(n,xyz,s,m,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
 o=bpy.context.object;o.name=n;o.dimensions=s
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Small rolled edge','BEVEL');mod.width=bevel;mod.segments=2
  bpy.ops.object.modifier_apply(modifier=mod.name)
 o.data.materials.append(m);return o
def cylinder(n,xyz,r,d,m):
 bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=d,location=xyz);o=bpy.context.object;o.name=n;o.data.materials.append(m);return o
def join(n,arr):
 bpy.ops.object.select_all(action='DESELECT')
 for a in arr:a.select_set(True)
 bpy.context.view_layer.objects.active=arr[0]
 bpy.ops.object.join();o=bpy.context.object
 bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR');o.name=n
def stripes(n,phase,material):
 vs=[];faces=[]
 for i in range(25):
  a=2*pi*1.55*i/24+phase;z=.105+i*.49/24
  for dz in [0,.048]:
   vs.append((.102*cos(a),.232+.102*sin(a),z+dz))
 for i in range(24):faces.append((i*2,i*2+2,i*2+3,i*2+1))
 mesh=bpy.data.meshes.new(n);mesh.from_pydata(vs,[],faces);mesh.update()
 o=bpy.data.objects.new(n,mesh);bpy.context.collection.objects.link(o);o.data.materials.append(material);return o
join('Pharmacy_Housing',[block('mount',(0,.049,.285),(.082,.098,.42),body,.01),block('cross arm',(0,.245,.28),(.112,.37,.126),body,.014),block('cross stem',(0,.245,.28),(.112,.142,.382),body,.014)])
join('Pharmacy_Glass',[block('arm lens',(0,.245,.28),(.118,.338,.10),green,.008),block('stem lens',(0,.245,.28),(.118,.116,.35),green,.008)])
join('Barber_Housing',[block('wall plate',(0,.019,.35),(.106,.038,.54),body,.01),*[block('bracket',(0,.142,z),(.058,.248,.062),body,.01) for z in (.12,.65)],*[cylinder('cap',(0,.232,z),.123,.068,body) for z in (.105,.652)]])
join('Barber_Diffuser',[cylinder('lit core',(0,.232,.375),.100,.50,white)])
join('Barber_Trim',[stripes('red ribbon',0,red),stripes('blue ribbon',pi,blue)])
out=os.environ.get('TIRANA_SIGN_OUT',os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'night-trade-signs.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(out,'night-trade-signs.glb'),export_format='GLB',export_yup=True)

import bpy, sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
src=bpy.data.objects['Litter bin']
corners=[src.matrix_world@Vector(p) for p in src.bound_box]
lo,hi=[Vector(f(p[i] for p in corners) for i in range(3)) for f in [min,max]]
src.data.transform(src.matrix_world)
src.parent=None
from mathutils import Matrix
# Preserve height and circular footprint, with the base exactly at ground.
src.data.transform(Matrix.Translation(Vector((-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-lo.z))))
s=1.09/(hi.z-lo.z)
src.data.transform(Matrix.Diagonal((s,s,s,1)))
src.matrix_world=Matrix.Identity(4)
src.name='Tirana_CC0_LitterBin'
for o in list(bpy.data.objects):
    if o!=src: bpy.data.objects.remove(o,do_unlink=True)
for m in src.data.materials:
    for n in m.node_tree.nodes:
        if n.type=='TEX_IMAGE' and n.image and max(n.image.size)>256:
            # Repack resized pixels: otherwise exporters can reuse original bytes.
            im=n.image; w,h=im.size; im.scale(round(w*256/max(w,h)),round(h*256/max(w,h)));im.pack()
src.select_set(True)
bpy.context.view_layer.objects.active=src
bpy.ops.export_scene.gltf(filepath=a[1],export_format='GLB',use_selection=True)

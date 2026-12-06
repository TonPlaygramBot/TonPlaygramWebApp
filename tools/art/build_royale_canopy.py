"""Original Tirana 27 game art. Run with:
blender -b -t 2 --python tools/art/build_royale_canopy.py -- output.glb
"""
import math
import sys
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
if '--' not in sys.argv or not sys.argv[sys.argv.index('--') + 1:]:
    raise SystemExit('Output GLB path required')
destination = sys.argv[sys.argv.index('--') + 1]

def fabric(name, color, roughness=.76):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = roughness
    return mat

materials = [
    fabric('01 Deep petrol ripstop', (.017,.094,.108)),
    fabric('02 Teal ripstop', (.027,.273,.306)),
    fabric('03 Warm ivory identification', (.77,.61,.38)),
    fabric('04 Rust-orange wing tips', (.62,.157,.049)),
    fabric('05 Inner cell cavities', (.016,.021,.024)),
]
vertices, faces, indices, smooth = [], [], [], []
slices, knots = 12, 4
# Blender authored Z-up (glTF converts to Y-up). The trailing edge is Blender -Y.
stations = (0.00, .12, .27, .50, .74, .90, 1.00)
upper =    (.090,.240,.316,.281,.185,.097,.034)
lower =    (-.127,-.139,-.135,-.116,-.080,-.031,.015)

def vertex(span, chord_index, top, billow):
    c = stations[chord_index]
    wing = abs(span)
    chord = 2.45 - .49 * wing ** 1.45
    height = -.89 * wing ** 1.42
    edge_sweep = -.38 * wing ** 1.8
    thickness = 1 - .32 * wing ** 1.6
    profile = (upper if top else lower)[chord_index] * thickness
    lift = billow * math.sin(math.pi * (.10 + .88 * c)) * (.089 if top else -.035)
    return (span * 3.55, (0.52-c)*chord + edge_sweep, height + profile + lift)

def surface(face, mat, softened=False):
    f=[]
    for pos in face:
        f.append(len(vertices))
        vertices.append(pos)
    faces.append(f)
    indices.append(mat)
    smooth.append(softened)

def strip(material, cells):
    # Two tiny accent panels over an otherwise restrained, consistent palette.
    return 3 if cells in (0,11) else 2 if cells in (1,10) else material

# Each cell shares edge coordinates and has its own soft centre swell.
for cell in range(slices):
    start = -1 + 2*cell/slices
    end = -1 + 2*(cell+1)/slices
    rings = []
    for k in range(knots+1):
        u=k/knots
        span=start + (end-start)*u
        bump=math.sin(math.pi*u)
        rings.append([[vertex(span,i,top,bump) for i in range(len(stations))] for top in (True,False)])
    for k in range(knots):
        left,right=rings[k:k+2]
        for j in range(len(stations)-1):
            surface([left[0][j],left[0][j+1],right[0][j+1],right[0][j]],strip(1 if j<4 else 0,cell),True)
            surface([left[1][j],right[1][j],right[1][j+1],left[1][j+1]],strip(1 if j<2 else 0,cell),True)
        # Trailing edge is stitched shut; the leading edge is visually recessed,
        # leaving individual dark intakes under the coloured fabric lip.
        surface([left[0][-1],left[1][-1],right[1][-1],right[0][-1]],strip(0,cell))
        for layer in (0,1):
            a,b=left[layer][0],right[layer][0]
            ia=(a[0],a[1]-.15,a[2]+(-.022 if layer==0 else .024))
            ib=(b[0],b[1]-.15,b[2]+(-.022 if layer==0 else .024))
            surface([a, b, ib, ia] if layer==0 else [a,ia,ib,b],strip(0,cell))
        at,bt=left[0][0],right[0][0]
        ab,bb=left[1][0],right[1][0]
        surface([(at[0],at[1]-.19,at[2]-.020),(bt[0],bt[1]-.19,bt[2]-.020),
                 (bb[0],bb[1]-.19,bb[2]+.023),(ab[0],ab[1]-.19,ab[2]+.023)],4)
    # Deep tone at sewn ribs gives readable front segmentation without textures.
    a,b=rings[0][0][0],rings[0][1][0]
    surface([a,b,(b[0],b[1]-.27,b[2]),(a[0],a[1]-.27,a[2])],4)
    if cell in (0,slices-1):
        tip=rings[0 if cell==0 else -1]
        for j in range(len(stations)-1):
            cap=[tip[0][j],tip[1][j],tip[1][j+1],tip[0][j+1]]
            surface(cap if cell==0 else cap[::-1],3)

# Weld coincident vertices. Smooth normals join panels at identical boundaries.
lookup, welded, remap = {}, [], []
for v in vertices:
    key=tuple(round(x,7) for x in v)
    if key not in lookup:
        lookup[key]=len(welded)
        welded.append(v)
    remap.append(lookup[key])

mesh=bpy.data.meshes.new('Canopy panels')
mesh.from_pydata(welded, [], [[remap[i] for i in f] for f in faces])
mesh.update()
obj=bpy.data.objects.new('Tirana 27 · Ember 12 Canopy',mesh)
bpy.context.collection.objects.link(obj)
for material in materials: mesh.materials.append(material)
for p,index,soft in zip(mesh.polygons, indices,smooth):
    p.material_index=index
    p.use_smooth=soft
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=destination,export_format='GLB',use_selection=True,export_yup=True,export_animations=False)

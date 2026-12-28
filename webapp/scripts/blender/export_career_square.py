"""Original near-field metalwork for the retained hotel. Run from repo root.
blender -b --factory-startup -t 2 --python webapp/scripts/blender/export_career_square.py
"""
import json
from pathlib import Path
import bpy

src = Path('assets-source/tirana-urban')
data = json.loads((src / 'square-review.json').read_text())
hotel = next(w for w in data['landmarks'] if w['way'] == '236566876')
edge = data['south']
tx, tz = data['tileOriginXZ']
assert data['runtimeReady'] is False and hotel['area'] in ('precision', 'exact')
assert abs(edge['length'] - 42.081) < .002 and edge['nz'] > .9
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene['sourceMetadata'] = json.dumps(data['sourceMetadata'])
scene['reference'] = hotel['reference']
scene['tileOriginXZ'] = [tx, tz]
scene['owner'] = hotel['way']
# u increases to viewer right; outward from the facade is towards the square.
# Blender Z-up to Three Y-up is performed solely by the glTF exporter.
def point(u, h, d):
    x = edge['x'] + edge['nz'] * u + edge['nx'] * d
    z = edge['z'] - edge['nx'] * u + edge['nz'] * d
    return x-tx, tz-z, h

def material(name, rgb, roughness, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metal
    return mat

def block(u, h, d, w, height, depth):
    first = len(vertices)
    for v in (-1, 1):
        for a, b in ((-1,-1), (1,-1), (1,1), (-1,1)):
            vertices.append(point(u+a*w/2, h+b*height/2, d+v*depth/2))
    faces.extend(tuple(first+i for i in face) for face in (
        (3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)))

def finish(mat):
    mesh = bpy.data.meshes.new(mat.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(mat.name, mesh)
    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    vertices.clear()
    faces.clear()

vertices, faces = [], []
# The 2015 photograph shows light-framed lobby doors and a darker transom.
# Bay dimensions are visual estimates within the existing 12.15 m clear span.
block(0, 2.22, .09, 8.98, 4.31, .068)
finish(material('Lobby-shadow', (.038,.035,.03), .83, 0))
for i in range(6):
    u = (i-2.5)*1.33
    block(u, 1.575, .149, 1.279, 2.625, .032)
    block(u, 3.386, .149, 1.279, .83, .032)
finish(material('Lobby-glass', (.034,.073,.079), .19, .12))
for s in (-1, 1):
    # Stone returns and lintel. No new step, ramp or change of collision.
    block(s*4.238, 1.956, .266, .37, 3.78, .28)
    block(s*4.238, .199, .42, .397, .255, .065)
block(0, 4.09, .25, 8.85, .428, .245)
finish(material('Lobby-limestone', (.57,.515,.428), .78, 0))
for i in range(7):
    block((i-3)*1.33, 2.026, .221, .072, 3.618, .102)
for h, height in ((.203,.116),(2.93,.079),(3.836,.066)):
    block(0, h, .225, 8.067, height, .11)
for s in (-1,1):
    for h in (1.01,1.69):
        block(s*.155, h, .236, .036, .036, .146)
    block(s*.155, 1.35, .318, .038, .725, .038)
    block(s*1.33, .357, .183, 2.558, .153, .028)
# Slim mullion returns along the existing veranda. Stay inside its shadow line.
for i in range(-3,4):
    block(i*5.88, 9.995, .119, .105, 1.395, .147)
finish(material('Lobby-aluminium', (.408,.449,.465), .33, .66))
dest = src
dest.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str((src/'career-hotel-entrance.blend').absolute()), compress=True)
bpy.ops.export_scene.gltf(filepath=str((dest/'hotel-entrance.glb').absolute()), export_format='GLB',
    export_yup=True, export_extras=False, export_animations=False, export_cameras=False, export_lights=False)

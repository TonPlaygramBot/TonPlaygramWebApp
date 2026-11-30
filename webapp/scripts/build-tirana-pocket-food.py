"""Bake two original low-poly Tirana food props; run with Blender in background."""
import math
import sys
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, roughness):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    return m


def fruit(name, radius, mat, deform):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1)
    obj = bpy.context.object
    obj.name = name
    for v in obj.data.vertices:
        x, y, z = v.co
        v.co = tuple(c * radius for c in deform(x, y, z))
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


fruit("Egg", .031, material("Eggshell", (.76, .57, .35), .68),
      lambda x, y, z: (x * (1 - z * .19), y * (1 - z * .19), z * 1.33))


def tomato(x, y, z):
    lobes = 1 + .045 * math.cos(6 * math.atan2(y, x)) * (1 - abs(z))
    return (x * lobes, y * lobes, .79 * z - .09 * max(0, z) ** 7)


fruit("Tomato", .054, material("Tomato skin", (.55, .055, .018), .41), tomato)
points, faces = [], []
for i in range(5):
    a = i * math.tau / 5
    c, s = math.cos(a), math.sin(a)
    j = len(points)
    points.extend([(0, 0, .038), (.014*c-.004*s, .014*s+.004*c, .04),
                   (.037*c, .037*s, .031), (.014*c+.004*s, .014*s-.004*c, .04)])
    faces.extend([(j, j + 3, j + 2), (j, j + 2, j + 1)])
mesh = bpy.data.meshes.new("Tomato calyx")
mesh.from_pydata(points, [], faces)
mesh.update()
calyx = bpy.data.objects.new("TomatoCalyx", mesh)
bpy.context.collection.objects.link(calyx)
calyx.data.materials.append(material("Calyx", (.08, .15, .027), .74))

out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_animations=False)

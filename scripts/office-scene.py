"""Builds the landing page office: geometry, baked light and the decoy's own light.

Run from the repository root, about two minutes on an Apple M5:
    blender -b --factory-startup -P scripts/office-scene.py

Writes office.glb, office-day.webp and office-decoy.webp to src/components/marketing/office/.
The decoy's light is baked alone so the page can switch it without lighting anything at runtime.
Coordinates are three.js ones (y up, z towards the viewer). OfficeCanvas.tsx holds the decoy
position and the floor path, so move those too when the layout changes.
"""
import math
import os
from array import array

import bpy

OUT = os.path.join(os.getcwd(), "src/components/marketing/office")
DECOY = (4.1, 1.1)
FLOOR, WALL, DESK, DARK, RACK, UNIT, SCREEN, PLANT = (
    "#5a6067", "#878e96", "#a3a9b0", "#2b2f34", "#41464d", "#5d646d", "#1d2125", "#59635d")

boxes = []


def box(x, y, z, w, h, d, colour, bevel=0.02):
    boxes.append(((x, y, z), (w, h, d), colour, bevel))


def rack(x, z):
    box(x, 1.05, z, 0.9, 2.1, 0.9, RACK, 0.03)
    for i in range(8):
        y = 0.24 + i * 0.23
        box(x, y, z + 0.455, 0.76, 0.17, 0.04, UNIT, 0.012)
        if (x, z) != DECOY:
            box(x, y, z + 0.478, 0.5, 0.035, 0.012, DARK, 0)
        for dx in (-0.34, 0.34):
            box(x + dx, y, z + 0.485, 0.02, 0.1, 0.03, DARK, 0)


def desk(x, z):
    box(x, 0.68, z, 1.7, 0.07, 0.85, DESK)
    for dx in (-0.75, 0.75):
        for dz in (-0.35, 0.35):
            box(x + dx, 0.32, z + dz, 0.06, 0.64, 0.06, DARK, 0.01)
    for dx in (-0.4, 0.4):
        box(x + dx, 1.03, z - 0.2, 0.66, 0.42, 0.04, SCREEN, 0.015)
        box(x + dx, 0.77, z - 0.2, 0.06, 0.14, 0.05, DARK, 0.01)
        box(x + dx, 0.725, z - 0.2, 0.26, 0.02, 0.18, DARK, 0.005)
    box(x - 0.1, 0.725, z + 0.18, 0.6, 0.025, 0.2, DARK, 0.008)
    box(x + 0.35, 0.725, z + 0.18, 0.08, 0.03, 0.12, DARK, 0.01)
    box(x, 0.45, z + 0.85, 0.5, 0.07, 0.5, RACK)
    box(x, 0.78, z + 1.08, 0.48, 0.55, 0.06, RACK)
    box(x, 0.22, z + 0.85, 0.07, 0.42, 0.07, DARK, 0.01)
    box(x, 0.04, z + 0.85, 0.5, 0.05, 0.5, DARK, 0.02)


box(0, -0.12, 0, 12, 0.24, 8, FLOOR, 0.04)
box(0, -0.34, 0, 11.6, 0.2, 7.6, DARK, 0.03)
box(0, 0.6, -3.9, 12, 1.2, 0.2, WALL)
box(-5.9, 0.6, 0.1, 0.2, 1.2, 7.8, WALL)
box(1.6, 0.6, -2.45, 0.14, 1.2, 2.7, WALL)
box(1.6, 0.6, 2.6, 0.14, 1.2, 2.6, WALL)
for dx in (-4.3, -2.0):
    for dz in (-2.2, 0.3, 2.6):
        desk(dx, dz)
for rz in (-2.9, -0.9, 1.1):
    for rx in (2.9, DECOY[0]):
        rack(rx, rz)
for i in range(3):
    box(-0.45 + i * 0.68, 0.45, -3.55, 0.64, 0.9, 0.45, DESK)
    box(-0.45 + i * 0.68, 0.62, -3.315, 0.2, 0.025, 0.03, DARK, 0)
plants = [(-5.35, 3.3), (1.05, -2.6), (5.4, -3.35)]
for px, pz in plants:
    box(px, 0.2, pz, 0.38, 0.4, 0.38, DESK, 0.04)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = True
    scene.cycles.device = "GPU"
except TypeError:
    print("No Metal GPU: baking on the CPU, which is slower")


def linear(colour):
    return [((int(colour[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)] + [1]


materials = {}


def material(colour):
    if colour not in materials:
        m = bpy.data.materials.new(colour)
        m.use_nodes = True
        shader = m.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = linear(colour)
        shader.inputs["Roughness"].default_value = 0.85
        materials[colour] = m
    return materials[colour]


def cube(position, size):
    x, y, z = position
    w, h, d = size
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    o = bpy.context.object
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    bpy.context.object.name = name
    # The page reads the vertices only, so they must not depend on the object's own position.
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return bpy.context.object


parts = []
for position, size, colour, bevel in boxes:
    o = cube(position, size)
    o.data.materials.append(material(colour))
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL")
        m.width = min(bevel, min(size) * 0.4)
        m.segments = 2
        bpy.ops.object.modifier_apply(modifier="bevel")
    parts.append(o)
for px, pz in plants:
    for i in range(9):
        turn = i * 2.4
        bpy.ops.mesh.primitive_cone_add(
            vertices=5, radius1=0.085, depth=0.75, location=(px + 0.13 * math.cos(turn), -pz + 0.13 * math.sin(turn), 0.72),
            rotation=(-0.42 * math.sin(turn), 0.42 * math.cos(turn), 0))
        o = bpy.context.object
        o.data.materials.append(material(PLANT))
        parts.append(o)
room = join(parts, "room")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0012)
bpy.ops.object.mode_set(mode="OBJECT")

world = bpy.data.worlds.new("world")
scene.world = world
world.use_nodes = True
sky = world.node_tree.nodes["Background"]
sky.inputs[0].default_value = (0.78, 0.87, 1, 1)
bpy.ops.object.light_add(type="SUN", rotation=(math.radians(40), math.radians(-30), 0))
sun = bpy.context.object.data
sun.angle = math.radians(7)
sun.color = (1, 0.97, 0.93)

glow = bpy.data.materials.new("glow")
glow.use_nodes = True
emission = glow.node_tree.nodes["Principled BSDF"].inputs
emission["Emission Color"].default_value = linear("#f5a83a")
strips = [cube((DECOY[0], 0.24 + i * 0.23, DECOY[1] + 0.49), (0.5, 0.04, 0.02)) for i in range(8)]
for o in strips:
    o.data.materials.append(glow)
lamp = join(strips, "decoy")


def bake(name, size, sky_strength, sun_strength, glow_strength, minimum):
    sky.inputs[1].default_value = sky_strength
    sun.energy = sun_strength
    emission["Emission Strength"].default_value = glow_strength
    image = bpy.data.images.new(name, size, size)
    for m in materials.values():
        nodes = m.node_tree.nodes
        target = nodes.get("bake") or nodes.new("ShaderNodeTexImage")
        target.name = "bake"
        target.image = image
        nodes.active = target
    scene.cycles.samples = 768
    scene.cycles.diffuse_bounces = 4
    bpy.ops.object.select_all(action="DESELECT")
    room.select_set(True)
    bpy.context.view_layer.objects.active = room
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=6)
    # Cycles reports success even when the GPU runs out of memory and leaves the image black.
    pixels = array("f", [0]) * len(image.pixels)
    image.pixels.foreach_get(pixels)
    if max(pixels[0::4]) < 0.05 or sum(pixels[0::4]) / size**2 < minimum:
        raise SystemExit(f"{name} baked black, see the errors above. Close other GPU programs and run again.")
    image.file_format = "WEBP"
    image.save(filepath=os.path.join(OUT, name + ".webp"), quality=86)


bake("office-day", 2048, 0.75, 2.6, 0, 0.02)
bake("office-decoy", 1024, 0, 0, 26, 0.0005)

plain = bpy.data.materials.new("plain")
for o in (room, lamp):
    o.data.materials.clear()
    o.data.materials.append(plain)
bpy.ops.object.select_all(action="DESELECT")
room.select_set(True)
lamp.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "office.glb"), use_selection=True, export_format="GLB",
    export_normals=False, export_materials="NONE")

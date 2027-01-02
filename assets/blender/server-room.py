"""Server room for the landing page story.

    blender -b -P assets/blender/server-room.py -- preview <out_dir>
    blender -b -P assets/blender/server-room.py -- stills src/components/marketing/assets   (1 min)
    blender -b -P assets/blender/server-room.py -- export src/components/marketing/assets   (8 min)

`stills` writes story/room.json and the frames used when motion or WebGL is unavailable;
enough after moving a camera. `export` also bakes the lighting and writes the model, and
needs Pillow in Blender's Python. Afterwards shrink the model:
    npx @gltf-transform/cli quantize server-room.glb server-room.glb
Units are metres, Z up. The browser sees (x, z, -y).
"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Vector

MODE, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    S.cycles.device = "GPU"
except TypeError as e:
    print("GPU unavailable, using CPU:", e)


def lin(h):
    return [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)] + [1]


MATS = {}


def mat(color):
    if color not in MATS:
        m = bpy.data.materials.new(color)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(color)
        b.inputs["Roughness"].default_value = .8
        MATS[color] = m
    return MATS[color]


SLAB, TILE, TRENCH = "#3a3f46", "#5b616a", "#1b1e22"
FRAME, UNIT, VENT, EAR = "#343940", "#666d77", "#1d2024", "#8b929c"
WOOD, PLY, SAND = "#a08a6c", "#8f7c62", "#77726a"
DESKTOP, LEG, DARK, SOFT = "#a3a9b1", "#2a2e33", "#202327", "#4a5059"

PROPS, FLOOR, GLOW = [], [], {"decoy": [], "box": [], "screen": []}


def finish(o, color, bevel, seg, group):
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method = bevel, seg, "ANGLE"
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="b")
    o.data.materials.append(mat(color))
    group.append(o)
    return o


def box(x, y, z, w, d, h, color, bevel=.01, rot=(0, 0, 0), seg=1, group=PROPS):
    """A box centred on x, y and standing on z."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2), rotation=rot)
    o = bpy.context.object
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, color, min(bevel, min(w, d, h) * .4) if bevel else 0, seg, group)


def cyl(x, y, z, r, h, color, verts=20, rot=(0, 0, 0), bevel=.005, group=PROPS):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=(x, y, z + h / 2), rotation=rot)
    return finish(bpy.context.object, color, bevel, 1, group)


def beam(a, b, w, d, color, group=PROPS):
    a, b = Vector(a), Vector(b)
    v = b - a
    o = box(0, 0, -v.length / 2, w, d, v.length, color, .006, group=group)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = v.to_track_quat("Z", "Y")
    o.location = (a + b) / 2
    return o


def emitter(x, y, z, w, d, h, key):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2))
    o = bpy.context.object
    o.scale = (w, d, h)
    GLOW[key].append(o)
    return o


# ---- Floor: raised tiles, with the cable run left open as a trench ----------
T = .6
NX, NY = 20, 16                      # 12.0 x 9.6 m
X0, Y0 = -7.2, -6.0
TRUNK_J = 6                          # row of tiles the cable trunk replaces
RACK_X = [-4.5, -3.0, -1.5, 0.0, 1.5]
DECOY_X = RACK_X[-1]
RACK_Y = 0.0                         # front face of the racks
DESK = (1.9, -4.3)
TRUNK_Y = Y0 + (TRUNK_J + .5) * T    # -2.1

box(X0 + NX * T / 2, Y0 + NY * T / 2, -.36, NX * T + .16, NY * T + .16, .28, SLAB, .04, seg=3, group=FLOOR)
CH = .16                             # channel width


def tile(x0, y0, x1, y1):
    g = .008
    if x1 - x0 > .03 and y1 - y0 > .03:
        box((x0 + x1) / 2, (y0 + y1) / 2, -.08, x1 - x0 - g * 2, y1 - y0 - g * 2, .08, TILE, .006, group=FLOOR)


BRANCH = [x for x in RACK_X]
for i in range(NX):
    for j in range(NY):
        x0, y0 = X0 + i * T, Y0 + j * T
        x1, y1 = x0 + T, y0 + T
        ys = [(y0, y1)]
        in_trunk = y0 < TRUNK_Y < y1 and x0 < DECOY_X + CH
        if in_trunk:
            xe = min(x1, DECOY_X + CH / 2)
            tile(x0, y0, x1, TRUNK_Y - CH / 2) if not (x0 < DESK[0] - .4 < x1) else None
            tile(x0, TRUNK_Y + CH / 2, x1, y1) if not any(x0 < b < x1 for b in BRANCH) else None
            if xe < x1:
                tile(xe, TRUNK_Y - CH / 2, x1, TRUNK_Y + CH / 2)
            for b in BRANCH:
                if x0 < b < x1:
                    tile(x0, TRUNK_Y + CH / 2, b - CH / 2, y1)
                    tile(b + CH / 2, TRUNK_Y + CH / 2, x1, y1)
            if x0 < DESK[0] - .4 < x1:
                tile(x0, y0, DECOY_X - CH / 2, TRUNK_Y - CH / 2)
                tile(DECOY_X + CH / 2, y0, x1, TRUNK_Y - CH / 2)
            continue
        cut = None
        if TRUNK_Y < y0 < RACK_Y:
            cut = next((b for b in BRANCH if x0 < b < x1), None)
        if DESK[1] - .1 < y0 < TRUNK_Y and x0 < DECOY_X < x1:
            cut = DECOY_X
        if cut is not None:
            tile(x0, y0, cut - CH / 2, y1)
            tile(cut + CH / 2, y0, x1, y1)
        else:
            tile(x0, y0, x1, y1)

# ---- Racks ------------------------------------------------------------------
RW, RD, RH = .9, 1.05, 2.15
UNITS = [2, 1, 1, 2, 2, 1, 2, 1, 1, 2, 2]  # heights in rack units, bottom to top
LEDS = []                                   # (rack, x, z) for the browser


def front(x, depth, rack):
    """Everything seen from the aisle. Identical on real racks and the decoy."""
    z0 = .1
    u = (RH - .2 - .012 * len(UNITS)) / sum(UNITS)
    z = z0
    for k, n in enumerate(UNITS):
        h = u * n
        box(x, RACK_Y + .05, z, RW - .17, .06, h, UNIT, .007)
        for s in (-1, 1):
            box(x + s * (RW / 2 - .115), RACK_Y + .012, z + h * .2, .018, .03, h * .6, EAR, .005)
        # Drive bays on tall units, a vent grille on short ones.
        if n == 2:
            for c in range(6):
                box(x - .255 + c * .083, RACK_Y + .017, z + h * .16, .07, .012, h * .68, VENT, .004)
        else:
            for r in range(3):
                box(x - .05, RACK_Y + .018, z + h * (.24 + r * .2), .46, .008, h * .09, VENT, 0)
        LEDS.append((rack, round(x + .27, 4), round(z + h / 2, 4)))
        z += h + .012
    for s in (-1, 1):
        box(x + s * (RW / 2 - .035), RACK_Y + depth / 2, 0, .07, depth, RH, FRAME, .01)
    box(x, RACK_Y + depth / 2, RH - .09, RW - .14, depth, .09, FRAME, .01)
    box(x, RACK_Y + depth / 2, 0, RW - .14, depth, .09, FRAME, .01)


for i, x in enumerate(RACK_X[:-1]):
    front(x, .12, i)
    box(x, RACK_Y + .1 + (RD - .1) / 2, .02, RW, RD - .1, RH - .02, FRAME, .015, seg=2)
    for k in range(9):                      # rear door louvres
        box(x, RACK_Y + RD + .004, .3 + k * .19, RW - .22, .02, .1, UNIT, .006)
    for s in (-1, 1):                       # side panel seam
        box(x + s * (RW / 2 + .003), RACK_Y + .58, .16, .012, .78, RH - .32, SOFT, .005)

# The decoy: the same front, and nothing behind it but timber.
front(DECOY_X, .12, len(RACK_X) - 1)
by = RACK_Y + .1
box(DECOY_X, by + .015, .1, RW - .16, .02, RH - .2, PLY, .004)
for z in (.22, 1.05, 1.86):
    box(DECOY_X, by + .062, z, RW - .12, .05, .07, WOOD, .006)
for s in (-1, 1):
    sx = DECOY_X + s * .32
    box(sx, by + .05, .06, .07, .05, RH - .16, WOOD, .006)
    beam((sx, by + .07, 1.78), (sx, by + 1.3, .05), .06, .05, WOOD)
    beam((sx, by + .07, .035), (sx, by + 1.42, .035), .06, .06, WOOD)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1, location=(sx, by + 1.24, .13))
    bag = bpy.context.object
    bag.scale = (.19, .13, .075)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(bag, SAND, 0, 1, PROPS)
beam((DECOY_X - .36, by + .76, .89), (DECOY_X + .36, by + .76, .89), .05, .05, WOOD)

# The one real thing back there: a small container on the floor.
BOX = (DECOY_X, by + .46, .0)
box(BOX[0], BOX[1], .0, .36, .3, .04, FRAME, .008)
box(BOX[0], BOX[1], .25, .36, .3, .04, FRAME, .008)
for sx in (-1, 1):
    for sy in (-1, 1):
        box(BOX[0] + sx * .165, BOX[1] + sy * .135, .04, .03, .03, .21, FRAME, .005)
emitter(BOX[0], BOX[1], .05, .27, .21, .19, "box")

# Overhead cable ladder
for s in (-1, 1):
    box(-2.2, .55 + s * .17, 2.5, 6.4, .03, .07, FRAME, .006)
for k in range(22):
    box(-5.3 + k * .295, .55, 2.515, .03, .32, .025, FRAME, 0)
for x in RACK_X[:-1]:
    box(x + .2, .55, RH - .01, .05, .05, .37, LEG, .01)

# ---- Gateway: where the outside line comes in -------------------------------
GX = X0 + .55
box(GX, TRUNK_Y, 0, .5, .7, 1.05, FRAME, .02, seg=2)
box(GX + .03, TRUNK_Y, 1.05, .56, .78, .05, UNIT, .012)
for k in range(5):
    box(GX + .252, TRUNK_Y, .3 + k * .13, .012, .5, .06, VENT, .004)

# ---- Analyst desk -----------------------------------------------------------
dx, dy = DESK
box(dx, dy, .71, 1.9, .85, .045, DESKTOP, .012, seg=2)
for sx in (-1, 1):
    for sy in (-1, 1):
        box(dx + sx * .86, dy + sy * .34, 0, .05, .05, .71, LEG, .008)
    box(dx + sx * .86, dy, .62, .035, .64, .05, LEG, .006)
SCREEN = (dx, dy + .16, 1.19, 1.06, .6)     # centre x, y, z, width, height
box(SCREEN[0], SCREEN[1] + .03, SCREEN[2] - .33, 1.11, .045, .66, DARK, .014, seg=2)
box(dx, dy + .24, .78, .07, .05, .3, LEG, .01)
box(dx, dy + .2, .755, .34, .22, .015, LEG, .006)
emitter(SCREEN[0], SCREEN[1] + .003, SCREEN[2] - .3, 1.06, .004, .6, "screen")
box(dx - .08, dy - .2, .755, .5, .16, .018, SOFT, .006)
for r in range(4):
    box(dx - .08, dy - .2 + (r - 1.5) * .035, .772, .46, .027, .008, UNIT, .003)
box(dx + .3, dy - .2, .755, .065, .1, .025, UNIT, .012, seg=3)
cyl(dx + .68, dy - .1, .755, .042, .095, UNIT, 24)
cyl(dx + .68, dy - .1, .838, .034, .014, DARK, 24, bevel=0)
box(dx - .68, dy - .05, .755, .26, .34, .02, UNIT, .006)
box(dx - .67, dy - .04, .775, .25, .33, .012, EAR, .004, rot=(0, 0, .12))

cx, cy = dx - .95, dy - .95                 # chair, pushed aside so the screen stays visible
for k in range(5):
    a = k * math.tau / 5
    beam((cx, cy, .09), (cx + math.cos(a) * .3, cy + math.sin(a) * .3, .06), .045, .035, LEG)
    cyl(cx + math.cos(a) * .3, cy + math.sin(a) * .3, 0, .035, .06, DARK, 12)
cyl(cx, cy, .08, .03, .36, LEG, 12)
box(cx, cy, .44, .5, .48, .075, SOFT, .03, rot=(0, 0, .5), seg=3)
box(cx + .12, cy - .22, .6, .46, .06, .52, SOFT, .028, rot=(-.12, 0, .5), seg=3)
box(cx + .12, cy - .22, .48, .05, .04, .2, LEG, .01, rot=(0, 0, .5))

# ---- Light ------------------------------------------------------------------
world = bpy.data.worlds.new("w")
S.world = world
world.use_nodes = True
BG = world.node_tree.nodes["Background"]
BG.inputs[0].default_value = (.72, .84, 1, 1)
bpy.ops.object.light_add(type="AREA", location=(-7, -7, 9))
KEY = bpy.context.object
KEY.data.size = 3.2
KEY.data.color = (.93, .96, 1)
KEY.rotation_euler = (Vector((-.5, 0, 0)) - KEY.location).to_track_quat("-Z", "Y").to_euler()
bpy.ops.object.light_add(type="AREA", location=(6, 8, 5))
RIM = bpy.context.object
RIM.data.size = 3
RIM.data.color = (.8, .9, 1)
RIM.rotation_euler = (Vector((1, 0, .8)) - RIM.location).to_track_quat("-Z", "Y").to_euler()

EMIT = {}
for key, color in {"decoy": "#f5a83a", "box": "#f5a83a", "screen": "#dfe6ee"}.items():
    m = bpy.data.materials.new("glow-" + key)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.02, .02, .02, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = lin(color)
    EMIT[key] = m.node_tree.nodes["Principled BSDF"]
    EMIT[key + "_mat"] = m
for rack, x, z in LEDS:
    if rack == len(RACK_X) - 1:
        emitter(x, RACK_Y + .012, z - .011, .07, .008, .022, "decoy")
# Bright enough to light the room, but the camera sees the plain token colour.
for key in GLOW:
    nt = EMIT[key + "_mat"].node_tree
    flat, ray, mix = (nt.nodes.new(t) for t in ("ShaderNodeEmission", "ShaderNodeLightPath", "ShaderNodeMixShader"))
    flat.inputs["Color"].default_value = lin("#16191d" if key == "screen" else "#f5a83a")
    nt.links.new(ray.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(EMIT[key].outputs[0], mix.inputs[1])
    nt.links.new(flat.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
for key, objs in GLOW.items():
    for o in objs:
        o.data.materials.append(EMIT[key + "_mat"])


def light(day=1, decoy=0, back=0, screen=0):
    BG.inputs[1].default_value = .32 * day
    KEY.data.energy = 900 * day
    RIM.data.energy = 260 * day
    EMIT["decoy"].inputs["Emission Strength"].default_value = 60 * decoy
    EMIT["box"].inputs["Emission Strength"].default_value = 9 * back
    EMIT["screen"].inputs["Emission Strength"].default_value = 1.6 * screen


# ---- Cameras: position, target, light levels. Exported to room.json ----------
SHOTS = {
    "lure": ((1.9, -13.2, 5.6), (-1.1, -1.2, .55), (1, 1, 0, 0)),
    "connect": ((.7, -5.6, 2.15), (.35, -.6, .9), (1, 1, 0, 0)),
    "deceive": ((5.9, 4.5, 2.5), (1.15, .45, .95), (.85, .8, 1, 0)),
    "report": ((2.6, -6.9, 1.85), (1.85, -3.6, 1.15), (.8, 1, 0, 1)),
}
bpy.ops.object.camera_add()
CAM = bpy.context.object
S.camera = CAM
CAM.data.angle = math.radians(38)
CAM.data.sensor_fit = "VERTICAL"


def still(name, path, size, samples, quality=90):
    pos, target, levels = SHOTS[name]
    CAM.location = pos
    CAM.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    light(*levels)
    S.render.resolution_x, S.render.resolution_y = size
    S.cycles.samples, S.cycles.use_denoising = samples, True
    S.render.film_transparent = True
    S.view_settings.view_transform = "Standard"
    S.render.image_settings.file_format = "WEBP"
    S.render.image_settings.color_mode = "RGBA"
    S.render.image_settings.quality = quality
    S.render.filepath = path
    bpy.ops.render.render(write_still=True)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


if MODE == "preview":
    for n in SHOTS:
        still(n, f"{OUT}/{n}.webp", (1100, 800), 64)
    sys.exit()

# ---- Export -----------------------------------------------------------------
import json

os.makedirs(OUT, exist_ok=True)
# The browser draws a live session on the monitor; the stills get its outline instead.
ROWS = []
for i, (w, color) in enumerate(((.42, "#9aa0a8"), (.46, "#9aa0a8"), (.5, "#e0554a"), (.2, "#e7eaee"), (.34, "#e7eaee"), (.62, "#e0554a"), (.58, "#f5a83a"), (.24, "#f5a83a"))):
    for x, width, c in ((-.43, .1, "#5b6169"), (-.34 + w / 2, w, color)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(SCREEN[0] + x, SCREEN[1] - .008, SCREEN[2] + .21 - i * .06))
        row = bpy.context.object
        row.scale = (width, .002, .016)
        m = bpy.data.materials.new("row")
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0, 0, 0, 1)
        m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = lin(c)
        m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1
        row.data.materials.append(m)
        ROWS.append(row)
for n in SHOTS:
    for row in ROWS:
        row.hide_render = n != "report"
    still(n, f"{OUT}/story-{n}.webp", (1200, 900), 256, 84)

for row in ROWS:
    bpy.data.objects.remove(row)

to_web = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
data = {
    "fov": 38,
    "shots": [{"id": n, "position": to_web(p), "target": to_web(t)} for n, (p, t, _) in SHOTS.items()],
    "racks": RACK_X,
    "leds": [[r, *to_web((x, RACK_Y + .012, z))] for r, x, z in LEDS],
    "container": to_web((BOX[0], BOX[1], .145)),
    "screen": {"center": to_web(SCREEN[:3]), "size": SCREEN[3:]},
    "gateway": to_web((GX + .25, TRUNK_Y, 0)),
    "trunkZ": round(-TRUNK_Y, 3),
    "desk": to_web((DECOY_X, DESK[1], 0)),
}
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "../../src/components/marketing/story/room.json"), "w") as f:
    json.dump(data, f, indent=1)
    f.write("\n")


if MODE == "stills":
    sys.exit()

from PIL import Image


def centre(o):
    return sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8


near = [o for o in PROPS if centre(o).x > .95 or centre(o).y < -1.2]
far = [o for o in PROPS if o not in near]
MESHES = [join(FLOOR, "floor"), join(near, "near"), join(far, "racks")]

for o in MESHES:
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # Undersides resting on something are never seen.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for p in o.data.polygons:
        z = (o.matrix_world @ p.center).z
        p.select = p.normal.z < -.9 and (o.name == "floor" or z < .02)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.delete(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0008)
    bpy.ops.object.mode_set(mode="OBJECT")

SIZE = 2048


def bake(o, samples, **levels):
    light(**{"day": 0, **levels})
    img = bpy.data.images.new("bake", SIZE, SIZE, float_buffer=True)
    for m in o.data.materials:
        t = m.node_tree.nodes.get("T") or m.node_tree.nodes.new("ShaderNodeTexImage")
        t.name, t.image = "T", img
        m.node_tree.nodes.active = t
    S.cycles.samples = samples
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=5)
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(SIZE, SIZE, 4)[::-1, :, :3].clip(0, 1)


def srgb(a):
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-8) ** (1 / 2.4) - .055)


for o in MESHES:
    day = bake(o, 1024, day=1)
    # One light per channel: red decoy, green container, blue screen. Square-root encoded.
    lights = np.dstack([bake(o, 1024, **{k: 1}).max(axis=2) for k in ("decoy", "back", "screen")]) ** .5
    for name, a in ((o.name, srgb(day)), (f"{o.name}-lights", lights)):
        Image.fromarray((a * 255 + .5).astype("uint8")).save(f"{OUT}/{name}.webp", quality=84, method=6)

plain = bpy.data.materials.new("plain")
bpy.ops.object.select_all(action="DESELECT")
for o in MESHES:
    o.data.materials.clear()
    o.data.materials.append(plain)
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=f"{OUT}/server-room.glb", use_selection=True, export_format="GLB",
    export_normals=False, export_materials="NONE")

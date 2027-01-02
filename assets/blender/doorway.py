"""The wall of doors behind the landing page hero.

    blender -b -P assets/blender/doorway.py -- preview <out_dir>
    blender -b -P assets/blender/doorway.py -- stills src/components/marketing/assets
    blender -b -P assets/blender/doorway.py -- draft src/components/marketing/assets
    blender -b -P assets/blender/doorway.py -- export src/components/marketing/assets

`stills` writes door/doorway.json and the images used when motion or WebGL is unavailable;
enough after moving a camera. `draft` is a quick, grainy `export`. `export` also bakes the lighting and writes the model, and
needs Pillow in Blender's Python. Load it with
`PYTHONPATH=<where it is> blender --python-use-system-env ...`. Afterwards shrink the model:
    npx @gltf-transform/cli quantize doorway.glb doorway.glb
Units are metres, Z up, the wall's face on y = 0. The browser sees (x, z, -y).
"""
import json, math, os, sys, time
import bpy
import numpy as np
from mathutils import Vector

START = time.time()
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


def mat(color, rough=.75):
    if (color, rough) not in MATS:
        m = bpy.data.materials.new(color)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(color)
        b.inputs["Roughness"].default_value = rough
        MATS[color, rough] = m
    return MATS[color, rough]


WALL, SEAM, FRAME, DOOR, KICK = "#4b5159", "#1d2024", "#33383f", "#5d646e", "#434951"
METAL, TILE, SLAB = "#8b929c", "#565c65", "#1b1e22"
UNIT, VENT = "#666d77", "#1d2024"

GROUPS = {"near": [], "far": [], "door": [], "inside": []}


def box(x, y, z, w, d, h, color, bevel=.01, seg=2, group=None, rough=.75):
    """A box centred on x, y and standing on z."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2))
    o = bpy.context.object
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method = min(bevel, min(w, d, h) * .4), seg, "ANGLE"
        bpy.ops.object.modifier_apply(modifier="b")
    o.data.materials.append(mat(color, rough))
    GROUPS[group or ("near" if x > NEAR_X else "far")].append(o)
    return o


DW, DH, STEP = 1.1, 2.3, 2.7             # door opening, and the distance between doors
DOORS = [-4, -3, -2, -1, 0, 1, 2]        # door 0 is the decoy
X0, X1 = -12.15, 6.75                    # ends of the wall
NEAR_X = -STEP * 1.5
DEPTH = .32                              # thickness of the wall
LINE_Y = -1.5                            # the channel the intruder runs along
CH = .13

# ---- Wall: panels between the doors, with open joints -----------------------
for i in DOORS:
    c = i * STEP
    side = (STEP - DW - .24) / 2
    for s in (-1, 1):                    # one panel each side of the door, meeting half way
        box(c + s * (DW / 2 + .12 + side / 2), DEPTH / 2, .16, side - .012, DEPTH, DH - .04, WALL, .012)
        box(c + s * (DW / 2 + .12 + side / 2), DEPTH / 2 - .02, 0, side - .012, DEPTH, .148, KICK, .008)
    for k, h in enumerate((1.2, 1.28, 2.2)):
        box(c, DEPTH / 2, DH + .132 + sum((1.212, 1.292)[:k]), STEP - .012, DEPTH, h, WALL, .012)
    # Frame, standing proud of the wall
    for s in (-1, 1):
        box(c + s * (DW / 2 + .06), DEPTH / 2 - .03, 0, .12, DEPTH + .06, DH + .12, FRAME, .012)
    box(c, DEPTH / 2 - .03, DH, DW, DEPTH + .06, .12, FRAME, .012)
    # Reader beside the handle: its light is drawn in the browser
    rx = c + DW / 2 + .28
    box(rx, -.022, 1.1, .13, .045, .22, FRAME, .012)
    for a in range(3):
        for b in range(3):
            box(rx - .034 + a * .034, -.047, 1.125 + b * .034, .022, .01, .022, UNIT, .003, seg=1)
    # Conduit from the reader up to the tray
    box(rx, -.02, 1.32, .03, .03, 1.5, KICK, .008)
for s in (0, 1):                         # cable tray above the doors
    box((NEAR_X + X1) / 2, -.06 - s * .12, 2.84, X1 - NEAR_X, .02, .07, FRAME, .005)
    box((NEAR_X + X0) / 2, -.06 - s * .12, 2.84, NEAR_X - X0, .02, .07, FRAME, .005)
for k in range(int((X1 - X0) / .3)):
    box(X0 + .15 + k * .3, -.12, 2.85, .03, .12, .02, FRAME, 0)


def slab(c, group):
    """A steel door, shut, with its face a hand's width inside the frame."""
    o = [box(c, .1, .012, DW - .012, .055, DH - .02, DOOR, .008, group=group)]
    o.append(box(c, .069, .04, DW - .1, .008, .26, KICK, .003, group=group))
    o.append(box(c + .1, .069, 1.5, .44, .012, .52, KICK, .006, group=group))         # glazed panel, blanked off
    o.append(box(c + .1, .066, 1.53, .38, .014, .46, VENT, .004, group=group))
    hx = c + DW / 2 - .1
    o.append(box(hx, .066, .96, .05, .014, .2, METAL, .01, group=group))
    o.append(box(hx, .045, 1.07, .024, .05, .024, METAL, .006, group=group))
    o.append(box(hx - .065, .02, 1.07, .155, .022, .024, METAL, .008, group=group))
    return o


for i in DOORS:
    if i:
        slab(i * STEP, None)
        box(i * STEP, .2, 0, DW, .02, DH, SEAM, 0)
        box(i * STEP, .1, -.1, DW, .2, .102, KICK, .004)
slab(0, "door")

# ---- Floor: wide satin slabs, with one channel cut along the wall -----------
T = STEP / 2
GAP = .008
FLOOR_Y = -10.8
F0, F1 = X0 - T / 2, X1 + T / 2            # so each door stands in the middle of a slab
box((F0 + NEAR_X) / 2, FLOOR_Y / 2, -.3, NEAR_X - F0, -FLOOR_Y, .2, SLAB, 0, group="far")
box((F1 + NEAR_X) / 2, FLOOR_Y / 2, -.3, F1 - NEAR_X, -FLOOR_Y, .2, SLAB, 0, group="near")


def tile(x0, y0, x1, y1):
    if x1 - x0 > .03 and y1 - y0 > .03:
        box((x0 + x1) / 2, (y0 + y1) / 2, -.1, x1 - x0 - GAP * 2, y1 - y0 - GAP * 2, .1, TILE, .005, seg=1, rough=.34)


n = round((F1 - F0) / T)
for i in range(n):
    x0, x1 = F0 + i * T, F0 + (i + 1) * T
    top, low = LINE_Y + CH / 2, LINE_Y - CH / 2
    tile(x0, low - .9, x1, low)
    if x0 < 0 < x1:                      # the channel turns here, to the decoy's door
        tile(x0, top, -CH / 2, 0)
        tile(CH / 2, low, x1, 0)
    elif x0 > 0:
        tile(x0, low, x1, 0)
    else:
        tile(x0, top, x1, 0)
    y = LINE_Y - CH / 2 - .9
    while y > FLOOR_Y:
        tile(x0, max(y - T, FLOOR_Y), x1, y)
        y -= T

# ---- Behind the door: a server worth breaking into --------------------------
RW, RD = 5.4, 5.2                        # room width and depth
box(0, DEPTH + RD / 2, -.1, RW, RD, .1, TILE, 0, group="inside", rough=.4)
box(0, DEPTH / 2 + .01, -.1, DW, DEPTH + .02, .102, KICK, .004, group="inside", rough=.4)   # threshold
box(0, DEPTH + RD + .05, 0, RW, .1, 3, WALL, 0, group="inside")
for s in (-1, 1):
    box(s * (RW / 2 + .05), DEPTH + RD / 2, 0, .1, RD, 3, WALL, 0, group="inside")
box(0, DEPTH + RD / 2, 3, RW + .2, RD + .2, .1, FRAME, 0, group="inside")
# The room's own front wall, or its light shows through the joints between the panels.
side = RW / 2 - DW / 2 - .12
for s in (-1, 1):
    box(s * (DW / 2 + .12 + side / 2), DEPTH + .025, 0, side, .05, 3, WALL, 0, group="inside")
box(0, DEPTH + .025, DH + .12, DW + .24, .05, .88 - .3, WALL, 0, group="inside")
UNITS = [2, 1, 1, 2, 2, 1, 2, 1, 1, 2, 2]
RACK_Y, RACK_W, RACK_H = DEPTH + 3.5, .9, 2.15
RACKS = [-1.92, -.96, 0, .96, 1.92]
LEDS = []
for x in RACKS:
    box(x, RACK_Y + .58, .02, RACK_W, .95, RACK_H - .02, FRAME, .015, group="inside")
    for s in (-1, 1):
        box(x + s * (RACK_W / 2 - .035), RACK_Y + .06, 0, .07, .12, RACK_H, FRAME, .01, group="inside")
    box(x, RACK_Y + .06, RACK_H - .09, RACK_W - .14, .12, .09, FRAME, .01, group="inside")
    u, z = (RACK_H - .2 - .012 * len(UNITS)) / sum(UNITS), .1
    for units in UNITS:
        h = u * units
        box(x, RACK_Y + .05, z, RACK_W - .17, .06, h, UNIT, .007, seg=1, group="inside")
        if units == 2:
            for c in range(6):
                box(x - .255 + c * .083, RACK_Y + .017, z + h * .16, .07, .012, h * .68, VENT, 0, group="inside")
        else:
            for r in range(3):
                box(x - .05, RACK_Y + .018, z + h * (.24 + r * .2), .46, .008, h * .09, VENT, 0, group="inside")
        LEDS.append((x + .27, RACK_Y + .012, z + h / 2))
        z += h + .012

# ---- Light ------------------------------------------------------------------
S.world = bpy.data.worlds.new("w")
S.world.use_nodes = True
BG = S.world.node_tree.nodes["Background"]
BG.inputs[0].default_value = (.72, .84, 1, 1)


def area(loc, target, size, color, size_y=None):
    bpy.ops.object.light_add(type="AREA", location=loc)
    o = bpy.context.object
    o.data.size, o.data.color = size, color
    if size_y:
        o.data.shape, o.data.size_y = "RECTANGLE", size_y
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = o.visible_glossy = False
    return o


KEY = area((-3.5, -5, 7.5), (-.6, 0, .2), 2, (.9, .95, 1))
# White: the browser tints it with the accent token.
LAMP = area((.35, DEPTH + 2.3, 2.75), (-.1, DEPTH - .2, .35), .5, (1, 1, 1))
FILL = area((0, DEPTH + 1.6, 2.95), (0, DEPTH + 3.4, .8), 2.2, (1, 1, 1))

HINGE = bpy.data.objects.new("hinge", None)
S.collection.objects.link(HINGE)
HINGE.location = (-DW / 2 + .006, .1275, 0)
bpy.context.view_layer.update()
OPEN = [14, 45, 104]                     # degrees at which the light through the door is baked


def turn(deg):
    HINGE.rotation_euler = (0, 0, math.radians(deg))


def light(day, lamp):
    BG.inputs[1].default_value = .035 * day
    KEY.data.energy = 300 * day
    LAMP.data.energy = 1150 * lamp
    FILL.data.energy = 150 * lamp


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


MESHES = {name: join(objs, name) for name, objs in GROUPS.items()}
DOOR_MESH = MESHES["door"]
DOOR_MESH.parent = HINGE
DOOR_MESH.matrix_parent_inverse = HINGE.matrix_world.inverted()

# ---- Camera: where the page opens. The browser flies on from here ------------
FOV = 34
REST = ((2.3, -7.4, 1.5), (.1, 0, 1.42))
bpy.ops.object.camera_add()
CAM = bpy.context.object
S.camera = CAM
CAM.data.sensor_fit = "VERTICAL"
CAM.data.angle = math.radians(FOV)
CAM.location = REST[0]
CAM.rotation_euler = (Vector(REST[1]) - Vector(REST[0])).to_track_quat("-Z", "Y").to_euler()


def glow(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Emission Color"].default_value = lin(color)
    b.inputs["Emission Strength"].default_value = strength
    return m


def still(name, size, shift, samples, angle=OPEN[-1], fov=FOV):
    """What the browser shows at rest, with the parts it draws itself added."""
    CAM.data.angle = math.radians(fov)
    CAM.data.shift_x, CAM.data.shift_y = shift
    turn(angle)
    light(1, 1)
    for l in (LAMP, FILL):
        l.data.color = lin("#ff9f38")[:3]
    extra = []
    red, amber, grey = glow("red", "#e0554a", 1.2), glow("amber", "#f5a83a", 1.6), glow("grey", "#7d848d", .6)

    def bar(x, y, z, w, d, h, m):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
        bpy.context.object.scale = (w, d, h)
        bpy.context.object.data.materials.append(m)
        extra.append(bpy.context.object)

    bar((X0 + .03) / 2, LINE_Y, -.012, .03 - X0, .045, .004, red)
    bar(0, (LINE_Y + .1) / 2, -.012, .045, .1 - LINE_Y, .004, red)
    for i in DOORS:
        bar(i * STEP + DW / 2 + .28, -.048, 1.27, .07, .01, .018, amber if i == 0 else grey)
    for p in LEDS:
        bar(*p, .07, .01, .022, amber)
    S.render.resolution_x, S.render.resolution_y = size
    S.cycles.samples, S.cycles.use_denoising = samples, True
    S.view_settings.view_transform = "Standard"
    S.render.image_settings.file_format = "WEBP"
    S.render.image_settings.quality = 82
    S.render.filepath = f"{OUT}/{name}.webp"
    bpy.ops.render.render(write_still=True)
    for o in extra:
        bpy.data.objects.remove(o)
    for l in (LAMP, FILL):
        l.data.color = (1, 1, 1)
    CAM.data.shift_x = CAM.data.shift_y = 0
    CAM.data.angle = math.radians(FOV)


# Shift is a share of the image height: the door sits right of the copy, or below it.
WIDE, TALL = (-.2 * 1.6, 0), (0, .17)
if MODE == "preview":
    still("door-wide", (1440, 900), WIDE, 96)
    still("door-tall", (585, 1266), TALL, 64, fov=52)
    sys.exit()

# ---- What the browser needs to know -----------------------------------------
os.makedirs(OUT, exist_ok=True)
to_web = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
data = {
    "fov": FOV,
    "camera": {"position": to_web(REST[0]), "target": to_web(REST[1])},
    "hinge": to_web(HINGE.location),
    "open": OPEN,
    "opening": [DW, DH],
    "doors": [round(i * STEP, 3) for i in DOORS],
    "readers": [to_web((i * STEP + DW / 2 + .28, -.048, 1.27)) for i in DOORS],
    "channelZ": round(-LINE_Y, 3),
    "wallStart": round(X0, 3),
    "rackZ": round(-RACK_Y, 3),
    "leds": [to_web(p) for p in LEDS],
}
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(os.path.join(here, "../../src/components/marketing/door"), exist_ok=True)
with open(os.path.join(here, "../../src/components/marketing/door/doorway.json"), "w") as f:
    json.dump(data, f, indent=1)
    f.write("\n")

if MODE != "draft":
    still("door-wide", (2000, 1250), WIDE, 256)
    still("door-tall", (900, 1600), TALL, 256, fov=52)
if MODE == "stills":
    sys.exit()

# ---- Export -----------------------------------------------------------------
from PIL import Image

turn(0)
SIZES = {"near": 2048, "far": 1536, "door": 512, "inside": 2048}
for name, o in MESHES.items():
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # Undersides, and the back of the wall, are never seen.
    for p in o.data.polygons:
        c = o.matrix_world @ p.center
        p.select = p.normal.z < -.9 and c.z < .05 or name in ("near", "far") and p.normal.y > .9 and c.y > .15
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.delete(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0008)
    bpy.ops.object.mode_set(mode="OBJECT")

# The floor has a sheen, so bake what is seen from where the page opens.
S.render.bake.view_from = "ACTIVE_CAMERA"
LAMP_BAKE = .5                           # headroom; the shader multiplies it back


def bake(o, size, day, lamp, angle):
    light(day, lamp)
    turn(angle)
    img = bpy.data.images.new("bake", size, size, float_buffer=True)
    for m in o.data.materials:
        t = m.node_tree.nodes.get("T") or m.node_tree.nodes.new("ShaderNodeTexImage")
        t.name, t.image = "T", img
        m.node_tree.nodes.active = t
    S.cycles.samples = 48 if MODE == "draft" else 192
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    px = np.empty(size * size * 4, dtype=np.float32)
    # A GPU that runs out of memory leaves the image black and reports success.
    for _ in range(3):
        bpy.ops.object.bake(type="COMBINED", margin=5)
        img.pixels.foreach_get(px)
        if px.reshape(-1, 4)[:, :3].max() > 0:
            break
        print("BLANK, trying again", o.name, angle, flush=True)
    else:
        raise RuntimeError(f"{o.name} baked black at {angle} degrees; free some GPU memory")
    bpy.data.images.remove(img)
    return px.reshape(size, size, 4)[::-1, :, :3].clip(0, 1)


def srgb(a):
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-8) ** (1 / 2.4) - .055)


for name, o in MESHES.items():
    size = SIZES[name]
    # Doubled before encoding: the room is dark, and eight bits are few down there.
    day = bake(o, size, 1, 0, 0) * 2
    # One door angle per channel. Square-root encoded.
    lamp = np.dstack([bake(o, size, 0, LAMP_BAKE, a).max(axis=2) for a in OPEN]) ** .5
    for suffix, a in (("day", srgb(day.clip(0, 1))), ("lamp", lamp)):
        Image.fromarray((a * 255 + .5).astype("uint8")).save(f"{OUT}/door-{name}-{suffix}.webp", quality=95, method=6)
    print("BAKED", name, round(time.time() - START), "s", flush=True)

turn(0)
bpy.context.view_layer.update()
DOOR_MESH.parent = None
plain = bpy.data.materials.new("plain")
bpy.ops.object.select_all(action="DESELECT")
for o in MESHES.values():
    o.data.materials.clear()
    o.data.materials.append(plain)
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=f"{OUT}/doorway.glb", use_selection=True, export_format="GLB",
    export_normals=False, export_materials="NONE")
print("EXPORTED")

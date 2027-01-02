"""Animated illustrations for the marketing text sections.

    blender -b -P assets/blender/objects.py -- src/components/marketing/assets [all|name,name] [preview_dir]

Every scene is a function of progress t, 0 to 1. Each writes two files: <name>.webp, the finished
state, and <name>-frames.webp, a sheet of FRAMES frames that Sequence.tsx scrubs with the scroll.
With preview_dir, it writes only three quick frames there.
Blender stores the sheets' alpha without loss, so shrink each new one afterwards (below 80 the shadows show bands):

    cwebp -mt -q 76 -alpha_q 80 <name>-frames.webp -o small.webp && mv small.webp <name>-frames.webp

Run one render at a time: several at once exhaust the GPU's memory.
Same palette and light as server-room.py: matte graphite, amber where a decoy acts, red for the intruder.
"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(args[0])
ONLY = args[1].split(",") if len(args) > 1 and args[1] != "all" else None
PREVIEW = os.path.abspath(args[2]) if len(args) > 2 else None
COLS, ROWS = 6, 5
FRAMES = COLS * ROWS

FRAME, UNIT, VENT, EAR = "#343940", "#666d77", "#1d2024", "#8b929c"
LIGHT, LEG, DARK, SOFT = "#a3a9b1", "#2a2e33", "#202327", "#4a5059"
WOOD, PAPER, AMBER = "#a08a6c", "#d4d6d8", "#f5a83a"
RED = "#c9482f"


def lin(h):
    return [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)] + [1]


def seg(t, a, b):
    """Eased progress of the part of t between a and b."""
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


def mix(a, b, k):
    return "#" + "".join(f"{round(int(a[i:i + 2], 16) * (1 - k) + int(b[i:i + 2], 16) * k):02x}" for i in (1, 3, 5))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = "GPU"
    except TypeError as e:
        print("GPU unavailable, using CPU:", e)
    MATS.clear()
    RACKS.clear()
    return s


MATS = {}
RACKS = {}


def mat(color, glow=0):
    key = (color, glow)
    if key not in MATS:
        m = bpy.data.materials.new(color)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(color)
        b.inputs["Roughness"].default_value = .7
        if glow:
            # Lights its surroundings at `glow`, but the camera sees the plain colour.
            b.inputs["Emission Color"].default_value = lin(color)
            b.inputs["Emission Strength"].default_value = glow
            nt = m.node_tree
            flat, ray, mix = (nt.nodes.new(t) for t in ("ShaderNodeEmission", "ShaderNodeLightPath", "ShaderNodeMixShader"))
            flat.inputs["Color"].default_value = lin(color)
            nt.links.new(ray.outputs["Is Camera Ray"], mix.inputs[0])
            nt.links.new(b.outputs[0], mix.inputs[1])
            nt.links.new(flat.outputs[0], mix.inputs[2])
            nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
        MATS[key] = m
    return MATS[key]


def finish(o, m, bevel, seg=3):
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, seg, "ANGLE"
    o.data.materials.append(m)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    return o


def box(x, y, z, w, d, h, m, bevel=.01, rot=(0, 0, 0)):
    """A box centred on x, y and standing on z."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2), rotation=rot)
    o = bpy.context.object
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m if not isinstance(m, str) else mat(m), min(bevel, min(w, d, h) * .4))


def cyl(x, y, z, r, h, m, rot=(0, 0, 0), bevel=.006):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=72, location=(x, y, z), rotation=rot)
    return finish(bpy.context.object, mat(m) if isinstance(m, str) else m, bevel)


def strip(path, width, thick, m):
    """A ribbon swept along (y, z) points, centred on x = 0."""
    verts = [(s * width / 2, y, z) for y, z in path for s in (-1, 1)]
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(path) - 1)]
    me = bpy.data.meshes.new("strip")
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("strip", me)
    bpy.context.collection.objects.link(o)
    sol = o.modifiers.new("s", "SOLIDIFY")
    sol.thickness = thick
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    return finish(o, mat(m), 0)


def rack(x, y, z, s, lit=0, rot=0):
    """A rack at scale s, standing on z. `lit` is the width of a decoy's lamps, 0 for a real machine."""
    if lit not in RACKS:
        before = set(bpy.data.objects)
        box(0, .5, 0, .9, 1, 2.1, FRAME, .02)
        for k in range(8):
            zz = .12 + k * .24
            box(0, -.01, zz, .74, .05, .215, UNIT, .012)
            for c in range(5):
                box(-.26 + c * .095, -.035, zz + .04, .075, .02, .135, VENT, .005)
            if lit:
                box(.32 - lit / 2, -.05, zz + .07, lit, .02, .035 + lit * .2, mat(AMBER, 9), .004)
        parts = set(bpy.data.objects) - before
        for o in parts:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            for m in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=m.name)
        for o in parts:
            o.select_set(True)
        bpy.ops.object.join()
        o = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.data.use_fake_user = True
        RACKS[lit] = o.data
        bpy.data.objects.remove(o)
    o = bpy.data.objects.new("rack", RACKS[lit])
    bpy.context.collection.objects.link(o)
    o.location, o.scale, o.rotation_euler = (x, y, z), (s, s, s), (0, 0, rot)
    return o


def ball(x, y, z, r, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=(x, y, z))
    return finish(bpy.context.object, mat(m) if isinstance(m, str) else m, 0)


def ring(x, y, z, r, thick, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=64, minor_segments=18, location=(x, y, z), rotation=rot)
    return finish(bpy.context.object, mat(m), 0)


def moved(build, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
    """Everything `build` makes, moved as one piece about the origin."""
    before = set(bpy.data.objects)
    build()
    parts = set(bpy.data.objects) - before
    e = bpy.data.objects.new("pivot", None)
    bpy.context.collection.objects.link(e)
    for o in parts:
        if o.parent is None:
            o.parent = e
    e.location, e.rotation_euler, e.scale = loc, rot, (scale,) * 3


def tape(fed):
    """The tape's (y, z) points for a length fed out: off the roll, through the slot, over the edge, along the table."""
    pts = [(.085, .82), (.06, .74), (-.02, .66), (-.14, .595), (-.3, .565), (-.42, .56)]
    pts += [(-.42 - .17 * math.sin(a), .39 + .17 * math.cos(a)) for a in [i * math.pi / 20 for i in range(1, 11)]]
    pts += [(-.59, .39 - i * .05) for i in range(1, 4)]
    pts += [(-.82 + .23 * math.cos(a), .24 - .23 * math.sin(a)) for a in [i * math.pi / 20 for i in range(1, 11)]]
    table = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    pts.append((-4, .01))
    bend = 1.5 * min(1, max(0, (fed - table) / .5))  # the free end curls up once it lies on the table
    curl = .3 if bend else 0
    out, left = [pts[0]], fed - curl
    for a, b in zip(pts, pts[1:]):
        d = math.dist(a, b)
        n = max(1, math.ceil(min(d, left) / .04))
        for i in range(1, n + 1):
            k = min(d, left) / d * i / n
            out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k))
        left -= d
        if left <= 1e-6:
            break
    if curl:
        y, z, n = *out[-1], 16
        for i in range(n):
            a = bend * (i + .5) / n
            y, z = y - curl / n * math.cos(a), z + curl / n * math.sin(a)
            out.append((y, z))
    return out


def recorder(t):
    """Paper-tape recorder: every command, in order."""
    box(0, .1, 0, 1.5, 1.05, .5, FRAME, .05)
    box(0, .1, .5, 1.38, .93, .03, UNIT, .012)
    box(0, -.24, .525, 1.0, .05, .035, DARK, .008)
    for s in (-1, 1):
        box(s * .6, .32, .53, .05, .34, .46, UNIT, .018)
    fed = .75 + 1.95 * seg(t, 0, 1)
    turn = fed / .235
    cyl(0, .32, .82, .235, .92, PAPER, rot=(0, math.pi / 2, 0), bevel=.004)
    cyl(0, .32, .82, .05, 1.3, EAR, rot=(0, math.pi / 2, 0))
    for s in (-1, 1):
        cyl(s * .64, .32, .82, .1, .045, EAR, rot=(0, math.pi / 2, 0), bevel=.012)
        for k in range(3):
            a = turn + k * math.tau / 3
            cyl(s * .664, .32 + .06 * math.cos(a), .82 + .06 * math.sin(a), .016, .01, DARK, rot=(0, math.pi / 2, 0), bevel=0)
    pts = tape(fed)
    strip(pts, .84, .004, PAPER)
    # Printed lines keep their place on the tape: short strokes, two of them flagged.
    lines = [(.2, 0), (.5, 0), (.3, 0), (.52, 1), (.6, 1), (.26, 0), (.44, 0), (.34, 0), (.56, 0), (.22, 0), (.48, 0), (.3, 0)]
    for i, (w, hot) in enumerate(lines):
        want = fed - .3 - i * .135
        if want < .7:
            break
        for a, b in zip(pts, pts[1:]):
            d = math.dist(a, b)
            if want <= d:
                break
            want -= d
        k = want / d
        tilt = math.atan2(a[1] - b[1], a[0] - b[0])
        y = a[0] + (b[0] - a[0]) * k - .0035 * math.sin(tilt)
        z = a[1] + (b[1] - a[1]) * k + .0035 * math.cos(tilt) - .001
        box(-.34, y, z, .05, .022, .002, "#6d737b", 0, rot=(tilt, 0, 0))
        box(-.27 + w / 2, y, z, w, .022, .002, RED if hot else "#33373c", 0, rot=(tilt, 0, 0))
    box(.52, -.427, .33, .16, .02, .05, mat(AMBER, 9), .008)
    for k in range(3):
        cyl(-.55 + k * .15, -.43, .355, .045, .03, UNIT, rot=(math.pi / 2, 0, 0))
    return (2.9, -4.5, 3.3), (0, -.72, .26), 30


def pawn(x, y, z, s=1):
    """The intruder."""
    cyl(x, y, z + .025 * s, .075 * s, .05 * s, RED, bevel=.012 * s)
    cyl(x, y, z + .11 * s, .03 * s, .14 * s, RED, bevel=.012 * s)
    ball(x, y, z + .2 * s, .062 * s, RED)


def trail(pin, upto, z=.14):
    """Dashes along a route, drawn as far as `upto`, 0 to 1."""
    lengths = [math.dist(a, b) for a, b in zip(pin, pin[1:])]
    done = 0
    for (a, b), d in zip(zip(pin, pin[1:]), lengths):
        n = max(1, round(d / .1))
        for k in range(n):
            f = (k + .5) / n
            if (done + f * d) / sum(lengths) <= upto:
                box(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z, .055, .018, .01, mat("#e0523c", 1.2), 0,
                    rot=(0, 0, math.atan2(b[1] - a[1], b[0] - a[0])))
        done += d


def model(t):
    """The simulator: the same room, as a scale model on a table, put together and then attacked."""
    box(0, 0, 0, 3.2, 2.3, .09, WOOD, .018)
    box(0, 0, .09, 3.0, 2.1, .035, SOFT, .008)
    for i in range(6):
        for j in range(4):
            box(-1.25 + i * .5, -.765 + j * .51, .125, .485, .495, .014, UNIT, .005)
    arrived = t > .86
    for i in range(5):
        x = -1.02 + i * .46 if i < 4 else 1.02
        rack(x, .32, .139 + .5 * (1 - seg(t, .04 + i * .08, .26 + i * .08)), .36, lit=.1 if i == 4 and arrived else 0)
    for i, (x, y, r) in enumerate(((-.82, -.5, .1), (-.1, -.55, -.06))):
        lift = .3 * (1 - seg(t, .1 + i * .12, .36 + i * .12))
        box(x, y, .139 + lift, .42, .2, .16, LIGHT, .01, rot=(0, 0, r))
        box(x, y + .05, .3 + lift, .2, .016, .12, DARK, .006, rot=(0, 0, r))
    trail([(.42, -.7), (.62, -.16), (1.02, .22)], seg(t, .55, .9))
    pawn(.42, -.7, .139)
    return (3.1, -5.1, 3.6), (.02, -.05, .24), 33


def host(t):
    """Your host: one container slides into a frame that holds it, and lights up."""
    for z in (0, 1.16):
        box(0, 0, z, 1.5, 1.3, .1, FRAME, .03)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * .68, sy * .58, .1, .09, .09, 1.06, FRAME, .015)
    for s in (-1, 1):
        box(s * .36, -.3, .1, .06, 1.7, .08, UNIT, .01)
    on = seg(t, .62, .95)

    def container():
        box(0, 0, .28, .84, .74, .66, mat(mix("#5b4a31", AMBER, on), 5 * on), .03)
        for k in range(5):
            box(-.32 + k * .16, 0, .27, .03, .77, .68, DARK, .006)
        box(0, 0, .18, 1.0, .9, .1, UNIT, .02)
    moved(container, (0, -.95 * (1 - seg(t, 0, .65)), 0))
    return (2.9, -4.1, 2.5), (0, -.15, .55), 31


def key(m):
    ring(-.42, 0, 0, .17, .042, m)
    cyl(.07, 0, 0, .036, .68, m, rot=(0, math.pi / 2, 0))
    for x, h in ((.25, .13), (.36, .17)):
        box(x, -h / 2, -.025, .06, h, .05, m, .008)


def ingest(t):
    """Ingest: a key, and a slot that only takes things in."""
    box(0, .25, 0, 1.5, .8, 1.25, FRAME, .05)
    box(0, -.16, .72, 1.02, .04, .24, UNIT, .02)
    box(0, -.185, .8, .78, .02, .08, VENT, .004)
    # Two sheets go in whole; the third is still on its way.
    for a, b, end in ((.1, .42, .2), (.38, .7, .2), (.66, 1, -.3)):
        if a < t or a == .1:
            k = seg(t, a, b)
            y = -.66 + (end + .66) * k
            if y < .15:
                box(0, y, .815 - .06 * max(0, -.3 - y), .62, .5, .012, PAPER, .003, rot=(.16 if y < -.25 else 0, 0, 0))
    k = seg(t, 0, .4)
    moved(lambda: key(AMBER), (0, -.72 - .12 * (1 - k), .045), (0, 0, -.7 * (1 - k)))
    return (2.4, -4.05, 2.4), (0, -.2, .5), 31


def storage(t):
    """Storage: one cabinet per team, one drawer opening on the file you asked for."""
    box(0, .2, 0, 1.4, .95, 1.5, FRAME, .035)
    for k in range(4):
        z = .08 + k * .345
        out = .5 * seg(t, 0, .65) if k == 2 else 0
        box(0, -.285 - out, z, 1.24, .05, .315, UNIT, .016)
        box(0, -.325 - out, z + .2, .3, .03, .035, EAR, .01)
        box(0, -.315 - out, z + .07, .2, .012, .075, DARK, .004)
        if out > .01:
            shut = .5 - out
            for s in (-1, 1):
                box(s * .58, -.3 + shut, z + .02, .025, .5, .22, SOFT, .005)
            box(0, -.3 + shut, z + .01, 1.16, .5, .02, SOFT, 0)
            for c in range(9):
                up = .15 * seg(t, .6, 1) if c == 3 else 0
                box(0, -.72 + c * .058 + shut, z + .03 + up, 1.06, .012, .235 + .02 * (c % 3), AMBER if c == 3 else PAPER, .003, rot=(-.1, 0, 0))
    return (2.5, -3.8, 2.75), (0, -.12, .68), 30


def dashboard(t):
    """Dashboard: the session timeline on a monitor."""
    def monitor():
        box(0, .1, 0, .8, .5, .035, LEG, .014)
        box(0, .18, .03, .12, .06, .5, LEG, .015)
        box(0, .08, .34, 1.9, .07, 1.12, DARK, .03)
        box(0, .038, .39, 1.8, .012, 1.02, "#16191d", .004)
        f = .028
        for k, (w, c) in enumerate([(.5, "#8b929c"), (.9, "#666d77"), (.66, "#666d77"), (1.1, AMBER), (.8, "#666d77")]):
            z = 1.2 - k * .165
            grow = seg(t, .12 + k * .13, .32 + k * .13)
            if grow:
                box(-.76, f, z, .05, .006, .05, mat(c, .9), 0)
                box(-.64 + w * grow / 2, f, z + .005, w * grow, .006, .038, mat(c, .9), 0)
        for k, h in enumerate([.1, .2, .14, .32, .22]):
            grow = seg(t, .5 + k * .07, .72 + k * .07)
            if grow:
                box(.58 + k * .052, f, .46, .034, .006, h * grow, mat(AMBER if k == 3 else "#666d77", .9), 0)
    moved(monitor, rot=(0, 0, -.55 * (1 - seg(t, 0, .8))))
    return (1.9, -4.0, 2.0), (0, 0, .72), 31


def plinth(w=2.9, d=2.3):
    box(0, 0, 0, w, d, .09, SOFT, .02)
    box(0, 0, .09, w - .12, d - .12, .02, UNIT, .006)
    return .11


VIEW = (2.9, -4.7, 3.5), (0, -.02, .28), 35


def plan(spots):
    """A pricing plan: one decoy for every sensor it includes, on a floor with room for fifty."""
    def build(t):
        top = plinth()
        for c in range(10):
            for r in range(5):
                box(-1.17 + c * .26, -.8 + r * .41, top, .2, .24, .004, FRAME, 0)
        order = sorted(spots, key=lambda s: (s[1], s[0]))
        for i, (c, r) in enumerate(order):
            a = .72 * i / max(1, len(order))
            if t > a or i == 0:
                rack(-1.17 + c * .26, -.91 + r * .41, top + .45 * (1 - seg(t, a, a + .28)), .22, lit=.5)
        return VIEW
    return build


def beacon(t):
    """A machine that keeps calling out."""
    top = plinth()
    for i in range(3):
        rack(-1.0 + i * .5, .3, top, .42, lit=0)
    box(-.0, .28, top + .9, .2, .2, .05, RED, .015)
    # The far end: a mast.
    for k in range(3):
        cyl(1.05, -.35, top + .2 + k * .36, .05 - k * .012, .4, EAR)
    cyl(1.05, -.35, top + .03, .2, .06, DARK, bevel=.015)
    ball(1.05, -.35, top + 1.16, .07, RED)
    a, b = Vector((0, .28, top + .98)), Vector((1.05, -.35, top + 1.16))
    for k in range(8):
        f = t * 1.6 - k * .2
        if 0 < f < 1:
            p = a.lerp(b, f)
            ball(p.x, p.y, p.z + .42 * 4 * f * (1 - f), .045, mat("#e0523c", 1.2))
    return VIEW


def ransomware(t):
    """Locks close on one machine after another."""
    top = plinth()
    for i in range(4):
        x = -.96 + i * .64
        rack(x, .25, top, .46)
        k = seg(t, .02 + i * .22, .24 + i * .22)
        if k or i == 0:
            z = top + .36 + .5 * (1 - k)
            y = .12
            ring(x, y, z + .2, .085, .024, EAR, rot=(math.pi / 2, 0, 0))
            box(x, y, z - .03, .3, .1, .24, RED, .03)
            cyl(x, y - .055, z + .1, .026, .02, DARK, rot=(math.pi / 2, 0, 0), bevel=0)
            box(x, y - .055, z + .03, .018, .02, .07, DARK, 0)
    return VIEW


def injection(t):
    """A probe in the database, and the rows that come out of it."""
    top = plinth()
    for k in range(3):
        cyl(-.5, .3, top + .15 + k * .29, .52, .25, UNIT, bevel=.03)
        cyl(-.5, .3, top + .15 + k * .29, .525, .04, VENT, bevel=0)
    push = seg(t, 0, .3)
    x = .28 + .5 * (1 - push)
    cyl(x + .22, .3, top + .44, .09, .5, RED, rot=(0, math.pi / 2, 0), bevel=.02)
    cyl(x - .12, .3, top + .44, .03, .3, EAR, rot=(0, math.pi / 2, 0))
    cyl(x + .5, .3, top + .44, .13, .05, RED, rot=(0, math.pi / 2, 0), bevel=.015)
    # Rows slide out of the front of the lowest disc into a pile.
    for k in range(6):
        g = seg(t, .28 + k * .1, .5 + k * .1)
        if g:
            box(-.5 + .95 * g, .0 - .62 * g, top + .1 + (.005 + k * .045 - .1) * g, .5, .26, .035, PAPER if k % 3 else AMBER, .006, rot=(0, 0, .12 * math.sin(k * 2.1) * g))
    return VIEW


def bruteforce(t):
    """A dozen keys, tried one after another."""
    top = plinth()
    box(0, .35, top, .62, .5, .95, FRAME, .04)
    box(0, .085, top + .2, .36, .04, .5, UNIT, .02)
    hit = seg(t, .88, 1)
    cyl(0, .06, top + .5, .07, .03, mat(mix(VENT, AMBER, hit), 6 * hit) if hit else VENT, rot=(math.pi / 2, 0, 0))
    box(0, .055, top + .3, .05, .03, .17, mat(mix(VENT, AMBER, hit), 6 * hit) if hit else VENT, 0)
    for i in range(12):
        a = math.pi * (1.06 + .88 * i / 11)
        c = .04 + i * .075
        lunge = .2 * max(0, 1 - abs(t - c) / .07) if i < 11 else .2 * seg(t, .84, .96)
        r = 1.02 - lunge
        hot = i == 11
        moved(lambda: key(RED if hot or t > c else EAR), (r * 1.14 * math.cos(a), .34 + r * 1.12 * math.sin(a), top + .03), (0, 0, a + math.pi), .42)
    return VIEW


def pivot(t):
    """One foothold, then the next machine along."""
    top = plinth()
    spots = [(-1.0, -.5), (-.42, .1), (.3, -.3), (.95, .35)]
    for i, (x, y) in enumerate(spots):
        rack(x, y, top, .36 + .05 * (i == 3))
    p = min(2.9999, 3 * t)
    i = int(p)
    f = seg(p - i, .12, .9)
    (x0, y0), (x1, y1) = spots[i], spots[i + 1]
    h0, h1 = ((.36 + .05 * (k == 3)) * 2.1 for k in (i, i + 1))
    for k in range(i + 1):
        # A red cap stays on every machine already taken.
        box(spots[k][0], spots[k][1] + .18, top + .36 * 2.1, .26, .28, .012, RED, .004)
    pawn(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + .18, top + .012 + h0 + (h1 - h0) * f + .2 * 4 * f * (1 - f), 1.4)
    return VIEW


def flood(t):
    """More visitors than the gate can take."""
    top = plinth()
    for s in (-1, 1):
        box(s * .8, .42, top, 1.12, .14, .62, FRAME, .03)
        box(s * .21, .42, top, .1, .2, .74, UNIT, .02)
    box(0, .42, top + .7, .52, .2, .09, UNIT, .02)
    rack(0, .68, top, .3, lit=0)
    n = 0
    for row in range(9):
        for c in range(min(3 + row * 2, 15)):
            w = min(3 + row * 2, 15)
            x, y = (c - (w - 1) / 2) * .165, .2 - row * .145
            j = math.sin(n * 12.9898) * 43758.5453
            j -= math.floor(j)
            k = seg(t, .05 * row + .2 * j, .45 + .05 * row + .2 * j)
            back = (1 - k) * (.35 + .5 * j)
            # Nothing leaves the plinth: late arrivals drop in from above its front edge.
            yy = max(-1.02, y - back)
            drop = max(0, (y - back) * -1 - 1.02)
            if k > 0 or row < 2:
                ball(x, yy, top + .065 + drop * 1.2, .065, RED if j > .25 else "#a33a26")
            n += 1
    return VIEW


ROW = [(c, r) for r in (1, 3) for c in (1, 3, 5, 7, 9)]
# name: scene, still size, frame size
SHOTS = {
    "recorder": (recorder, (1440, 1200), (900, 750)),
    "model": (model, (1600, 1200), (960, 720)),
    "host": (host, (1120, 980), (720, 630)),
    "ingest": (ingest, (1120, 980), (720, 630)),
    "storage": (storage, (1120, 980), (720, 630)),
    "dashboard": (dashboard, (1120, 980), (720, 630)),
    "plan-free": (plan([(5, 2)]), (720, 540), (480, 360)),
    "plan-starter": (plan([(2, 2), (5, 2), (8, 2)]), (720, 540), (480, 360)),
    "plan-pro": (plan(ROW), (720, 540), (480, 360)),
    "plan-business": (plan([(c, r) for r in range(5) for c in range(10)]), (720, 540), (480, 360)),
    "attack-beacon": (beacon, (800, 600), (560, 420)),
    "attack-ransomware": (ransomware, (800, 600), (560, 420)),
    "attack-injection": (injection, (800, 600), (560, 420)),
    "attack-bruteforce": (bruteforce, (800, 600), (560, 420)),
    "attack-pivot": (pivot, (800, 600), (560, 420)),
    "attack-flood": (flood, (800, 600), (560, 420)),
}


def feather(px):
    """Fade the contact shadow out before the frame edge, so the cut-out shows no rectangle."""
    h, w = px.shape[:2]
    x, y = np.arange(w) / (w - 1), np.arange(h) / (h - 1)
    edge = np.minimum(np.minimum(x, 1 - x)[None, :], np.minimum(y, 1 - y)[:, None])
    t = np.clip(edge / .16, 0, 1)
    shadow = (px[..., 3] < .9) & (px[..., :3].max(axis=2) < .08)
    px[..., 3] *= np.where(shadow, t * t * (3 - 2 * t), 1)


def stage(S):
    """Light and floor, shared by every frame of a shot."""
    # Keeps the contact shadow and lets the page colour through everything else.
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.is_shadow_catcher = True
    world = bpy.data.worlds.new("w")
    S.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.72, .84, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .34
    for loc, size, power, color in (((-4, -3.5, 5.5), 2.2, 420, (.94, .97, 1)), ((3.5, 4, 3.2), 2, 190, (.8, .9, 1))):
        bpy.ops.object.light_add(type="AREA", location=loc)
        o = bpy.context.object
        o.data.size, o.data.energy, o.data.color = size, power, color
        o.rotation_euler = (Vector((0, 0, .4)) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    S.camera = bpy.context.object
    S.cycles.use_denoising = True
    S.cycles.denoising_use_gpu = S.cycles.device == "GPU"
    S.render.film_transparent = True
    S.view_settings.view_transform = "Standard"
    im = S.render.image_settings
    im.file_format, im.color_mode = "PNG", "RGBA"


def shoot(S, build, t, size, samples):
    """One frame, as rows of straight RGBA from the bottom up."""
    kept = set(bpy.data.objects)
    pos, target, fov = build(t)
    S.camera.location = pos
    S.camera.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    S.camera.data.angle = math.radians(fov)
    S.cycles.samples = samples
    S.render.resolution_x, S.render.resolution_y = size
    S.render.filepath = os.path.join(bpy.app.tempdir, "frame.png")
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(S.render.filepath)
    px = np.empty(size[0] * size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    for o in set(bpy.data.objects) - kept:
        bpy.data.objects.remove(o)
    px = px.reshape(size[1], size[0], 4)
    feather(px)
    return px


def save(px, path, quality):
    h, w = px.shape[:2]
    img = bpy.data.images.new("out", w, h, alpha=True)
    img.pixels.foreach_set(px.ravel())
    img.file_format = "WEBP"
    img.save(filepath=path, quality=quality)
    bpy.data.images.remove(img)


if ONLY and set(ONLY) - set(SHOTS):
    sys.exit(f"Unknown scene: {', '.join(set(ONLY) - set(SHOTS))}")

for name, (build, still, size) in SHOTS.items():
    if ONLY and name not in ONLY:
        continue
    S = reset()
    stage(S)
    w, h = size
    if PREVIEW:
        save(np.concatenate([shoot(S, build, t, size, 24) for t in (0, .5, 1)], axis=1), f"{PREVIEW}/{name}.webp", 80)
        continue
    save(shoot(S, build, 1, still, 384), f"{OUT}/{name}.webp", 86)
    sheet = np.zeros((h * ROWS, w * COLS, 4), dtype=np.float32)
    for i in range(FRAMES):
        row, col = ROWS - 1 - i // COLS, i % COLS  # image rows start at the bottom
        sheet[row * h:(row + 1) * h, col * w:(col + 1) * w] = shoot(S, build, i / (FRAMES - 1), size, 160)
    save(sheet, f"{OUT}/{name}-frames.webp", 78)
    print("done", name, flush=True)

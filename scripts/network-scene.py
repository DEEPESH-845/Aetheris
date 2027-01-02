"""Builds the dashboard network model: three places and one decoy tile, with baked light.

Run from the repository root, about two minutes on an Apple M5:
    blender -b --factory-startup -P scripts/network-scene.py

Writes network.glb, network-day.webp and network-glow.webp to src/components/network/.
Each piece is baked alone at its own origin, so the page can put any number of decoys anywhere.
The glow is baked white: the page tints it amber for a visitor and red for a login.
Decoys stand on the front half of each place. SLOTS in NetworkCanvas.tsx holds the spots.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import scene_kit as kit
from scene_kit import DARK, DESK, FLOOR, RACK, UNIT, WALL

OUT = os.path.join(os.getcwd(), "src/components/network")
# Far enough apart that no piece shades or lights another.
APART = 40
pieces = ["tile", "edge", "office", "cloud"]
parts = []
at = 0


def box(x, y, z, w, h, d, colour, bevel=0.02):
    parts.append(kit.solid((x + at, y, z), (w, h, d), colour, bevel))


def finish(name):
    """Joins the boxes so far and remembers them as one vertex group, to split them after the bake."""
    global parts
    o = kit.join(parts, name)
    o.vertex_groups.new(name=name).add(range(len(o.data.vertices)), 1, "REPLACE")
    parts = []
    return o


def place():
    box(0, -0.12, 0, 7, 0.24, 5, FLOOR, 0.05)
    box(0, -0.32, 0, 6.7, 0.18, 4.7, DARK, 0.03)


joined = []
for index, name in enumerate(pieces):
    at = index * APART
    if name == "tile":
        box(0, 0.04, 0, 1.3, 0.08, 1.3, UNIT, 0.025)
        kit.rack(box, 0, 0, panels=False)
    else:
        place()
    if name == "edge":
        # A gate in a wall: the line between the internet and the rest.
        for x in (-2.2, 2.2):
            box(x, 0.8, -1.7, 2.4, 1.6, 0.24, WALL)
        box(0, 1.5, -1.7, 2.0, 0.2, 0.24, WALL)
        for x in (-0.94, 0.94):
            box(x, 0.8, -1.7, 0.14, 1.6, 0.34, DARK)
        box(-2.4, 0.16, -1.1, 1.2, 0.32, 0.5, RACK)
        for i in range(5):
            box(-2.8 + i * 0.2, 0.18, -0.84, 0.1, 0.08, 0.03, DARK, 0)
    if name == "office":
        box(0, 0.6, -2.4, 7, 1.2, 0.18, WALL)
        for x in (-2.1, 0.2):
            kit.desk(box, x, -1.75)
        for i in range(2):
            box(1.75 + i * 0.68, 0.45, -2.05, 0.64, 0.9, 0.45, DESK)
            box(1.75 + i * 0.68, 0.62, -1.815, 0.2, 0.025, 0.03, DARK, 0)
        box(3.1, 0.2, -2.05, 0.38, 0.4, 0.38, DESK, 0.04)
        parts += kit.leaves(3.1 + at, -2.05)
    if name == "cloud":
        for i in range(6):
            kit.rack(box, -2.6 + i * 1.04, -1.75)
    joined.append(finish(name))

everything = kit.join(joined, "everything")
kit.unwrap(everything)
lamp = kit.lamp(0, 0, "#ffffff")
kit.bake(everything, os.path.join(OUT, "network-day.webp"), 2048, 0.75, 2.6, 0, 0.02)
kit.bake(everything, os.path.join(OUT, "network-glow.webp"), 1024, 0, 0, 26, 0.0002)

done = [lamp]
for index, name in enumerate(pieces):
    kit.select(everything)
    if index < len(pieces) - 1:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="DESELECT")
        everything.vertex_groups.active_index = everything.vertex_groups[name].index
        bpy.ops.object.vertex_group_select()
        bpy.ops.mesh.separate(type="SELECTED")
        bpy.ops.object.mode_set(mode="OBJECT")
        piece = next(o for o in bpy.context.selected_objects if o != everything)
    else:
        piece = everything
    piece.name = name
    kit.select(piece)
    piece.location.x -= index * APART
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    piece.vertex_groups.clear()
    done.append(piece)
kit.export(done, os.path.join(OUT, "network.glb"))

"""Builds the landing page office: geometry, baked light and the decoy's own light.

Run from the repository root, about two minutes on an Apple M5:
    blender -b --factory-startup -P scripts/office-scene.py

Writes office.glb, office-day.webp and office-decoy.webp to src/components/marketing/office/.
The decoy's light is baked alone so the page can switch it without lighting anything at runtime.
OfficeCanvas.tsx holds the decoy position and the floor path, so move those too when the layout changes.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_kit as kit
from scene_kit import DARK, DESK, FLOOR, WALL

OUT = os.path.join(os.getcwd(), "src/components/marketing/office")
DECOY = (4.1, 1.1)
parts = []


def box(x, y, z, w, h, d, colour, bevel=0.02):
    parts.append(kit.solid((x, y, z), (w, h, d), colour, bevel))


box(0, -0.12, 0, 12, 0.24, 8, FLOOR, 0.04)
box(0, -0.34, 0, 11.6, 0.2, 7.6, DARK, 0.03)
box(0, 0.6, -3.9, 12, 1.2, 0.2, WALL)
box(-5.9, 0.6, 0.1, 0.2, 1.2, 7.8, WALL)
box(1.6, 0.6, -2.45, 0.14, 1.2, 2.7, WALL)
box(1.6, 0.6, 2.6, 0.14, 1.2, 2.6, WALL)
for dx in (-4.3, -2.0):
    for dz in (-2.2, 0.3, 2.6):
        kit.desk(box, dx, dz)
for rz in (-2.9, -0.9, 1.1):
    for rx in (2.9, DECOY[0]):
        kit.rack(box, rx, rz, panels=(rx, rz) != DECOY)
for i in range(3):
    box(-0.45 + i * 0.68, 0.45, -3.55, 0.64, 0.9, 0.45, DESK)
    box(-0.45 + i * 0.68, 0.62, -3.315, 0.2, 0.025, 0.03, DARK, 0)
plants = [(-5.35, 3.3), (1.05, -2.6), (5.4, -3.35)]
for px, pz in plants:
    box(px, 0.2, pz, 0.38, 0.4, 0.38, DESK, 0.04)
for px, pz in plants:
    parts += kit.leaves(px, pz)
room = kit.join(parts, "room")
kit.unwrap(room)
lamp = kit.lamp(*DECOY, "#f5a83a")

kit.bake(room, os.path.join(OUT, "office-day.webp"), 2048, 0.75, 2.6, 0, 0.02)
kit.bake(room, os.path.join(OUT, "office-decoy.webp"), 1024, 0, 0, 26, 0.0005)
kit.export((room, lamp), os.path.join(OUT, "office.glb"))

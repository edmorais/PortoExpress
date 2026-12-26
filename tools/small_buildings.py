"""Small buildings of one storey that stand alone, such as bus shelters, kiosks and sheds. The Blender map gives them a
height by chance and nothing else, so they would look like little shops and flats. They become plain low blocks,
white or the colour of stone, without windows.

Which ones: up to MOST square metres and one storey high in the map, or known to be small in OpenStreetMap
(data/porto-small.json, made by tools/fetch-small.mjs), and in both cases with no other building at their sides. Roofs on
posts, such as those of petrol stations and platforms, may be much larger.
"""
import json, math, os
from collections import defaultdict
import numpy as np
from facades import Facades

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-small.json')
MOST, LARGEST, CANOPY = 200, 700, 5000   # square metres: in general, for what is known to be simple, and for roofs on posts
TOUCH = .3                 # metres of wall that may have a neighbour
ONE = 5.05                 # what has one storey in the map is not higher than this
SHELTER = 3.2
SIMPLE = {'shelter', 'roof', 'shed', 'hut', 'cabin', 'kiosk', 'toilets', 'carport', 'garage', 'garages', 'service', 'transformer_tower', 'greenhouse', 'guardhouse'}


OPEN = {'shelter', 'roof', 'carport'}


class Level:
    """Flat land."""
    many = staticmethod(lambda x, z: np.zeros(len(x)))


def alone(faces, owner, bounds):
    """For every building that stands on the ground at height 0: whether nothing touches it, its area and its height."""
    f = Facades.__new__(Facades)
    f.bounds, f.faces, f.owner, f.base, f.terrain, f.forts, f.blocks = bounds, faces, owner, np.zeros(len(faces)), Level, [], []
    f.walls(); f.look()
    wide = ((f.end - f.start) / np.diff(f.first))[f.column_wall]
    touched = np.bincount(f.wall_owner[f.column_wall], (f.beside > 1.2) * wide, len(f.area))
    return touched < TOUCH, f.area, f.peak


def find(pos, tri, label, bounds, project, skip):
    """The new height of every small building that stands alone. skip: numbers of shapes to leave as they are."""
    n = label.max() + 1
    lone, area, high = alone(pos[tri].astype(np.float64), label[tri[:, 0]], bounds)
    low, x0, z0, x1, z1 = (np.full(n, 1e9) for _ in range(5))
    np.minimum.at(low, label, pos[:, 1]); np.minimum.at(x0, label, pos[:, 0]); np.minimum.at(z0, label, pos[:, 2])
    np.minimum.at(x1, label, -pos[:, 0]); np.minimum.at(z1, label, -pos[:, 2])
    lone = np.r_[lone, np.zeros(n - len(lone), bool)] & (low < .1)
    lone[list(skip)] = False
    area, high = (np.r_[v, np.zeros(n - len(v))] for v in (area, high))
    x, z = (x0 - x1) / 2, (z0 - z1) / 2
    grid = defaultdict(list)
    for i in np.flatnonzero(lone).tolist():
        grid[int(x[i] // 5), int(z[i] // 5)].append(i)
    kinds = {}
    with open(DATA, encoding='utf8') as f:
        for b in json.load(f)['small']:
            px, pz = project(*b['at'])
            near = [i for a in (-1, 0, 1) for c in (-1, 0, 1) for i in grid.get((int(px // 5) + a, int(pz // 5) + c), ()) if math.hypot(x[i] - px, z[i] - pz) < 2]
            if near:
                kinds[min(near, key=lambda i: math.hypot(x[i] - px, z[i] - pz))] = b['kind']
    out = {}
    for i in np.flatnonzero(lone & (area > 1)).tolist():
        kind = kinds.get(i)
        if area[i] < (CANOPY if kind in OPEN else LARGEST if kind in SIMPLE else MOST) and (kind or high[i] < ONE):
            out[i] = min(float(high[i]), 5 if area[i] > LARGEST else SHELTER if kind == 'shelter' else 4.4 if area[i] > 250 else 3 + .8 * ((i * 2654435761) % 4294967296) / 4294967296)
    return out

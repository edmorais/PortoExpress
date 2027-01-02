"""The landmarks of the city. Their models are in landmarks_centre.py, landmarks_baixa.py, landmarks_ribeira.py,
landmarks_west.py, landmarks_east.py, landmarks_north.py, landmarks_gaia.py, landmarks_matosinhos.py, landmarks_town.py,
landmarks_slope.py, landmarks_further.py and landmarks_palaces.py.

Outlines and most heights are those of OpenStreetMap, given there in metres from the middle of each front (see Model in
model_kit.py). Everything between them follows what the buildings look like, simplified to what one notices from a passing
car. There are no names, coats of arms or signs on them.

export_map.py takes the shapes of the Blender map away where a landmark stands, and lets plain blocks with the same
outline (Model.solids) take part in everything else: pavements, addresses, solid walls and trees that keep away. In the
end the models take the place of these blocks. Try them without the whole map: python tools/landmarks.py file.json
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car_park, landmarks_baixa, landmarks_centre, landmarks_east, landmarks_further, landmarks_gaia, landmarks_matosinhos
import landmarks_north, landmarks_palaces, landmarks_ribeira, landmarks_slope, landmarks_town, landmarks_west
from model_kit import cut_up, grown


LANDMARKS = (landmarks_centre.LANDMARKS + landmarks_baixa.LANDMARKS + landmarks_ribeira.LANDMARKS + landmarks_west.LANDMARKS +
             landmarks_east.LANDMARKS + landmarks_north.LANDMARKS + landmarks_gaia.LANDMARKS + landmarks_matosinhos.LANDMARKS + car_park.LANDMARKS +
             landmarks_town.LANDMARKS + landmarks_slope.LANDMARKS + landmarks_further.LANDMARKS + landmarks_palaces.LANDMARKS)


# The old ones: what touches them looks old as well. New stations, stadiums, museums and markets may have new neighbours
OLD = {'carmo', 'carmelitas', 'congregados', 'trindade', 'lapa', 'capela das almas', 'coliseu', 'clerigos', 'city hall', 'sao bento', 'cathedral', 'bolhao',
       'santo ildefonso', 'teatro', 'bonfim', 'campanha station', 'freixo palace', 'serra do pilar', 'serra do pilar long wing', 'santa marinha',
       'corpus christi', 'bom jesus church', 'palacio da bolsa', 'sao francisco', 'ferreira borges', 'alfandega', 'santo antonio', 'castelo do queijo',
       'fort of foz', 'foz church'} | landmarks_north.OLD | landmarks_town.OLD | landmarks_slope.OLD | landmarks_further.OLD | landmarks_palaces.OLD


# A narrow gap between one of them and the houses beside it, in metres. These houses count as touching too
GAPS = {'soares dos reis': 3}


def old_outlines(models):
    """The outlines of the old landmarks on the map."""
    assert OLD <= {m.name for m in models}
    return [[m.world(*p) for p in grown(outline, GAPS.get(m.name, 0))] for m in models if m.name in OLD for outline, _ in m.solids]


def yards(models):
    """Triangles (x, z) of the paved ground around the landmarks."""
    return [t for m in models for outline in m.yards for t in cut_up([m.world(*p) for p in outline])]


def models():
    return [make() for make in LANDMARKS]


def replaced(models, pos, tri, label):
    """Numbers of the shapes in the map that stand where a landmark goes: those with a good part of their area there, and
    very small ones right beside it, such as buttresses and flag poles."""
    f = pos[tri].astype(np.float64)
    size = np.abs((f[:, 1, 0] - f[:, 0, 0]) * (f[:, 2, 2] - f[:, 0, 2]) - (f[:, 2, 0] - f[:, 0, 0]) * (f[:, 1, 2] - f[:, 0, 2])) / 2
    own, n, mid = label[tri[:, 0]], label.max() + 1, f.mean(1)[:, [0, 2]]
    total, there = np.bincount(own, size, n), np.zeros(n)
    k = 6   # each triangle in k x k small ones
    spots = np.array([(i + d, j + d) for i in range(k) for j in range(k - i) for d in (1 / 3, 2 / 3) if i + j + 2 * d < k]) / k
    def within(x, z, outline, m):
        loop, inside = [m.world(*p) for p in outline], np.zeros(x.shape, bool)
        for (ax, az), (bx, bz) in zip(loop, loop[1:] + loop[:1]):
            if az != bz:
                inside ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
        return inside
    beside = np.zeros(n, bool)
    for m in models:
        near = np.flatnonzero((np.hypot(*(mid - (m.x, m.z)).T) < 300) & (size > .001))
        a, b, c = (f[near][:, v][:, [0, 2]] for v in range(3))
        x, z = np.moveaxis(a[:, None] + (b - a)[:, None] * spots[:, :1] + (c - a)[:, None] * spots[:, 1:], 2, 0)
        hit = np.zeros(x.shape, bool)
        corners = np.flatnonzero(np.hypot(pos[:, 0] - m.x, pos[:, 2] - m.z) < 300)
        touches = np.zeros(len(corners), bool)
        for outline in [o for o, _ in m.solids] + m.over:
            hit |= within(x, z, grown(outline, 1.5), m)
            touches |= within(*pos[corners][:, [0, 2]].T.astype(np.float64), grown(outline, 4), m)
        beside |= (np.bincount(label[corners], touches, n) > 0) & (np.bincount(label[corners], ~touches, n) == 0)
        there += np.bincount(own[near], size[near] * hit.mean(1), n)
    share = there / np.maximum(total, 1e-9)
    away = (share > .35) | beside & (total < 24)   # both the roof and the floor count
    print('shapes that landmarks replace', int(away.sum()), 'that touch one', [(int(b), round(float(share[b]), 2)) for b in np.flatnonzero((share > .1) & ~away)])
    return np.flatnonzero(away)


def standing_in(feet, pos, label):
    """Numbers of the small shapes that lie entirely in one of the triangles or pairs of triangles where a bridge stands."""
    away = []
    for (a, b, c), (_, _, d) in zip(feet[::2], feet[1::2]):
        u, v = np.subtract(b, a), np.subtract(d, a)
        m = np.linalg.inv(np.stack([u, v]))
        near = np.flatnonzero(np.hypot(pos[:, 0] - a[0], pos[:, 2] - a[1]) < np.hypot(*np.subtract(c, a)) + 12)
        s = (pos[near][:, [0, 2]] - a) @ m
        room = np.array([1 / np.hypot(*u), 1 / np.hypot(*v)])   # a metre
        inside = ((s > -room) & (s < 1 + room)).all(1)
        own, there = np.unique(label[near], return_inverse=True)
        hit = np.bincount(there, inside) == np.bincount(there)
        whole = [int(k) for k in own[hit] if (label[near] == k).sum() == (label == k).sum()]
        away += [k for k in whole if np.ptp(pos[label == k][:, [0, 2]], axis=0).max() < 12]
    return sorted(set(away))


def blocks(models):
    """Plain shapes with the outlines of the landmarks, standing at height 0: for each one its corners, triangles, and the number of its landmark."""
    for i, m in enumerate(models):
        for outline, high in m.solids:
            loop, n = [m.world(*p) for p in outline], len(outline)
            corners = [(x, y, z) for y in (0, high) for x, z in loop]
            walls = [t for k in range(n) for j in [(k + 1) % n] for t in ((k, j, n + j), (k, n + j, n + k))]
            name = {p: n + k for k, p in enumerate(loop)}
            yield corners, walls + [tuple(name[p] for p in t) for t in cut_up(loop)], i


if __name__ == '__main__':
    with open(sys.argv[1], 'w', encoding='utf8') as f:
        json.dump([{'name': m.name, 'gates': [m.world(*g) for g in m.gates], 'solids': [[m.world(*q) for q in l] for l, _ in m.solids],
                    'shapes': [[[round(v, 2) for q in t for v in q], c if isinstance(c, str) else list(c), k] for t, c, k in m.shapes(0)], 'clear': [[m.world(*q) for q in grown(l, 3)] for l in [o for o, _ in m.solids] + m.over]} for m in models()], f)

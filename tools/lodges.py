"""Old Gaia, along the river and below the monastery: the lodges where wine ages in barrels, and the houses between them.

OpenStreetMap has no height for most of them, so the Blender map gives them one by chance, as high as blocks of flats. Real
lodges are long and low, with white walls, few windows, wide gates and rows of tiled roofs side by side. This gives the
large buildings that shape, and the others two to four floors. All of it follows from the size of a building: which
one belongs to whom is not known here, and no house has its name on it.
"""
import math
import numpy as np
from old_town import GAIA, inside, outlines

LARGE = 480            # square metres: from this size on it is a lodge
HIGHEST = 13.2         # metres: what is lower in the map stays as it is
ACROSS = 12.5          # about how wide each of the roofs is
PITCH, RISE = .42, 3.2
WHITES = ['#f6f1e4', '#f3ecdb', '#f8f5ec', '#f6f1e4', '#efe3c8', '#f3ecdb', '#e9c987', '#e8c3a6']
TILES = ['#b8583a', '#a94f35', '#c0653f', '#b3603f', '#9f5138']
GATES = ['#2f5a44', '#7c2f35', '#6b4a33', '#3a5570', '#5a3a2c']
STONE, DARK = '#bdb3a1', '#39424d'
BAY = 4.4, 5.6         # from window to window
# These have three or four floors in OpenStreetMap, or are something else (a car park, a manor, a hotel): metres east and south
KEEP = [(1458, 2827), (2081, 2749), (1758, 2860), (1855, 2822), (2085, 2747), (2033, 2761), (2025, 2763), (2051, 2756), (1747, 2853), (1900, 2806),
        (1738, 2856), (1729, 2858), (1861, 2846), (1991, 2907), (1985, 2900), (1989, 2886), (1983, 2877), (1171, 2748), (2107, 2867), (2101, 2878),
        (2096, 2890), (2113, 2923), (2163, 2945), (2064, 2905), (2156, 2933), (2176, 2989), (1974, 2806), (1979, 2803),
        (2347, 2652), (2307, 2663), (2318, 2672), (2314, 2684), (2307, 2640)]

FRONTS = [(2250, 2675)]   # as large as a lodge, but the slope is so steep that it stands five floors high by the river: it gets the front of a house


def find(pos, tri, label, skip):
    """The new height of buildings in the quarter, and which of them are lodges. skip: numbers of shapes to leave as they are."""
    n = label.max() + 1
    f = pos[tri].astype(np.float64)
    size = ((f[:, 1, 2] - f[:, 0, 2]) * (f[:, 2, 0] - f[:, 0, 0]) - (f[:, 1, 0] - f[:, 0, 0]) * (f[:, 2, 2] - f[:, 0, 2])).clip(0) / 2   # seen from above
    area, high = np.bincount(label[tri[:, 0]], size, n), np.zeros(n)
    np.maximum.at(high, label, pos[:, 1])
    x0, z0, x1, z1 = (np.full(n, 1e9) for _ in range(4))
    for v, a, s in ((x0, 0, 1), (z0, 2, 1), (x1, 0, -1), (z1, 2, -1)):
        np.minimum.at(v, label, pos[:, a] * s)
    x, z = (x0 - x1) / 2, (z0 - z1) / 2
    here = inside(x, z, GAIA)[0] & (area > 5)
    here[list(skip)] = False
    heights, large = {}, []
    for i in np.flatnonzero(here).tolist():
        if any(math.hypot(x[i] - a, z[i] - b) < 2.5 for a, b in KEEP):
            if area[i] > 2 * LARGE and high[i] < HIGHEST:
                large.append(i)   # with its own height
            continue
        chance = ((i * 2654435761) % 4294967296) / 4294967296
        if area[i] > LARGE:
            if not any(math.hypot(x[i] - a, z[i] - b) < 2.5 for a, b in FRONTS):
                large.append(i)
            heights[i] = min(float(high[i]), 6.4 + 1.6 * chance + min(1.0, area[i] / 5000))
        elif high[i] > HIGHEST:
            heights[i] = 7.3 if chance < .3 else 10.3 if chance < .78 else HIGHEST
    return heights, large


def look(f):
    """White walls, a tiled roof, and no balconies. f: the Facades, see facades.py."""
    own = np.flatnonzero((f.kind == 'lodge')[f.owner])
    for hit, paint in ((own[f.is_wall[own]], WHITES), (own[~f.is_wall[own]], TILES)):
        f.colours[hit, :3] = np.array([f.linear(h) for h in paint], np.uint8)[(f.luck[f.owner[hit], 6] * len(paint)).astype(int)]
    f.colours[own, 3] = 61 + f.colours[own, 3] % 29   # the game draws balconies on this kind of wall from 90 on


def cut(shape, value, low, high):
    """The part of a flat shape where a value that changes evenly is between two limits."""
    for limit, sign in ((low, 1), (high, -1)):
        out = []
        for p, q in zip(shape, shape[1:] + shape[:1]):
            a, b = (value(p) - limit) * sign, (value(q) - limit) * sign
            if a >= 0:
                out.append(p)
            if (a > 0 > b) or (a < 0 < b):
                t = a / (a - b)
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        shape = out
        if len(shape) < 3:
            return []
    return shape


def roof(f, o, tris, y):
    """Tiled roofs side by side along a lodge, with gables at their ends."""
    flat = [[(x, z) for x, _, z in f.faces[i].tolist()] for i in tris]
    key = lambda p: (round(p[0], 2), round(p[1], 2))
    edges = {(key(t[k]), key(t[(k + 1) % 3])) for t in flat for k in range(3)}
    corners = np.array([p for t in flat for p in t])
    # the smallest rectangle around it: the roofs run along its longer side
    best = None
    for a, b in edges:
        d = math.dist(a, b)
        if (b, a) in edges or d < 4:
            continue
        way = np.array([(b[0] - a[0]) / d, (b[1] - a[1]) / d]); side = np.array([-way[1], way[0]])
        long, wide = np.ptp(corners @ way), np.ptp(corners @ side)
        if best is None or long * wide < best[0]:
            best = (long * wide, side if long > wide else way)
    if best is None:
        return
    side = best[1]
    low, wide = float((corners @ side).min()), float(np.ptp(corners @ side))
    count = max(1, round(wide / ACROSS))
    half = wide / count / 2
    rise = min(half * PITCH, RISE)
    at = lambda p: (p[0] * side[0] + p[1] * side[1] - low) / half
    up = lambda p: y + rise * max(0, 1 - abs(at(p) % 2 - 1)) if .001 < at(p) < 2 * count - .001 else y
    tiles, wall = f.colours[tris[0]], f.colours[f.wall_colour(o)]
    dark, stone = f.tint(DARK, o), f.tint(STONE, o)
    for i, t in zip(tris, flat):
        for k in range(max(0, int(min(map(at, t)) - .01)), min(2 * count, math.ceil(max(map(at, t)) + .01))):
            piece = cut(t, at, k, k + 1)
            if piece:
                f.add([(x, up((x, z)), z) for x, z in piece], tiles, i)
        for k in range(3):
            a, b = t[k], t[(k + 1) % 3]
            if (key(b), key(a)) in edges or math.dist(a, b) < .05:
                continue
            s, e = at(a), at(b)
            stops = [m for m in range(math.ceil(min(s, e) + .001), math.ceil(max(s, e) - .001))]
            stops = [a] + [(a[0] + (b[0] - a[0]) * (m - s) / (e - s), a[1] + (b[1] - a[1]) * (m - s) / (e - s)) for m in (stops if s < e else stops[::-1])] + [b]
            for p, q in zip(stops, stops[1:]):
                hp, hq = up(p), up(q)
                shape = [(p[0], y, p[1]), (q[0], y, q[1])] + ([(q[0], hq, q[1])] if hq > y + .01 else []) + ([(p[0], hp, p[1])] if hp > y + .01 else [])
                if len(shape) > 2:
                    f.add(shape, wall, i)
            d = math.dist(a, b)
            if abs(e - s) * half > .9 * d:   # a round window below each ridge
                f.detail = True
                out = np.array([-(b[1] - a[1]) / d, (b[0] - a[0]) / d]) * .06; along = np.array([(b[0] - a[0]) / d, (b[1] - a[1]) / d])
                for m in stops[1:-1]:
                    if up(m) > y + rise - .05 and min(math.dist(m, a), math.dist(m, b)) > 2:
                        for r, off, colour in ((.62, 1, stone), (.45, 1.7, dark)):
                            ring = [np.array(m) + out * off + along * r * math.cos(v) for v in np.arange(8) * math.pi / 4]
                            f.add([(p[0], y + rise * .3 + r * math.sin(v), p[1]) for p, v in zip(ring, np.arange(8) * math.pi / 4)], colour, i)
                f.detail = False
    f.kept[tris] = False
    f.counts['lodges'] += 1
    loops = outlines([[key(p) for p in t] for t in flat])
    if loops:
        f.ledge(loops[0], [.22] * len(loops[0]), y - .3, y, stone, tris[0])


def gates(f, w, source):
    """Wide gates between the windows of a wall. source: the triangle that they belong to."""
    o, bay, n = f.wall_owner[w], f.grid[w, 0] * .05, int(f.grid[w, 1])
    if bay < 4.2 or n < 2 or w in f.hole:
        return
    out, along = f.out[w], f.right[w]
    zero = f.middle[o] + out * f.depth[w] + along * f.origin[w]
    span = slice(f.first[w], f.first[w + 1])
    us, ground = f.column_u[span] - f.origin[w], f.ground[span]
    stone, paint = f.tint(STONE, o), f.tint(GATES[int(f.luck[o, 7] * len(GATES))], o)
    for k in range(1 + (int(f.luck[o, 2] * 2) if n > 3 else 0), n, 3):
        near = ground[np.abs(us - k * bay) < 1.9]
        if not len(near) or np.ptp(near) > .8:
            continue
        low, high = float(near.min()) - .2, float(near.max()) + 3.1
        if high > f.top[w] - .8:
            continue
        at = lambda u: tuple((zero + along * (k * bay + u)).tolist())
        deep = tuple((out * .16).tolist())
        for a, b, y0, y1 in ((-1.55, -1.25, low, high), (1.25, 1.55, low, high), (-1.55, 1.55, high, high + .35)):
            f.box(at(a), at(b), deep, y0, y1, stone, source, 'flrt')
        (ax, az), (bx, bz), (ox, oz) = at(-1.25), at(1.25), (out * .07).tolist()
        f.add([(ax + ox, low, az + oz), (bx + ox, low, bz + oz), (bx + ox, high, bz + oz), (ax + ox, high, az + oz)], paint, source)
        f.counts['gates of lodges'] += 1

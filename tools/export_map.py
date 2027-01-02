"""Exports the Porto map to compact game tiles. Run with `npm run map`.

The .blend file is only read, never saved. Game axes: x = east, y = up, z = south.

Tile file (little endian): 28 x uint32/float32 header, then the arrays listed in
write_tile(). Positions are int16 in 2 cm steps relative to the tile centre.
All heights are above the quays, which are 2 m above the river: the ground comes from terrain.py.
The reader is src/city/tileFormat.ts: change both together. How buildings are painted comes from facades.py.
"""
import bpy, filecmp, json, math, os, shutil, struct, sys, time
from collections import defaultdict
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car_park, landmarks_slope
import landmarks
import lodges
import mended_buildings
import small_buildings
import more_buildings
import bus_stops
import pavements
import street_marks
import streets
import walks
from facades import Facades
from greenery import Fronts, Greenery, Mask
from lane_lines import BANK, VERGE, Motorways
from lane_lines import GRASS as VERGE_GREEN
from limits import Limit
from model_kit import FINE, FLOODLIT, GILDED, UNLIT
from passages import Passages
from road_network import CLASSES, Network, projector
from road_sheets import RoadSheets
from shore import Shore
from street_room import turned_over
from terrain import DISTANT, FAR, GRID, RAW, WATER, Terrain, sea
from tram_tracks import Tracks

FINAL = sys.argv[-1]
OUT = FINAL + '.new'   # takes the place of the old map once it is complete
START = time.perf_counter()
TILE = 500.0
UNIT = 0.02
CELL = 10.0
CELLS = int(TILE / CELL)
MAGIC = 0x36585050  # "PPX6"
BOUNDS = (-6500.0, -4000.0, 6500.0, 4000.0)  # min x, min z, max x, max z
WATER_CELL = 2.0
SET_BACK = .08        # distance between walls that would otherwise be in the same plane
LEVEL = .35           # surfaces that lean less than this can be driven on, others are walls. Also in src/city/ground.ts
PREFIX = 'portugal.osm.pbf_'

ROAD_AREA = (-6300.0, -3700.0, 6450.0, 3700.0)  # part of the map that has buildings
ROADS = {'service': '#5d5c60', 'residential': '#55555b', 'unclassified': '#55555b', 'tertiary': '#505057',
         'secondary': '#4c4c54', 'primary': '#484851', 'trunk': '#44444d', 'motorway': '#41414a'}
AREAS = [('vegetation', '#7f9a4f'), ('forest', '#5f7f45'), ('water', '#3f7f96'),
         ('areas_residential', '#b9ad9a'), ('areas_pedestrian', '#c9b9a0'), ('areas_footway', '#c4b59d'),
         ('areas_steps', '#b8aa96'), ('areas_service', '#5d5c60')]
PATHS = [('paths_footway', 1.0, '#bfae94'), ('paths_steps', 0.9, '#a99b88'), ('paths_cycleway', 1.1, '#b5735c'),
         ('roads_track', 1.5, '#a08f70'), ('roads_pedestrian', 3.5, '#c9b9a0'),
         ('roads_other', 3.5, '#5d5c60')]
ROOM = .5             # buildings stand at least this far off the asphalt of narrow roads
KERB = '#b3a897'
DASH = '#d9d4c8'
WALLS = ['#f0e6d2', '#e9d8b4', '#f4efe6', '#e3b98f', '#d99a7c', '#e8c86f', '#a9c3cc', '#c7d3bf', '#d8cfc4', '#c96f55', '#8fb0c0', '#efd9cf']
ROOFS = ['#b8583a', '#a94f35', '#c0653f', '#9c4a34', '#b3603f', '#8d5a4a']


def linear(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(round(255 * (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)) for v in c)


def log(*a):
    print(f'[map {time.perf_counter() - START:.0f} s]', *a, flush=True)


def obj(name):
    return bpy.data.objects.get(PREFIX + name)


# ---------------------------------------------------------------- buildings
def load_buildings(monuments, feet):
    """monuments: the detailed landmarks (see landmarks.py). What the map has in their place goes away, and each gets a
    few plain shapes that are not drawn, for everything that has to know where walls are. feet: where the bridges stand
    on the ground. Small shapes there are parts of a bridge in the map, and go away too."""
    me = obj('buildings').data
    me.calc_loop_triangles()
    nv, nt = len(me.vertices), len(me.loop_triangles)
    co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mw = np.array(obj('buildings').matrix_world, np.float32)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    pos = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    tri = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri); tri = tri.reshape(-1, 3)
    mat = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mat)
    edges = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', edges); edges = edges.reshape(-1, 2)

    # connected pieces: spread the lowest vertex number along edges until nothing changes
    label = np.arange(nv)
    while True:
        low = np.minimum(label[edges[:, 0]], label[edges[:, 1]])
        new = label.copy()
        np.minimum.at(new, edges[:, 0], low); np.minimum.at(new, edges[:, 1], low)
        new = new[new]
        if np.array_equal(new, label):
            break
        label = new
    _, label = np.unique(label, return_inverse=True)
    pos, label, tri, mat = mend_roofs(pos, tri, mat, label)
    names = [m.name if m else 'wall' for m in me.materials]
    # buildings of which the map only has some parts
    corners, faces, sizes = more_buildings.shapes(projector(float(bpy.context.scene['lat']), float(bpy.context.scene['lon'])))
    plain = {}   # number of the shape: number of its landmark
    for points, tris, i in landmarks.blocks(monuments):
        plain[len(sizes)] = i
        faces += [[len(corners) + v for v in t] for t in tris]
        corners += points
        sizes.append((len(points), 'plain'))
    faces = [[len(pos) + v for v in t] for t in faces]
    added = label.max() + 1
    plain = {int(added + k): i for k, i in plain.items()}
    label = np.concatenate([label, np.repeat(np.arange(added, added + len(sizes)), [n for n, _ in sizes])])
    pos = np.concatenate([pos, np.array(corners, pos.dtype)])
    tri = np.concatenate([tri, np.array(faces, tri.dtype)])
    forts = [added + i for i, (_, kind) in enumerate(sizes) if kind in ('fort', 'plain')]
    mat = np.concatenate([mat, np.array([names.index('wall' if len({pos[v, 1] for v in f}) > 1 else 'roof') for f in faces], mat.dtype)])
    replaced = [b for b in landmarks.replaced(monuments, pos, tri, label).tolist() if b not in plain]
    parts = landmarks.standing_in(feet, pos, label)
    log('shapes that are part of a bridge', parts)
    replaced += [b for b in parts if b not in plain]
    replaced += mended_buildings.mend(pos, tri, label)
    there = ~np.isin(label[tri[:, 0]], replaced)
    tri, mat = tri[there], mat[there]
    pos[np.isin(label, replaced), 1] = 0   # nothing uses these corners any more
    nt = len(tri)
    n = label.max() + 1
    count = np.bincount(label, minlength=n)
    cx = np.bincount(label, pos[:, 0], n) / count
    cz = np.bincount(label, pos[:, 2], n) / count
    seed = ((np.arange(n) * 2654435761) % 4294967296) / 4294967296

    base = np.array([[min(255, max(0, round(c * 255))) for c in (m.diffuse_color[:3] if m else (1, 1, 1))] for m in me.materials], np.uint8)
    loud = (base.max(1) > 70) & (base.min(1) < base.max(1) * .1)   # some buildings in the map are pure red, green or blue
    base[loud] = (base[loud] * .5 + np.array(linear('#e8dcc4')) * .3).astype(np.uint8)
    col = base[mat]
    s = seed[label[tri[:, 0]]]
    for name, palette in (('wall', WALLS), ('roof', ROOFS)):
        if name in names:
            pal = np.array([linear(h) for h in palette], np.uint8)
            hit = mat == names.index(name)
            col[hit] = pal[(s[hit] * len(pal)).astype(int)]
    rgba = np.concatenate([col, (s * 255).astype(np.uint8)[:, None]], 1)
    log('buildings', n, 'of which added', len(sizes), 'triangles', nt)
    top = np.zeros(n); np.maximum.at(top, label, pos[:, 1])
    return pos, tri, rgba, cx[label[tri[:, 0]]], cz[label[tri[:, 0]]], top[label], label, forts, plain


def all_apart(pos, tri, label):
    """Stepping back can bring a wall in line with another one, and a few buildings cannot step back, because of
    walls inside them. So this repeats a few times, with the other one of the two moving every second time."""
    for n in range(7):
        pos, found = apart(pos, tri, label, -1 if n % 2 else 1)
        if not found:
            break
    return pos


def apart(pos, tri, label, order=1):
    """Buildings that overlap often have walls in the same plane, which would flicker. The smaller one steps back,
    or with order -1 the larger one. Returns the new positions and how many buildings had such walls."""
    f, own, count = pos[tri].astype(np.float64), label[tri[:, 0]], label.max() + 1
    normal = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
    size = np.linalg.norm(normal, axis=1)
    wall = (size > 1e-3) & (np.abs(normal[:, 1]) < .05 * size)
    f, own, normal, size = f[wall], own[wall], normal[wall] / size[wall][:, None], size[wall]
    angle = np.arctan2(normal[:, 2], normal[:, 0])
    nx, nz, mid = np.cos(angle), np.sin(angle), f.mean(1)
    along = (f[:, :, 2] - mid[:, 2:]) * nx[:, None] - (f[:, :, 0] - mid[:, :1]) * nz[:, None]
    low, high = along.min(1), along.max(1)
    ends = np.stack([mid[:, 0] - nz * low, mid[:, 2] + nx * low, mid[:, 0] - nz * high, mid[:, 2] + nx * high], 1).tolist()
    cells = defaultdict(list)
    keys = (np.round(np.degrees(angle) / 2).astype(int) % 180, *((mid[:, k] // 12).astype(int) for k in (0, 2)))
    for i, k in enumerate(zip(*(v.tolist() for v in keys))):
        cells[k].append(i)
    who, nx_, nz_, beside = own.tolist(), nx.tolist(), nz.tolist(), defaultdict(set)
    def together(i, j):
        """True if two walls face the same way in the same plane and cover each other."""
        c, d, (ax, az, bx, bz), (px, pz, qx, qz) = nx_[i], nz_[i], ends[i], ends[j]
        if c * nx_[j] + d * nz_[j] < .999:
            return False
        s, t = (pz - az) * c - (px - ax) * d, (qz - az) * c - (qx - ax) * d
        low, high = max(0, min(s, t)), min((bz - az) * c - (bx - ax) * d, max(s, t))
        if high - low < .2:
            return False
        p, q = (px - ax) * c + (pz - az) * d, (qx - ax) * c + (qz - az) * d
        return min(abs(p + (q - p) * (m - s) / (t - s)) for m in (low, high)) < SET_BACK * .8
    steps = [(a, x, z) for a in (0, 1) for x in (-1, 0, 1) for z in (-1, 0, 1) if (a, x, z) >= (0, 0, 0)]
    for (a, x, z), mine in cells.items():
        for da, dx, dz in steps:
            for i in mine:
                for j in cells.get(((a + da) % 180, x + dx, z + dz), ()):
                    if who[i] != who[j] and together(i, j):
                        beside[who[i]].add(who[j]); beside[who[j]].add(who[i])
    area, back = np.bincount(own, size, count), {}
    for n in sorted(beside, key=lambda n: -area[n] * order):   # the largest stays, its neighbours get other distances
        taken = {back[m] for m in beside[n] if m in back}
        back[n] = next(k for k in range(len(taken) + 1) if k not in taken)
    step = np.zeros(count)
    for n, k in back.items():
        step[n] = min(k, 5) * SET_BACK
    # corners move along the walls that meet there
    _, spot = np.unique(np.c_[pos[:, [0, 2]].round(2), label], axis=0, return_inverse=True)
    spot = spot.ravel()
    corner, facing = spot[tri[wall]].ravel(), np.repeat(np.c_[nx, nz].round(2), 3, 0)
    corner, facing = (lambda u: (u[:, 0].astype(int), u[:, 1:]))(np.unique(np.c_[corner, facing], axis=0))
    total = np.stack([np.bincount(corner, facing[:, k], spot.max() + 1) for k in (0, 1)], 1)
    reach = np.bincount(corner, (facing * total[corner]).sum(1), spot.max() + 1) / np.maximum(1, np.bincount(corner, minlength=spot.max() + 1))
    move = total * np.minimum(1 / np.maximum(reach, 1e-6), 3 / np.maximum(np.hypot(*total.T), 1e-6))[:, None]
    out = pos.copy()
    out[:, [0, 2]] -= (move[spot] * step[label][:, None]).astype(pos.dtype)
    log('buildings with walls in the same plane', len(beside), 'set back', int((step > 0).sum()))
    return out, len(beside)


def mend_roofs(pos, tri, mat, label):
    """A few buildings with courtyards have holes in their roofs. They get a new, flat one."""
    _, spot = np.unique(np.c_[pos.round(2), label], axis=0, return_inverse=True)
    spot = spot.ravel()
    sides = np.sort(np.concatenate([spot[tri[:, k]] for k in ([0, 1], [1, 2], [2, 0])]), 1)
    sides = sides[sides[:, 0] != sides[:, 1]]
    lines, count = np.unique(sides, axis=0, return_counts=True)
    some = np.zeros(spot.max() + 1, int); some[spot] = np.arange(len(spot))
    a, b = some[lines[count == 1]].T
    floor = np.full(label.max() + 1, 1e9); np.minimum.at(floor, label, pos[:, 1])
    up = np.maximum(pos[a, 1], pos[b, 1]) > floor[label[a]] + .3
    broken = np.flatnonzero(np.bincount(label[a], up * np.linalg.norm(pos[a] - pos[b], axis=1), len(floor)) > 1)
    own, keep, new, colours, mended = label[tri[:, 0]], np.ones(len(tri), bool), [], [], 0
    extra, extra_label = [], []
    for n in broken.tolist():
        rows = np.flatnonzero(own == n)
        f = pos[tri[rows]].astype(np.float64)
        normal = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
        wall = np.abs(normal[:, 1]) < .3 * np.linalg.norm(normal, axis=1)
        high, nxt = {}, defaultdict(set)
        for v in tri[rows].ravel().tolist():
            k = tuple(pos[v, [0, 2]].round(2).tolist())
            if k not in high or pos[v, 1] > pos[high[k], 1]:
                high[k] = v
        for t in tri[rows[wall]].tolist():
            for v, w in zip(t, t[1:] + t[:1]):
                p, q = (tuple(pos[u, [0, 2]].round(2).tolist()) for u in (v, w))
                if p != q and max(pos[v, 1], pos[w, 1]) < floor[n] + .1:
                    nxt[p].add(q); nxt[q].add(p)
        points = list(nxt)
        index = {p: i for i, p in enumerate(points)}
        outline = [(index[p], index[q]) for p in points for q in nxt[p] if index[p] < index[q]]
        made, _, faces, _, _, _ = delaunay_2d_cdt([Vector(p) for p in points], outline, [], 0, 1e-4)
        if len(points) < 3:
            log('cannot mend the roof at', f.mean((0, 1)).round().tolist())
            continue
        for p in made[len(points):]:   # where the outline crosses itself
            points.append((p[0], p[1]))
            high[points[-1]] = len(pos) + len(extra)
            extra.append((p[0], max(pos[v, 1] for v in high.values() if v < len(pos)), p[1])); extra_label.append(n)
        for t in faces:
            (ax, az), (bx, bz), (cx, cz) = q = [points[i] for i in t]
            mx, mz = (sum(p[k] for p in q) / 3 for k in (0, 1))
            if sum((points[i][1] > mz) != (points[j][1] > mz) and mx < points[i][0] + (mz - points[i][1]) / (points[j][1] - points[i][1]) * (points[j][0] - points[i][0]) for i, j in outline) % 2 == 0:
                continue   # a courtyard, or outside
            t = [high[p] for p in q]
            new.append(t if (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0 else t[::-1])
            colours.append(mat[rows[~wall][0]] if (~wall).any() else mat[rows[0]])
        keep[rows[~wall]] = False
        mended += 1
    log('roofs mended', mended, 'of', len(broken))
    pos = np.concatenate([pos, np.array(extra, pos.dtype).reshape(-1, 3)])
    label = np.concatenate([label, np.array(extra_label, label.dtype)])
    return pos, label, np.concatenate([tri[keep], np.array(new, tri.dtype).reshape(-1, 3)]), np.concatenate([mat[keep], np.array(colours, mat.dtype)])


def stand_on(terrain, pos, label, tunnels, known):
    """Puts every building on the ground: level floors, with walls reaching down to the lowest corner.
    Above tunnels (points x, z, reach) they reach no further than the ground at each corner.
    known: shapes of which the height of the floor is already known."""
    n = label.max() + 1
    g = terrain.many(pos[:, 0], pos[:, 2])
    base = np.bincount(label, g, n) / np.bincount(label, minlength=n)
    high, tall = np.full(n, -1e9), np.zeros(n)   # on a steep hill at least part of the upper side stays above the ground
    np.maximum.at(high, label, g); np.maximum.at(tall, label, pos[:, 1])
    base = np.maximum(base, high - np.maximum(tall - 3, tall * .3)).round(1)
    base[list(known)] = list(known.values())
    base = base[label]
    low = np.full(n, 1e9); np.minimum.at(low, label, g)
    low = np.where(low[label] < base - .05, low[label] - .5, base)
    x0, z0, x1, z1 = np.full(n, 1e9), np.full(n, 1e9), np.full(n, -1e9), np.full(n, -1e9)
    np.minimum.at(x0, label, pos[:, 0]); np.minimum.at(z0, label, pos[:, 2]); np.maximum.at(x1, label, pos[:, 0]); np.maximum.at(z1, label, pos[:, 2])
    above = np.zeros(n, bool)
    for x, z, r in tunnels:
        above |= (x0 < x + r) & (x1 > x - r) & (z0 < z + r) & (z1 > z - r)
    above = above[label]
    low = np.where(above, np.minimum(g - .5, base + tall[label] - .3), low)
    shore = np.zeros(n, bool)
    for i in np.flatnonzero(g < 1).tolist():   # buildings on the edge of a quay go down into the water
        shore[label[i]] = shore[label[i]] or terrain.wet(float(pos[i, 0]), float(pos[i, 2]))
    low = np.where(shore[label], np.minimum(low, WATER - .5), low)
    out = pos.astype(np.float64)
    out[:, 1] += base
    foot = pos[:, 1] < 1.0
    out[foot, 1] = np.where(above[foot], low[foot], np.minimum(out[foot, 1], low[foot]))
    return out, base, low


def room_for_streets(net, pos, tri, rgba, tcx, tcz, label):
    """Moves the buildings back that stood in a street, and takes away the small shapes in the middle of one: street_room.py."""
    there = ~np.isin(label[tri[:, 0]], net.no_houses)
    pos = pos.copy()
    pos[np.isin(label, net.no_houses), 1] = 0
    keys = np.round(pos[:, [0, 2]].astype(np.float64), 2)
    for i in np.flatnonzero(np.isin(label, list({b for _, _, b in net.moved_houses}))).tolist():
        to = net.moved_houses.get((keys[i, 0], keys[i, 1], int(label[i])))
        if to:
            pos[i, 0], pos[i, 2] = to
    return pos, tri[there], rgba[there], tcx[there], tcz[there]


def make_way(net, pos, label, base):
    """Moves the corners of buildings that stand in the way of cars to the side of the road.
    Returns the new positions and how many corners moved."""
    top = np.zeros(label.max() + 1); np.maximum.at(top, label, pos[:, 1])
    spots, back = np.unique(np.stack([pos[:, 0], pos[:, 2], base, base + top[label]], 1).round(2), axis=0, return_inverse=True)
    moved, count = spots[:, :2].tolist(), 0
    for n, (x, z, low, high) in enumerate(spots.tolist()):
        x0, z0 = x, z
        for _ in range(3):
            most, to = .01, None
            for i in net.near(x, z):
                e = net.edges[i]
                if e.covered:
                    continue
                (ax, az), (bx, bz) = net.pos[e.a], net.pos[e.b]
                dx, dz = bx - ax, bz - az
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
                px, pz = x - ax - dx * t, z - az - dz * t
                d, room = math.hypot(px, pz), min(e.half, 2.0) + ROOM
                y = net.y[e.a] + (net.y[e.b] - net.y[e.a]) * t
                if room - d > most and d > .05 and low < y + 1.5 and high > y + .2:
                    most, to = room - d, (x + px * (room / d - 1), z + pz * (room / d - 1))
            rails = net.trams.away(x, z, low, high)
            if rails and rails[0] > most:
                to = rails[1]
            if not to or math.dist(to, (x0, z0)) > 3:
                break
            x, z = to
        if (x, z) != (x0, z0):
            moved[n] = [x, z]; count += 1
    out = pos.copy()
    out[:, [0, 2]] = np.array(moved, pos.dtype)[back.ravel()]
    return out, count


def crossed(net, nodes, edges, segs, buckets):
    """Walls that a road passes through."""
    side = lambda ax, az, bx, bz, px, pz: (bx - ax) * (pz - az) - (bz - az) * (px - ax)
    through = set()
    lines = [(*nodes[a][:2], *nodes[b][:2]) for a, b, _ in edges]
    for c, k in cells_touched(lines, 20.0):
        if c in buckets:
            e, r = edges[k][2], lines[k]
            deep = max(net.y[e.a], net.y[e.b]) + 1.5 if e.covered else math.inf   # buildings stand undisturbed above tunnels
            for i in buckets[c]:
                s = segs[i]
                if i not in through and s[4] < deep and side(*r, s[0], s[1]) * side(*r, s[2], s[3]) < 0 and side(*s[:4], r[0], r[1]) * side(*s[:4], r[2], r[3]) < 0:
                    through.add(i)
    return through


def settle_parts(pos, tri, label, base, terrain, net):
    """Parts of buildings that hang in the air. Above another part they reach down to its roof.
    Others, such as the roofs of petrol stations, get posts: (x, z, foot, top)."""
    n = label.max() + 1
    lift = np.zeros(n); lift[label] = base
    floor = np.full(n, 1e9); np.minimum.at(floor, label, pos[:, 1])
    y = pos[:, 1] + base
    own = label[tri[:, 0]]
    x0, x1, z0, z1 = (f(pos[tri][:, :, k], 1) for k in (0, 2) for f in (np.min, np.max))
    roof = np.flatnonzero(np.ptp(y[tri], axis=1) < 6)
    out, lowered = [], 0
    stands = floor < 1
    for b in np.flatnonzero((floor > 2) & (floor < 1e8)).tolist():
        mine = np.flatnonzero(label == b)
        low = mine[pos[mine, 1] < floor[b] + .3]
        p, under = pos[low][:, [0, 2]].astype(np.float64), floor[b] + lift[b]
        mid = p.mean(0)
        spots = [mid] + [q + (mid - q) * min(.25, 1 / max(1, np.linalg.norm(mid - q))) for q in (p[np.argmax((p - mid) @ (sx, sz))] for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)))]
        tops, inside = [], 0
        for x, z in spots:
            best = None
            for t in roof[(x0[roof] <= x) & (x1[roof] >= x) & (z0[roof] <= z) & (z1[roof] >= z) & (own[roof] != b)].tolist():
                (ax, az), (bx, bz), (cx, cz) = pos[tri[t]][:, [0, 2]].astype(np.float64).tolist()
                total = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
                if abs(total) < 1e-6:
                    continue
                u, v = ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) / total, ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) / total
                if min(u, v, 1 - u - v) >= 0:
                    h = float(y[tri[t]] @ (u, v, 1 - u - v))
                    if terrain.at(x, z) + 1.5 < h < under + .3 and (best is None or h > best):
                        best = h
                    inside += h >= under + .3 and stands[own[t]]
            tops.append(best)
        some = [h for h in tops if h is not None]
        if len(some) > 2:
            some = sorted(some)[-2]   # the highest roof below, but not one that only a corner touches
            if some < under - .05:
                pos[low, 1] = some - lift[b]
                lowered += 1
            continue
        if some or inside:
            continue   # it leans on a building, or starts inside one
        for x, z in spots[1:]:
            if not any(net.distance(net.edges[i], x, z)[0] < net.edges[i].full + .3 for i in net.near(x, z)):   # not in a street
                out.append((float(x), float(z), terrain.at(x, z) - .5, float(under)))
    return out, lowered


def undersides(faces, own, use, terrain):
    """Closes parts of buildings that hang over a street or against another building from below. Returns the
    triangles, and for each of them a wall of the same part, whose colour it gets."""
    n = own.max() + 1
    floor = np.full(n, 1e9); np.minimum.at(floor, own, faces[:, :, 1].min(1))
    normal = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    size = np.linalg.norm(normal, axis=1)
    wall = np.abs(normal[:, 1]) < .3 * size
    at_wall = np.full(n, -1); at_wall[own[wall & use]] = np.flatnonzero(wall & use)
    mid = faces.mean(1)
    lowest = np.full(n, 1e9); np.minimum.at(lowest, own, terrain.many(mid[:, 0], mid[:, 2]))
    hangs = (floor > lowest + 1.5) & (floor < 1e8) & (at_wall >= 0)
    rows = np.flatnonzero(use & hangs[own] & (normal[:, 1] > .3 * size) & (size > 1e-3))
    below = faces[rows][:, [0, 2, 1]].copy()
    below[:, :, 1] = floor[own[rows]][:, None]
    return [tuple(map(tuple, t)) for t in below.tolist()], at_wall[own[rows]].tolist()


def point_to_line(x, z, x0, z0, x1, z1):
    dx, dz = x1 - x0, z1 - z0
    t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
    return math.hypot(x - x0 - dx * t, z - z0 - dz * t)


def cells_below(tri):
    """The cells that a triangle, seen from above, may touch."""
    (x0, x1), (z0, z1) = ((int(min(p[k] for p in tri) // CELL), int(max(p[k] for p in tri) // CELL)) for k in (0, 1))
    return [(i, j) for i in range(x0, x1 + 1) for j in range(z0, z1 + 1)]


def within(x, z, tri):
    s = [(b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) for a, b in zip(tri, tri[1:] + tri[:1])]
    return min(s) >= 0 or max(s) <= 0


def under_decks(net, pos, label, base, segs, owner, hanging):
    """Buildings below a high road that would stick through it are made lower, and those below the deep parts of a bridge
    (see Bridge.hangs in bridge_kit.py). Returns new positions and how many."""
    n = label.max() + 1
    cells = defaultdict(list)
    for tri, y in hanging:
        for k in cells_below(tri):
            cells[k].append((tri, y))
    top, ground, limit = np.zeros(n), np.zeros(n), np.full(n, np.inf)
    np.maximum.at(top, label, pos[:, 1]); ground[label] = base
    for (x0, z0, x1, z1, _, high), b in zip(segs, owner):
        k = max(1, int(math.hypot(x1 - x0, z1 - z0) / 2))
        for j in range(k + 1):
            x, z = x0 + (x1 - x0) * j / k, z0 + (z1 - z0) * j / k
            for tri, y in cells.get((x // CELL, z // CELL), ()):
                if ground[b] + 2.5 < y - .4 < high < y + 12 and within(x, z, tri):
                    limit[b] = min(limit[b], y - .4 - ground[b])
            for i in net.near(x, z):
                e = net.edges[i]
                if min(net.h[e.a], net.h[e.b]) < 4:
                    continue
                d, y = net.distance(e, x, z)
                if d < e.half and ground[b] + 2.5 < y - 1.4 < high < y + 12:
                    limit[b] = min(limit[b], y - 1.4 - ground[b])
    lower = limit < top
    out = pos.copy()
    out[:, 1] *= np.where(lower, limit / np.maximum(top, .1), 1)[label]
    return out, int(lower.sum())


def wall_segments(pos, tri, low, top):
    """Ground-level edges of near-vertical faces: unique x0, z0, x1, z1, bottom, top."""
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    n = np.cross(b - a, c - a)
    ln = np.linalg.norm(n, axis=1) + 1e-9
    t = tri[(np.abs(n[:, 1]) / ln < 0.3) & (ln > 1e-4)]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = e[(pos[e[:, 0], 1] < 1.0) & (pos[e[:, 1], 1] < 1.0)]
    s = np.concatenate([pos[e[:, 0]][:, [0, 2]], pos[e[:, 1]][:, [0, 2]], low[e[:, 0]][:, None], top[e[:, 0]][:, None]], 1).round(2)
    s = s[np.hypot(s[:, 0] - s[:, 2], s[:, 1] - s[:, 3]) > 0.05]
    swap = (s[:, 0] > s[:, 2]) | ((s[:, 0] == s[:, 2]) & (s[:, 1] > s[:, 3]))
    s[swap] = s[swap][:, [2, 3, 0, 1, 4, 5]]
    return np.unique(s, axis=0)


def upright(tris, piece=3.0):
    """The walls that cars can hit, taken from the drawn triangles (n,3,3), so that everything that looks solid is
    solid: x0, z0, x1, z1, bottom, top. Faces that touch become one wall, in pieces that follow its slope."""
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    size = np.linalg.norm(n, axis=1)
    steep = (size > 1e-3) & (np.abs(n[:, 1]) < LEVEL * size)
    t, n = tris[steep], n[steep]
    d = np.stack([-n[:, 2], n[:, 0]], 1) / np.hypot(n[:, 0], n[:, 2])[:, None]
    d[(d[:, 0] < -1e-6) | ((np.abs(d[:, 0]) <= 1e-6) & (d[:, 1] < 0))] *= -1
    flat = t[:, :, [0, 2]]
    mid = flat.mean(1)
    s = ((flat - mid[:, None]) * d[:, None]).sum(2)
    order = np.argsort(s, 1)
    s, y = np.take_along_axis(s, order, 1), np.take_along_axis(t[:, :, 1], order, 1)
    ok = s[:, 2] - s[:, 0] > .04
    s, y, mid, d = s[ok], y[ok], mid[ok], d[ok]
    a, b = mid + d * s[:, :1], mid + d * s[:, 2:]
    key = np.round(np.c_[a, b] * 20).astype(np.int64)   # the two halves of a rectangle have the same ends
    _, group = np.unique(key, axis=0, return_inverse=True)
    group = group.ravel()
    parts = np.maximum(1, np.ceil(np.round(np.hypot(*(key[:, 2:] - key[:, :2]).T) / 20, 2) / piece)).astype(int)
    who = np.repeat(np.arange(len(s)), parts)
    k = np.arange(len(who)) - np.repeat(np.cumsum(parts) - parts, parts)
    m = parts[who]
    at = s[who, 0] + (s[who, 2] - s[who, 0]) * (k + .5) / m   # heights of the triangle in the middle of each piece
    s, y = s[who], y[who]
    long = y[:, 0] + (y[:, 2] - y[:, 0]) * (at - s[:, 0]) / (s[:, 2] - s[:, 0])
    first = at < s[:, 1]
    u = np.where(first, (at - s[:, 0]) / np.maximum(s[:, 1] - s[:, 0], 1e-9), (at - s[:, 1]) / np.maximum(s[:, 2] - s[:, 1], 1e-9))
    short = np.where(first, y[:, 0] + (y[:, 1] - y[:, 0]) * u, y[:, 1] + (y[:, 2] - y[:, 1]) * u)
    low, high = np.minimum(long, short), np.maximum(long, short)
    order = np.lexsort((low, k, group[who]))
    who, k, m, low, high = who[order], k[order], m[order], low[order], high[order]
    g = group[who]
    # one interval per run of faces that touch above each other
    code = np.cumsum(np.r_[0, (g[1:] != g[:-1]) | (k[1:] != k[:-1])]) * 1000.0
    reach = np.maximum.accumulate(high + code)
    new = np.r_[True, low[1:] + code[1:] > reach[:-1] + .25]
    start = np.flatnonzero(new)
    who, k, m, g, low, high = who[start], k[start], m[start], g[start], np.minimum.reduceat(low, start), np.maximum.reduceat(high, start)
    keep = high - low > .3
    who, k, m, g, low, high = (v[keep] for v in (who, k, m, g, low, high))
    # neighbouring pieces of about the same height become one again
    alone = np.r_[True, (g[1:] != g[:-1]) | (k[1:] != k[:-1] + 1) | (np.round(low[1:] * 4) != np.round(low[:-1] * 4)) | (np.round(high[1:] * 4) != np.round(high[:-1] * 4))]
    start = np.flatnonzero(alone)
    last = np.r_[start[1:], len(who)] - 1
    p, q = a[who[start]], b[who[start]]
    return np.c_[p + (q - p) * (k[start] / m[start])[:, None], p + (q - p) * ((k[last] + 1) / m[last])[:, None],
                 np.minimum.reduceat(low, start), np.maximum.reduceat(high, start)]


# -------------------------------------------------------------------- roads
def lines(name):
    o = obj(name)
    out = []
    if not o:
        return out
    for sp in o.data.splines:
        pts = sp.points if len(sp.points) else sp.bezier_points
        line = []
        for p in pts:
            w = o.matrix_world @ p.co.to_3d()
            q = (round(w.x, 1), round(-w.y, 1))
            if not line or line[-1] != q:
                line.append(q)
        if len(line) > 1:
            out.append(line)
    return out


def on_land(line, water):
    """The parts of a path that are not over water, where it would look painted on the river."""
    def wet(x, z):
        i, j = int((z - BOUNDS[1]) / WATER_CELL), int((x - BOUNDS[0]) / WATER_CELL)
        return 0 <= i < water.shape[0] and 0 <= j < water.shape[1] and water[i, j]
    parts, part, drowned = [], [line[0]], False
    for a, b in zip(line, line[1:]):
        n = max(1, math.ceil(math.dist(a, b) / WATER_CELL))
        spots = [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
        if not any(wet(*p) for p in spots):
            part.append(b)
            continue
        drowned = True
        for p, q in zip(spots, spots[1:]):
            if wet(*p) or wet(*q):
                if len(part) > 1:
                    parts.append(part)
                part = [q]
            else:
                part.append(q)
    if len(part) > 1:
        parts.append(part)
    return parts if drowned else [line]


def wider(w, more):
    return [v + more for v in w] if isinstance(w, list) else w + more


def ribbon(line, w):
    """Flat strip along a line with mitred bends and rounded ends. w: half its width, or a list with that at every point."""
    n = len(line)
    wide = w if isinstance(w, list) else [w] * n
    dirs = []
    for (x0, z0), (x1, z1) in zip(line, line[1:]):
        d = math.hypot(x1 - x0, z1 - z0)
        dirs.append(((x1 - x0) / d, (z1 - z0) / d))
    tris, left, right = [], [], []
    for i, (x, z) in enumerate(line):
        a, b = dirs[max(i - 1, 0)], dirs[min(i, n - 2)]
        mx, mz = -(a[1] + b[1]), a[0] + b[0]
        m = math.hypot(mx, mz)
        if m < 0.2:
            mx, mz, k = -a[1], a[0], 1.0
        else:
            mx, mz = mx / m, mz / m
            k = min(2.0, 1 / max(0.3, mx * -a[1] + mz * a[0]))
        w = wide[i] * k
        left.append((x + mx * w, z + mz * w)); right.append((x - mx * w, z - mz * w))
    for i in range(n - 1):
        tris += [(left[i], right[i], right[i + 1]), (left[i], right[i + 1], left[i + 1])]
    for (x, z), (dx, dz), w in ((line[0], (-dirs[0][0], -dirs[0][1]), wide[0]), (line[-1], dirs[-1], wide[-1])):
        t0 = math.atan2(dz, dx)
        arc = [(x + w * math.cos(t0 + a), z + w * math.sin(t0 + a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 6)]
        tris += [((x, z), arc[i], arc[i + 1]) for i in range(5)]
    return tris


def fewer(line, w, off):
    """The same line and widths with only the points it needs to stay within off metres."""
    v = np.column_stack([np.array(line, np.float64), w if isinstance(w, list) else [w] * len(line)])
    keep, todo = {0, len(v) - 1}, [(0, len(v) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = v[b] - v[a]
        t = ((v[a + 1:b, :2] - v[a, :2]) @ d[:2] / max(1e-9, d[:2] @ d[:2])).clip(0, 1)
        far = np.linalg.norm(v[a + 1:b] - v[a] - t[:, None] * d, axis=1)
        k = int(far.argmax())
        if far[k] > off:
            keep.add(a + 1 + k)
            todo += [(a, a + 1 + k), (a + 1 + k, b)]
    v = v[sorted(keep)]
    return [tuple(p) for p in v[:, :2].tolist()], v[:, 2].tolist() if isinstance(w, list) else w


def in_one_layer(ribbons, spacing):
    """Strips of the same colour that lie over each other, cut along the ground's own triangles (spacing apart)
    and without the pieces that are hidden under a later strip."""
    tris, whose = np.array([t for r in ribbons for t in r], np.float64), np.repeat(np.arange(len(ribbons)), [len(r) for r in ribbons])
    shapes = defaultdict(list)   # what can hide something: the strips' four-sided pieces, by square
    size = 25.0
    for i, r in enumerate(ribbons):
        for (a, b, c), (_, _, d) in zip(r[0:-10:2], r[1:-10:2]):   # the last ten triangles are its round ends
            q = np.array([a, b, c, d])
            e = np.roll(q, -1, 0) - q
            turn = e[:, 0] * np.roll(e, -1, 0)[:, 1] - e[:, 1] * np.roll(e, -1, 0)[:, 0]
            if not ((turn > 0).all() or (turn < 0).all()):
                continue
            q = q if turn[0] > 0 else q[::-1]
            lo, hi = np.floor(q.min(0) / size).astype(int), np.floor(q.max(0) / size).astype(int)
            for cx in range(lo[0], hi[0] + 1):
                for cz in range(lo[1], hi[1] + 1):
                    shapes[cx, cz].append((i, q))
    for along, gap in (((1, 0), TILE), ((0, 1), TILE), ((1, 0), spacing), ((0, 1), spacing), ((1, -1), spacing)):
        tris, whose = split(tris, whose, along, gap)
    square = np.floor(tris.mean(1) / size).astype(int)
    order = np.lexsort(square.T)
    tris, whose, square = tris[order], whose[order], square[order]
    starts = np.flatnonzero(np.r_[True, (square[1:] != square[:-1]).any(1)])
    hidden = np.zeros(len(tris), bool)
    for a, b in zip(starts.tolist(), np.r_[starts[1:], len(tris)].tolist()):
        for i, q in shapes.get(tuple(square[a].tolist()), ()):
            e, rest = np.roll(q, -1, 0) - q, tris[a:b, :, None] - q
            within = (e[:, 0] * rest[..., 1] - e[:, 1] * rest[..., 0] > -1e-6 * np.linalg.norm(e, axis=1)).all((1, 2))
            hidden[a:b] |= within & (whose[a:b] < i)
    return tris[~hidden]


def area_triangles(name):
    o = obj(name)
    if not o:
        return []
    me = o.data
    me.calc_loop_triangles()
    p = [o.matrix_world @ v.co for v in me.vertices]
    p = [(v.x, -v.y) for v in p]
    return [tuple(p[i] for i in t.vertices) for t in me.loop_triangles]


# ---------------------------------------------------------------- splitting
def tile_of(v):
    return math.floor(v / TILE)


def split(tris, owner, along, spacing):
    """Cuts triangles (n,3,2) along evenly spaced parallel lines, so that none crosses a line."""
    done = []
    while len(tris):
        f = tris @ np.array(along, np.float64) / spacing
        lo, hi = np.floor(f.min(1) + 1e-6), np.ceil(f.max(1) - 1e-6)
        whole = hi - lo <= 1
        done.append((tris[whole], owner[whole]))
        t, o, f, c = tris[~whole], owner[~whole], f[~whole], ((lo + hi) // 2)[~whole]
        if not len(t):
            break
        s = np.where(np.abs(f - c[:, None]) < 1e-7, 0, np.sign(f - c[:, None]))
        total = s.sum(1)
        alone = np.where(total == 0, s.argmax(1), (s * total[:, None]).argmin(1))   # the corner by itself on one side
        rows = np.arange(len(t))
        a, b, d = (t[rows, (alone + k) % 3] for k in range(3))
        fa, fb, fd = (f[rows, (alone + k) % 3] for k in range(3))
        p = a + (b - a) * ((c - fa) / (fb - fa))[:, None]
        q = a + (d - a) * ((c - fa) / (fd - fa))[:, None]
        tris = np.concatenate([np.stack(v, 1) for v in ((a, p, q), (p, b, d), (p, d, q))])
        owner = np.tile(o, 3)
        e, g = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
        keep = np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]) > 1e-3
        tris, owner = tris[keep], owner[keep]
    return np.concatenate([t for t, _ in done]), np.concatenate([o for _, o in done])


def cut(tris, owner, holes):
    """Removes holes (n,3,2) from triangles (n,3,2), and with them the hairlines of ground between two holes."""
    if not len(holes):
        return tris, owner
    size = 5.0
    lo, hi = holes.min(1), holes.max(1)
    cells = defaultdict(list)
    for i, (a, b) in enumerate(zip(np.floor(lo / size).astype(int).tolist(), np.floor(hi / size).astype(int).tolist())):
        for cx in range(a[0], b[0] + 1):
            for cz in range(a[1], b[1] + 1):
                cells[cx, cz].append(i)
    x, z = (np.array(v) - int(b / size) + 1 for v, b in zip(zip(*cells), BOUNDS))
    seen = np.zeros([int((BOUNDS[k + 2] - BOUNDS[k]) / size) + 4 for k in (0, 1)], int)
    seen[x, z] = 1
    seen = seen.cumsum(0).cumsum(1)   # how many cells with holes there are up to each one
    (ax, az), (bx, bz) = ((np.floor(f / size) - np.array(BOUNDS[:2]) / size + 1).astype(int).clip(1, np.array(seen.shape) - 1).T for f in (tris.min(1), tris.max(1)))
    near = seen[bx, bz] - seen[ax - 1, bz] - seen[bx, az - 1] + seen[ax - 1, az - 1] > 0
    whole, new, whose = ~near, [], []
    turn = lambda a, b, p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    facing = [t if turn(*t) > 0 else t[::-1] for t in holes.tolist()]
    def halves(poly, a, b):   # the parts of a polygon on the two sides of a line
        ax, az = a
        dx, dz = b[0] - ax, b[1] - az
        side = [dx * (p[1] - az) - dz * (p[0] - ax) for p in poly]
        if min(side) > 0:
            return poly, []
        if max(side) < 0:
            return [], poly
        inner, outer = [], []
        for i, p in enumerate(poly):
            s, t = side[i], side[i + 1 - len(poly)]
            if s >= 0:
                inner.append(p)
            if s <= 0:
                outer.append(p)
            if (s > 0 > t) or (s < 0 < t):
                q = poly[i + 1 - len(poly)]
                m = [p[k] + (q[k] - p[k]) * s / (s - t) for k in (0, 1)]
                inner.append(m); outer.append(m)
        return inner, outer
    area = lambda p: abs(sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:] + p[:1]))) / 2
    inside = lambda q: any(all(turn(a, b, q) >= 0 for a, b in zip(facing[h], facing[h][1:] + facing[h][:1])) for h in cells.get((math.floor(q[0] / size), math.floor(q[1] / size)), ()))
    def hairline(p):   # a car on the road below would hop over it
        a, b = max(zip(p, p[1:] + p[:1]), key=lambda e: math.dist(*e))
        long = math.dist(a, b)
        wide = max(abs(turn(a, b, q)) for q in p) / long
        if wide > .07:
            return False
        x, z, off = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p), (wide + .03) / long
        dx, dz = (b[1] - a[1]) * off, (a[0] - b[0]) * off
        return inside((x + dx, z + dz)) and inside((x - dx, z - dz))
    for i in np.flatnonzero(near).tolist():
        t = tris[i].tolist()
        x0, z0, x1, z1 = min(p[0] for p in t), min(p[1] for p in t), max(p[0] for p in t), max(p[1] for p in t)
        pieces, changed = [t], False
        for h in sorted({h for cx in range(math.floor(x0 / size), math.floor(x1 / size) + 1) for cz in range(math.floor(z0 / size), math.floor(z1 / size) + 1) for h in cells.get((cx, cz), ())}):
            if lo[h, 0] >= x1 or hi[h, 0] <= x0 or lo[h, 1] >= z1 or hi[h, 1] <= z0:
                continue
            f, left = facing[h], []
            for poly in pieces:
                rest, parts = poly, []
                for a, b in zip(f, f[1:] + f[:1]):
                    rest, out = halves(rest, a, b)
                    if len(out) > 2 and area(out) > 1e-3:
                        parts.append(out)
                    if len(rest) < 3 or area(rest) < 1e-3:
                        rest = []
                        break
                left += parts if rest else [poly]
                changed |= bool(rest)
            pieces = left
        if not changed:
            whole[i] = True
            continue
        for p in pieces:
            if hairline(p):
                continue
            for k in range(1, len(p) - 1):
                if area([p[0], p[k], p[k + 1]]) > 5e-4:
                    new.append((p[0], p[k], p[k + 1])); whose.append(owner[i])
    return np.concatenate([tris[whole], np.array(new, np.float64).reshape(-1, 3, 2)]), np.concatenate([owner[whole], np.array(whose, owner.dtype)])


def under_water(tris, deep):
    """Which small triangles are surely in the water. deep: the water mask without its edges."""
    mid, small = tris.mean(1), np.ptp(tris, axis=1).max(1) < GRID + .1
    i, j = (((mid[:, k] - BOUNDS[k]) / WATER_CELL).astype(int) for k in (1, 0))
    return small & deep[np.clip(i, 0, deep.shape[0] - 1), np.clip(j, 0, deep.shape[1] - 1)]


def shrink(mask, cells):
    for _ in range(cells):
        p = np.pad(mask, 1, mode='edge')
        mask = mask & p[2:, 1:-1] & p[:-2, 1:-1] & p[1:-1, 2:] & p[1:-1, :-2] & p[2:, 2:] & p[:-2, :-2] & p[2:, :-2] & p[:-2, 2:]
    return mask


def cut_ground(terrain, holes, deep):
    """The ground's own triangles that holes touch: per tile, their numbers, and what is left of them.
    Triangles are numbered row by row: twice the square, plus one for its south-western half."""
    s, rows, cols = terrain.grid, terrain.rows - 1, terrain.cols - 1
    r, c = (v.ravel() for v in np.mgrid[0:rows, 0:cols])
    x, z = BOUNDS[0] + c * s, BOUNDS[1] + r * s
    p = lambda i, j: np.stack([x + i * s, z + j * s], 1)
    a, b, d, e = p(0, 0), p(1, 0), p(1, 1), p(0, 1)
    tris = np.concatenate([np.stack([a, d, b], 1), np.stack([a, e, d], 1)])   # facing up, as in the game
    ids = np.concatenate([2 * np.arange(len(r)), 2 * np.arange(len(r)) + 1])
    dry = ~under_water(tris, deep)
    left, whose = cut(tris[dry], ids[dry], holes)
    gone = set(ids.tolist()) - set(whose.tolist())
    sizes = lambda t: np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])) / 2
    pieces = sizes(left) < s * s / 2 - 1e-6
    n = int(TILE / s)
    out = defaultdict(lambda: (set(), []))
    def note(i):
        row, col = divmod(i // 2, cols)
        tile = out[col // n + int(BOUNDS[0] // TILE), row // n + int(BOUNDS[1] // TILE)]
        tile[0].add(((row % n) * n + col % n) * 2 + i % 2)
        return tile
    for i in gone:
        note(i)
    for t, i in zip(left[pieces], whose[pieces].tolist()):
        up = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0
        note(i)[1].extend(t if up else t[::-1])
    return {k: (sorted(v[0]), np.array(v[1], np.float64).reshape(-1, 2)) for k, v in out.items()}


def lay(layers, terrain, holes=(), water=(), deep=None):
    """Drapes painted layers over the ground: per tile, triangles (n,3,3) and colours, bottom layer first.
    water: triangles of the water, which lies lower. Nothing else is painted there."""
    tris = np.concatenate([t for t, _ in layers])
    colour = np.repeat(np.array([c for _, c in layers], np.uint8), [len(t) for t, _ in layers], 0)
    owner = np.arange(len(tris))
    x0, z0, x1, z1 = BOUNDS
    for along in ((1, 0), (0, 1)):
        tris, owner = split(tris, owner, along, TILE)
    mid = tris.mean(1)
    inside = (mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 1] > z0) & (mid[:, 1] < z1)
    tris, owner, mid = tris[inside], owner[inside], mid[inside]
    # tiles with hills are also cut along the ground's own triangles. The open sea needs no cutting
    n = int(TILE / terrain.grid)
    tx, tz = ((mid - [x0, z0]) // TILE).astype(int).T
    hilly = np.array([[np.ptp(terrain.h[r * n:r * n + n + 1, c * n:c * n + n + 1]) > 0 for c in range(terrain.cols // n)] for r in range(terrain.rows // n)])[tz, tx]
    level, level_owner = tris[~hilly], owner[~hilly]
    tris, owner = tris[hilly], owner[hilly]
    parts = [(level, level_owner)]
    rough = getattr(terrain, 'rough', None)
    if rough is not None:   # small pieces only where the ground is rough
        wide = terrain.wide
        for along in ((1, 0), (0, 1), (1, -1)):
            tris, owner = split(tris, owner, along, wide)
        c, r = ((tris.mean(1) - [x0, z0]) // wide).astype(int).T
        some = rough[r.clip(0, rough.shape[0] - 1), c.clip(0, rough.shape[1] - 1)]
        parts.append((tris[~some], owner[~some]))
        tris, owner = tris[some], owner[some]
    for along in ((1, 0), (0, 1), (1, -1)):
        tris, owner = split(tris, owner, along, terrain.grid)
    tris, owner = (np.concatenate([a, *b]) for a, b in zip((tris, owner), zip(*parts)))
    if deep is not None:
        dry = ~under_water(tris, deep)
        tris, owner = tris[dry], owner[dry]
    tris, owner = cut(tris, owner, holes)
    if len(water):   # comes last: above everything else, although nothing else is there
        surface = np.asarray(water, np.float64)
        for along in ((1, 0), (0, 1)):
            surface, _ = split(surface, np.zeros(len(surface), int), along, TILE)
        mid = surface.mean(1)
        surface = surface[(mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 1] > z0) & (mid[:, 1] < z1)]
        tris, owner = np.concatenate([tris, surface]), np.concatenate([owner, np.full(len(surface), len(colour))])
        colour = np.concatenate([colour, [linear(dict(AREAS)['water']) + (255,)]]).astype(np.uint8)
    order = np.argsort(owner, kind='stable')
    tris, owner = tris[order], owner[order]
    e, g = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    down = e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0] > 0
    tris[down] = tris[down][:, ::-1]   # all facing up
    y = terrain.many(tris[:, :, 0], tris[:, :, 1])
    if len(water):
        y[owner == len(colour) - 1] = WATER
    points = np.stack([tris[:, :, 0], y, tris[:, :, 1]], 2)
    k = np.floor(tris.mean(1) / TILE).astype(int)
    order = np.lexsort((np.arange(len(k)), k[:, 1], k[:, 0]))
    k, points, colours = k[order], points[order], colour[owner[order]]
    starts = np.flatnonzero(np.r_[True, (k[1:] != k[:-1]).any(1)])
    return {tuple(k[a].tolist()): (points[a:b], colours[a:b]) for a, b in zip(starts, np.r_[starts[1:], len(k)])}


# ------------------------------------------------------------------ writing
def cells_touched(segs, grid):
    """Pairs of a grid cell and the number of a segment within reach of it (slightly generous)."""
    if not len(segs):
        return []
    s = np.array([v[:4] for v in segs], np.float64)
    steps = np.maximum(1, np.ceil(np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]) / (grid / 2))).astype(int)
    who = np.repeat(np.arange(len(s)), steps + 1)
    k = (np.arange(len(who)) - np.repeat(np.cumsum(steps + 1) - steps - 1, steps + 1)) / steps[who]
    at = s[who, :2] + (s[who, 2:] - s[who, :2]) * k[:, None]
    found = np.concatenate([np.c_[who, np.floor((at + (ox, oz)) / grid).astype(int)] for ox in (-grid / 4, grid / 4) for oz in (-grid / 4, grid / 4)])
    low, size = found.min(0), np.ptp(found, axis=0) + 1
    code = np.unique(((found[:, 0] - low[0]) * size[1] + found[:, 1] - low[1]) * size[2] + found[:, 2] - low[2])
    rest, cz = np.divmod(code, size[2])
    who, cx = np.divmod(rest, size[1])
    return zip(zip((cx + low[1]).tolist(), (cz + low[2]).tolist()), (who + low[0]).tolist())


def pack_mesh(points, colours, index, base=0, plan=None):
    """Merges identical vertices. points: int16 (n,3), colours: uint8 (n,4), base: a fourth number per point,
    plan: for walls, eight more numbers per point. Each different plan is stored once, and every point has its number."""
    if len(index) == 0:
        return b'', b'', b'', 0, 0, 0, 0
    extra = 0 if plan is None else plan.shape[1]
    raw = np.zeros((len(points), 6 + extra), np.int16)
    raw[:, :3] = points
    raw[:, 3] = base
    raw[:, 4:6] = colours.copy().view(np.int16).reshape(-1, 2)
    if extra:
        raw[:, 6:] = plan
    uniq, inv = np.unique(raw.view(np.dtype((np.void, raw.shape[1] * 2))).ravel(), return_inverse=True)
    rows = uniq.view(np.int16).reshape(-1, raw.shape[1])
    idx = inv.ravel()[index]
    wide = len(rows) > 65535
    ib = idx.astype(np.uint32 if wide else np.uint16).tobytes()
    table, more = np.zeros((0, 8), np.int16), b''
    if extra:
        table, which = np.unique(rows[:, 6:], axis=0, return_inverse=True)
        assert len(table) < 65536, 'too many different walls in a tile'
        more = which.ravel().astype(np.uint16).tobytes()
        more += b'\0' * (-len(more) % 4) + table.tobytes()
    return rows[:, :4].tobytes(), rows[:, 4:6].tobytes() + more, ib + b'\0' * (-len(ib) % 4), len(rows), len(idx), int(wide), len(table)


def solid(points, colours, ox, oz, base=0, plan=None):
    """Packed mesh with its centre, radius and height."""
    if not len(points):
        return pack_mesh([], [], []), (0.0, 0.0, 0.0), 0.0
    rel = (points - np.array([ox, 0, oz])) / UNIT
    assert np.abs(rel).max() < 32767, 'object too large for its tile'
    lo, hi = points.min(0), points.max(0)
    return pack_mesh(rel.round().astype(np.int16), colours, np.arange(len(points)), base, plan), (hi + lo) / 2 - np.array([ox, 0, oz]), float(np.linalg.norm(hi - lo) / 2)


def write_tile(key, bpts, bcol, along, plan, plain, spts, scol, ground, far, segs, terrain, opened, trees):
    """bpts, bcol, along, plan: corners of buildings, their colours, how far they are along their wall, and how it is
    painted (see facades.py). plain: how many of them come before the small details."""
    ox, oz = (key[0] + .5) * TILE, (key[1] + .5) * TILE
    b, bctr, brad = solid(bpts, bcol, ox, oz, (along / UNIT).round().clip(-32767, 32767).astype(np.int16), plan)
    s, sctr, srad = solid(spts, scol, ox, oz)
    def painted(layers):
        if not layers:
            return pack_mesh([], [], [])
        p, col = layers[0][::-1].reshape(-1, 3), np.repeat(layers[1][::-1], 3, 0)
        lean = np.where(p[:, 1] <= WATER, 0, terrain.leaning(p[:, 0], p[:, 2]))
        return pack_mesh(((p - [ox, 0, oz]) / UNIT).round().astype(np.int16), col, np.arange(len(p)), lean)
    g, f = painted(ground), painted(far)
    gone, left = opened
    rim = np.zeros((len(left), 4), np.int16)   # ground around the holes: x, y, z and slope
    if len(left):
        rim[:, :3] = ((np.stack([left[:, 0], terrain.many(left[:, 0], left[:, 1]), left[:, 1]], 1) - [ox, 0, oz]) / UNIT).round()
        rim[:, 3] = terrain.leaning(left[:, 0], left[:, 1])
    plants = np.zeros((len(trees), 4), np.int16)   # x, y, z and a code for kind, size and colour: see src/city/treeForms.ts
    if trees:
        t = np.array(trees)
        plants[:, :3], plants[:, 3] = ((t[:, :3] - [ox, 0, oz]) / UNIT).round(), t[:, 3]
    grid = [[] for _ in range(CELLS * CELLS)]
    for (cx, cz), i in cells_touched(segs, CELL):
        cx -= key[0] * CELLS; cz -= key[1] * CELLS
        if 0 <= cx < CELLS and 0 <= cz < CELLS:
            grid[cz * CELLS + cx].append(i)
    assert len(segs) < 65536
    start = np.cumsum([0] + [len(c) for c in grid]).astype(np.uint32)
    items = np.array([i for c in grid for i in c], np.uint16).tobytes()
    sg = ((np.array(segs, np.float64).reshape(-1, 6) - [ox, oz, ox, oz, 0, 0]) / UNIT).round().clip(-32767, 32767).astype(np.int16)
    head = struct.pack('<12I8f8I', MAGIC, *b[3:6], *g[3:6], *s[3:6], len(segs), int(start[-1]), *map(float, bctr), brad, *map(float, sctr), srad, *f[3:6], len(rim), len(gone), len(plants), plain, b[6])
    data = head + b[0] + b[1] + g[0] + g[1] + s[0] + s[1] + f[0] + f[1] + rim.tobytes() + plants.tobytes() + sg.tobytes() + start.tobytes() + b[2] + g[2] + s[2] + f[2] + items + np.array(gone, np.uint16).tobytes()
    with open(os.path.join(OUT, f'{key[0]}_{key[1]}.bin'), 'wb') as out:
        out.write(data)
    return len(data)


def water_mask(water):
    """One value per 4 m cell, so the game knows when the car is in the river."""
    x0, z0, x1, z1 = BOUNDS
    cols, rows = int((x1 - x0) / WATER_CELL), int((z1 - z0) / WATER_CELL)
    mask = np.zeros((rows, cols), bool)
    for t in water:
        p = [((x - x0) / WATER_CELL - .5, (z - z0) / WATER_CELL - .5) for x, z in t]
        cx0, cx1 = max(0, math.ceil(min(v[0] for v in p))), min(cols - 1, math.floor(max(v[0] for v in p)))
        cz0, cz1 = max(0, math.ceil(min(v[1] for v in p))), min(rows - 1, math.floor(max(v[1] for v in p)))
        if cx0 > cx1 or cz0 > cz1:
            continue
        gx, gz = np.meshgrid(np.arange(cx0, cx1 + 1), np.arange(cz0, cz1 + 1))
        s = [(b[0] - a[0]) * (gz - a[1]) - (b[1] - a[1]) * (gx - a[0]) for a, b in zip(p, p[1:] + p[:1])]
        mask[cz0:cz1 + 1, cx0:cx1 + 1] |= ((s[0] >= 0) & (s[1] >= 0) & (s[2] >= 0)) | ((s[0] <= 0) & (s[1] <= 0) & (s[2] <= 0))
    return mask


def replace(new, old):
    """Moves a new map over the old one, file by file. The folder itself stays, because a game server that is running
    watches it, and keeps the processor busy for good when it disappears."""
    os.makedirs(old, exist_ok=True)
    names = sorted(os.listdir(new), key=lambda n: n == 'manifest.json')   # the list of the tiles comes last
    for name in names:
        if os.path.exists(os.path.join(old, name)) and filecmp.cmp(os.path.join(new, name), os.path.join(old, name), False):
            os.remove(os.path.join(new, name))   # a tile that did not change stays, even while a game server is sending it
            continue
        for _ in range(20):   # Windows can take a moment to let go of a file
            try:
                os.replace(os.path.join(new, name), os.path.join(old, name))
                break
            except PermissionError:   # a game server is sending the old one: that can go on, but out of the way
                try:
                    os.rename(os.path.join(old, name), os.path.join(new, name + '.old'))
                    os.remove(os.path.join(new, name + '.old'))
                except OSError:
                    time.sleep(.5)
        else:
            sys.exit(f'The new map is not complete: move the files that are left in {new} to {old}')
    for name in set(os.listdir(old)) - set(names):
        os.remove(os.path.join(old, name))
    shutil.rmtree(new, ignore_errors=True)


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    # road network
    scene = bpy.context.scene
    x0, z0, x1, z1 = BOUNDS
    water = area_triangles('water')
    mask = water_mask(water)
    rows, cols = int((z1 - z0) / RAW) + 1, int((x1 - x0) / RAW) + 1
    rz, rx = (np.minimum((np.arange(n) * RAW / WATER_CELL).astype(int), size - 1) for n, size in zip((rows, cols), mask.shape))
    ocean = sea(mask[np.ix_(rz, rx)])
    log('sea triangles', len(ocean))
    mask |= water_mask(ocean)
    terrain = Terrain(mask[np.ix_(rz, rx)])
    cx, cz = (BOUNDS[k] + (np.arange(mask.shape[1 - k]) + .5) * WATER_CELL for k in (0, 1))
    terrain.water, terrain.water_cell = mask & np.repeat([terrain.tidal(cx, cz[k:k + 1]) for k in range(0, len(cz), 5)], 5, 0), WATER_CELL
    monuments = landmarks.models()
    early = load_buildings(monuments, [])
    project = projector(float(scene['lat']), float(scene['lon']))
    buses = bus_stops.BusStops(project)
    net = Network((float(scene['lat']), float(scene['lon'])), ROAD_AREA, terrain, (early[0], early[1], early[6], {*early[7], *early[8]}), buses.ways)
    (terrain.h / UNIT).round().astype(np.int16).tofile(os.path.join(OUT, 'terrain.bin'))
    log('ground up to', terrain.h.max().round(1), 'm')
    net.report()
    log('straightened streets', net.straightened)
    tracks = net.trams = Tracks(project, net, terrain)
    motorways = Motorways(net)
    sheets = RoadSheets(net, ROADS, motorways.between())
    flat_lines, raised_lines = motorways.paint(sheets.special)
    flat_marks, raised_marks = street_marks.paint(net, sheets.special)
    sheets.lines += raised_lines + raised_marks
    sheets.furnish()
    rails, rail_walls, rail_length = motorways.build(terrain, sheets.guards)
    log('motorways', {k: v for k, v in net.tidied.items() if k != 'as they were'}, 'between the directions, in metres', rail_length, 'triangles', len(rails), 'lines', len(flat_lines) // 2 + len(raised_lines))
    beds, tram_rails = tracks.beds(), tracks.rails()
    sheets.triangles += tracks.triangles; tracks.triangles = []   # bridges, cuttings and the rails on them
    sheets.holes += tracks.holes; sheets.feet += tracks.feet; sheets.shade += tracks.shade
    sheets.triangles += [(t, colour, 255) for t, colour in terrain.terrace.triangles]
    park = car_park.CarPark(terrain.at)
    sheets.triangles += park.shapes; sheets.holes += park.holes; sheets.feet += park.feet; sheets.shade += park.shade
    holes = np.array(sheets.holes, np.float64)
    log('raised and sunken road triangles', len(sheets.triangles), 'pillars', sheets.pillars, 'openings', len(holes))
    limit = Limit()
    nodes, edges = limit.cut(*net.simplified())
    log('roads cut at the limit of the map', len(limit.nodes) // 2)
    # stretches of road that stay on the ground: (points, half width, full width)
    # They carry on under the foot of a ramp, where the ground may show through, and to the start of
    # a cutting, for its pavements. From far away cuttings are not visible, so there they are painted.
    flat, flat_far = {c: [] for c in CLASSES}, {c: [] for c in CLASSES}
    for flat_, deep, w, (line, info, first) in ((f, d, *w) for f, d in ((flat, -1), (flat_far, -99)) for w in enumerate(net.ways)):
        run, halves = [0], net.halves[w] or net.wide[w]
        def add():
            if len(run) > 1:
                half = [halves[k] for k in run] if halves else info[2]
                flat_[info[0]].append(([net.pos[line[k]] for k in run], half, half if net.halves[w] else wider(half, info[3] - info[2])))
        for i, (a, b) in enumerate(zip(line, line[1:])):
            if deep < min(net.h[a], net.h[b]) < .5 and not net.edges[first + i].covered:
                run.append(i + 1)
            else:
                add()
                run = [i + 1]
        add()

    # ground, bottom layer first. Tiles store it top layer first: see groundMaterial in src/city/materials.ts
    def paint(tris, colour):
        if len(tris):
            layers.append((np.array(tris, np.float64), linear(colour) + (255,)))
    areas = [(area_triangles(name), colour) for name, colour in AREAS if name != 'water'] + [(landmarks.yards(monuments), dict(AREAS)['areas_pedestrian'])]
    paths = [(ribbon(l, w), colour) for name, w, colour in PATHS for line in lines(name) for l in on_land(line, mask)]
    green = Greenery((float(scene['lat']), float(scene['lon'])), BOUNDS, ROAD_AREA)
    wild = [t for tris, _ in areas[:2] for t in tris]
    parks, skipped = green.painted(wild)
    log('parks, gardens and pitches', len(parks), 'already green', skipped)
    banks = []   # bare land beside motorways is green, also under their bridges. The widest come last
    for w, (line, info, first) in enumerate(net.ways):
        if net.halves[w] and not any(net.edges[first + i].covered for i in range(len(line) - 1)):
            wide = max(net.halves[w]) + BANK[info[1]]
            banks += [(wide, ribbon(*fewer(l, wide, .4))) for l in on_land([net.pos[a] for a in line], mask)]
    banks = [tris for _, tris in sorted(banks, key=lambda b: b[0])]
    paved = []   # pedestrian streets up to the houses
    def paint_all(flat, spacing, least=0, fronts=()):
        paint(in_one_layer(banks, spacing), VERGE_GREEN)
        for tris, colour in areas[:2]:
            paint(tris, colour)
        for tris, colour in parks:
            if np.ptp(tris.reshape(-1, 2), axis=0).max() > least:
                paint(tris, colour)
        for tris, colour in areas[2:]:
            paint(tris, colour)
        for c in ('trunk', 'motorway'):   # grass beside the motorways, and between their two directions
            for l, half, full in flat[c]:
                if isinstance(half, list):
                    paint(ribbon(*fewer(l, wider(half, VERGE), .15)), VERGE_GREEN)
        for tris, colour in motorways.ground():
            paint(tris, colour)
        for c in CLASSES:
            for l, half, full in flat[c]:
                if full is not half and np.max(full) > np.max(half):
                    paint(ribbon(l, full), KERB)
        paint(fronts, KERB)
        if len(paved):
            paint(paved, dict(AREAS)['areas_pedestrian'])
        for tris, colour in paths + beds:
            paint(tris, colour)
        for c in CLASSES:
            for l, half, _ in flat[c]:
                paint(ribbon(l, half), ROADS[c])
    # the water, without the roads and squares that the map draws over it: they stand on quays and piers
    at_sea = np.r_[np.zeros(len(water), bool), np.ones(len(ocean), bool)]
    solid_ground = [ribbon(l, wider(full, .3)) for c in CLASSES for l, _, full in flat[c]] + [area_triangles(n) for n in ('areas_pedestrian', 'areas_footway', 'areas_steps', 'areas_service')]
    land = np.concatenate([np.asarray(t, np.float64).reshape(-1, 3, 2) for t in solid_ground])
    near = shrink(~mask, 8)   # far from any water
    mid = land.mean(1)
    i, j = (np.clip(((mid[:, k] - BOUNDS[k]) / WATER_CELL).astype(int), 0, mask.shape[1 - k] - 1) for k in (1, 0))
    land = land[~near[i, j] | (np.ptp(land, axis=1).max(1) > 14)]
    water = np.array(list(water) + ocean, np.float64)
    for along in ((1, 0), (0, 1)):
        water, at_sea = split(water, at_sea, along, TILE)
    mid = water.mean(1)
    inside = (mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 1] > z0) & (mid[:, 1] < z1)
    water, at_sea = cut(water[inside], at_sea[inside], land)
    tidal = terrain.tidal(*water.mean(1).T)
    ponds, water, at_sea = water[~tidal], water[tidal], at_sea[tidal]
    terrain.water = water_mask(water.tolist())
    shore = Shore(water, at_sea, BOUNDS, terrain)
    log('water triangles', len(water), 'shoreline', round(shore.length / 1000, 1), 'km')
    deep = shrink(terrain.water, 8)
    layers = []
    distant = terrain.coarse()
    paint_all(flat_far, distant.wide, 40)   # without small gardens
    paint(np.concatenate([ponds, water]), dict(AREAS)['water'])
    (distant.h / UNIT).round().astype(np.int16).tofile(os.path.join(OUT, 'distant.bin'))
    log('rough squares of the distant ground', int(distant.rough.sum()), 'of', distant.rough.size)
    far = lay(layers, distant)   # for distant tiles: larger pieces, no lane markings

    with open(os.path.join(OUT, 'water.bin'), 'wb') as f:
        for m in (terrain.water, water_mask(ponds.tolist())):   # the river and the sea, then ponds and streams
            f.write(np.packbits(m, axis=None, bitorder='little').tobytes())

    # building walls, opened where a road passes through them
    doorstep = [round(max(float(terrain.stand(*m.world(*p))) for p in m.gates), 1) if m.base is None else m.base for m in monuments]
    flat_pos, tri, rgba, tcx, tcz, top, label, forts, plain = load_buildings(monuments, sheets.feet)
    known = {b: doorstep[i] for b, i in plain.items()}
    blocks = small_buildings.find(flat_pos, tri, label, BOUNDS, projector(float(scene['lat']), float(scene['lon'])), forts)
    halls = [k for k in tracks.through(flat_pos, tri, label) if k not in plain and k not in forts]
    log('buildings on the tracks, taken away', len(halls), [flat_pos[label == k][:, [0, 2]].mean(0).round().astype(int).tolist() for k in halls])
    net.no_houses = [*net.no_houses, *halls]
    flat_pos, tri, rgba, tcx, tcz = room_for_streets(net, flat_pos, tri, rgba, tcx, tcz, label)
    height = np.full(label.max() + 1, 1e9); height[list(blocks)] = list(blocks.values())
    lower, cellars = lodges.find(flat_pos, tri, label, [*forts, *blocks])
    height[list(lower)] = list(lower.values())
    flat_pos[:, 1] = np.minimum(flat_pos[:, 1], height[label])
    log('small buildings that stand alone', len(blocks), 'lower ones in old Gaia', len(lower), 'of them lodges', len(cellars))
    fixed, true = np.isin(label, list(plain))[:, None], flat_pos.copy()   # landmarks stay exactly where they are
    flat_pos = np.where(fixed, true, all_apart(flat_pos, tri, label))
    tunnels = [(*net.pos[a], e.half) for e in net.edges if e.covered for a in (e.a, e.b)]
    pos, base, low = stand_on(terrain, flat_pos, label, tunnels, known)
    shaped, corners = make_way(net, flat_pos, label, base)
    spoiled = turned_over(tri, flat_pos, shaped, label)   # these keep their shape, and get an opening instead
    flat_pos = np.where(np.isin(label, spoiled)[:, None], flat_pos, shaped)
    flat_pos = np.where(fixed, true, all_apart(flat_pos, tri, label))   # buildings moved to the side of a road are in line with each other
    s = wall_segments(flat_pos, tri, base, label)   # building number in place of the height, to find the owner
    tall = np.zeros(label.max() + 1); np.maximum.at(tall, label, flat_pos[:, 1])
    high = np.zeros(label.max() + 1); high[label] = base
    owner = s[:, 5].astype(int)
    s[:, 5] = (high + tall)[owner]
    flat_pos, lowered = under_decks(net, flat_pos, label, base, s.tolist(), owner.tolist(), sheets.hanging)
    top *= 0
    tall[:] = 0; np.maximum.at(tall, label, flat_pos[:, 1])
    top += tall[label]
    pos, base, low = stand_on(terrain, flat_pos, label, tunnels, known)
    posts, joined = settle_parts(flat_pos, tri, label, base, terrain, net)
    log('building corners moved off roads', corners, 'buildings lowered under roads', lowered, 'hanging parts joined to a roof below', joined)
    pos, base, low = stand_on(terrain, flat_pos, label, tunnels, known)
    segs = [tuple(s) for s in wall_segments(flat_pos, tri, low, base + top).tolist()]
    buckets = defaultdict(list)
    for c, i in cells_touched(segs, 20.0):
        buckets[c].append(i)
    through = crossed(net, nodes, edges, segs, buckets)
    log('wall segments', len(segs), 'crossed by roads', len(through))
    # dead ends stop short of a building, such as a driveway at a garage door
    ends, short = defaultdict(list), 0
    for a, b, e in edges:
        ends[a].append((b, e)); ends[b].append((a, e))
    def room(x, z, y):
        near = {i for i in buckets.get((x // 20, z // 20), ()) if i not in through and segs[i][4] < y + 1.5 and segs[i][5] > y + .2}
        return min((point_to_line(x, z, *segs[i][:4]) for i in near), default=99)
    for n, (x, z, h) in enumerate(nodes):
        if len(ends[n]) != 1 or h or ends[n][0][1].covered or n in limit.nodes:
            continue
        (ox, oz, _), y = nodes[ends[n][0][0]], terrain.at(x, z)
        d = math.dist((x, z), (ox, oz))
        for back in np.arange(0, d * .7, .5):
            p = x + (ox - x) * back / d, z + (oz - z) * back / d
            if room(*p, y) > 2.2:
                if back:
                    nodes[n] = (*p, h); short += 1
                break
    log('dead ends shortened', short)
    town = nodes, edges
    nodes, edges = park.join(net, nodes, edges)
    with open(os.path.join(OUT, 'roads.bin'), 'wb') as f:
        f.write(struct.pack('<2I', len(nodes), len(edges)))
        f.write(np.array(nodes, np.float32).tobytes())
        f.write(np.array([e[:2] for e in edges], np.uint32).tobytes())
        f.write(np.array([CLASSES.index(e[2].kind) for e in edges], np.uint8).tobytes())
        f.write(np.array([round(e[2].half * 10) for e in edges], np.uint8).tobytes())
        f.write(np.array([round(e[2].full * 10) for e in edges], np.uint8).tobytes())
        f.write(np.array([e[2].covered for e in edges], np.uint8).tobytes())
        # width left and right at both ends, in 5 cm steps, where another road is right beside it. 255 elsewhere
        f.write(np.array([[round(v * 20) if v < e[2].full else 255 for p in e[2].limit for v in p] if e[2].limit else [255] * 4 for e in edges], np.uint8).tobytes())
        # one-way streets, lanes and parked cars: see Network.traffic
        f.write(np.array([getattr(e[2], 'traffic', None) or net.traffic(e[2]) for e in edges], np.uint8).T.tobytes())
    log('road nodes', len(nodes), 'edges', len(edges))
    log('street names and addresses', *streets.write(os.path.join(OUT, 'streets.json'), net, nodes, edges, segs, buckets, terrain, limit, {'silo': park.stop()}))
    nodes, edges = town   # everything else is about streets

    # openings in buildings that roads pass through
    marked = wall_segments(flat_pos, tri, low, label)   # with the building in place of the height
    lift = np.zeros(label.max() + 1); lift[label] = base + top
    own = marked[:, 5].astype(int)
    marked[:, 5] = lift[own]
    faces, floors, solid_faces = pos[tri], base[tri], np.ones(len(tri), bool)
    gone = np.zeros(label.max() + 1, bool)   # shapes without any height, and roofs that would lie under the ground
    np.logical_or.at(gone, label, base + top < terrain.many(flat_pos[:, 0], flat_pos[:, 2]) + .3)
    gone[list(plain)] = False
    solid_faces &= ~gone[label[tri[:, 0]]]
    passages = Passages(terrain, faces, label[tri[:, 0]], [tuple(w) for w in marked.tolist()], own.tolist(), nodes, edges, spoiled.tolist())
    solid_faces &= passages.kept
    below, under = undersides(faces, label[tri[:, 0]], solid_faces, terrain)
    log('parts of buildings with an underside', len(set(under)), 'triangles', len(below))
    passages.new += below
    passages.source += under
    source = np.array(passages.source, int)
    faces = np.concatenate([faces[solid_faces], np.array(passages.new, np.float64).reshape(-1, 3, 3)])
    floors = np.concatenate([floors[solid_faces], floors[source]])
    rgba, tcx, tcz = (np.concatenate([v[solid_faces], v[source]]) for v in (rgba, tcx, tcz))
    for x, z, low_, high_ in posts:
        ring = [(x - .15, z - .15), (x + .15, z - .15), (x + .15, z + .15), (x - .15, z + .15)]
        for p, q in zip(ring, ring[1:] + ring[:1]):
            passages.quad((p[0], low_, p[1]), (q[0], low_, q[1]), (q[0], high_, q[1]), (p[0], high_, p[1]), '#8f8d8a')
    log('buildings with passages', passages.count, 'of which open gaps', passages.gaps, 'kept their shape', len(spoiled), 'removed', int(gone.sum()), 'canopy posts', len(posts))

    # the ground nearby, with pavement between buildings and roads
    asphalt = Mask(BOUNDS, 1.0)
    for tris in [ribbon(l, half) for c in CLASSES for l, half, _ in flat[c]] + [t for t, colour in areas + paths if colour == ROADS['service']]:
        asphalt.fill(tris)
    beside = pavements.standing(faces, terrain)
    if passages.sides:
        beside = [np.concatenate(v) for v in zip(beside, pavements.lining(passages.sides))]
    built = Mask(BOUNDS, 1.0)
    built.fill(faces[:, :, [0, 2]])
    built.fill(np.array(sheets.feet, np.float64))   # the pillars of the bridges
    paved = walks.paving(lines('roads_pedestrian'), built.at)
    layers = []
    fronts = pavements.fronts(net, built)
    log('strips of pavement up to the houses', len(fronts) // 2)
    paint_all(flat, terrain.wide, fronts=fronts)
    paint(ponds, dict(AREAS)['water'])
    paint(pavements.strips(beside, net, asphalt), KERB)
    paint(flat_marks + flat_lines, DASH)
    for tris, colour in tram_rails:
        paint(tris, colour)
    wet = np.concatenate([holes.reshape(-1, 3, 2), water])
    ground = lay(layers, terrain, wet, water, deep)
    opened = cut_ground(terrain, wet, deep)
    log('ground triangles', *(sum(len(t) for t, _ in g.values()) for g in (ground, far)))

    # trees, fences and garden walls, where they leave room for everything else
    blocked, near_roads, wet = Mask(BOUNDS, 1.0), Mask(BOUNDS, 1.0), Mask(BOUNDS, WATER_CELL)
    log('km for people only', walks.write(os.path.join(OUT, 'walks.bin'), net, lines('roads_pedestrian'), lines('paths_footway') + lines('paths_steps'), area_triangles('areas_pedestrian'), built.at))
    def strips(room):
        p = [(net.pos[e.a], net.pos[e.b], net.direction(e), e.full + room) for e in net.edges if not e.covered]
        a, b, d, w = (np.array(v, np.float64) for v in zip(*p))
        o, s = np.stack([-d[:, 1], d[:, 0]], 1) * w[:, None], d * np.minimum(w, 2)[:, None]
        c = [a - s - o, a - s + o, b + s + o, b + s - o]
        return np.concatenate([np.stack([c[0], c[1], c[2]], 1), np.stack([c[0], c[2], c[3]], 1)])
    tracks.furnish(built)
    buses.build(net, nodes, edges, tracks, built)
    log('trams, in metres', tracks.write(os.path.join(OUT, 'tracks.json')), tracks.count, 'bus stops', buses.count)
    buses.write(os.path.join(OUT, 'buses.json'))
    for empty in 'crossings', 'signs':   # crossings.ts and signs.ts fill these, but the steps before them load the whole map
        with open(os.path.join(OUT, empty + '.json'), 'w') as f:
            json.dump({empty: []}, f)
    beside_rails = Mask(BOUNDS, .5)
    beside_rails.fill(tracks.corridor(.35))
    near_roads.fill(strips(1.2))
    green.rails = Mask(BOUNDS, .5)
    for m in (near_roads, blocked, green.rails):   # neither trees nor fences on the tracks, on platforms or in shelters
        m.fill(tracks.corridor(.3 if m is not green.rails else 0))
        m.fill(np.array([[(p[0], p[2]) for p in t] for t, *_ in tracks.solid if min(p[1] for p in t) == max(p[1] for p in t)] + buses.rooms, np.float64))
    blocked.fill(strips(.9))
    blocked.v |= built.v
    blocked.fill(np.array(sheets.shade, np.float64))
    for tris, _ in paths:
        blocked.fill(tris)
    wet.v = terrain.water | water_mask(ponds.tolist())
    trees = np.concatenate([green.trees(terrain, blocked, wet), limit.trees(terrain, blocked, wet, ROAD_AREA)])
    free = lambda x, z: all(e.covered or net.distance(e, x, z)[0] > e.full + .3 for e in (net.edges[i] for i in net.near(x, z)))
    trees = trees[[free(x, z) for x, z in trees[:, [0, 2]].tolist()]]   # the strips leave gaps on the outside of bends
    trees = np.concatenate([trees, terrain.terrace.trees()])
    house_walls = upright(faces)
    fences, fence_walls = green.fences(net, terrain, near_roads, built, Fronts(house_walls), [l for n, _, _ in PATHS for l in lines(n)], wet)
    wet.v = terrain.water   # a car can drive through a stream
    limit_shapes, limit_walls = limit.build(green, net, terrain, built, wet, beside_rails)
    log('limit of the map', limit.count, 'triangles', len(limit_shapes))
    log('trees', len(trees), 'fence triangles', len(fences), 'km', {k: round(v / 1000, 1) for k, v in green.length.items()})
    trees_in = defaultdict(list)
    for x, y, z, code in trees.tolist():
        trees_in[tile_of(x), tile_of(z)].append((x, y, z, code))

    walls = defaultdict(list)
    details = [c + FINE for c in (GILDED, UNLIT, FLOODLIT)]   # thin iron and the like
    stops_and_masts = tracks.solid + buses.solid
    built_walls = upright(np.array([t for t, _, *light in sheets.triangles + passages.triangles + stops_and_masts if not light or light[0] not in details], np.float64)).tolist()
    # walls of buildings, but not those high above everything that a car can drive on
    high_roads = Mask(BOUNDS, 8.0)
    raised = np.array([t for t, *_ in sheets.triangles], np.float64)
    ground_at = terrain.many(*raised.mean(1)[:, [0, 2]].T)
    high_roads.fill(raised[raised[:, :, 1].max(1) > ground_at + 1][:, :, [0, 2]])
    high_roads.v = ~shrink(~high_roads.v, 1)
    x, z = (house_walls[:, 0] + house_walls[:, 2]) / 2, (house_walls[:, 1] + house_walls[:, 3]) / 2
    house_walls = house_walls[(house_walls[:, 4] < terrain.many(x, z) + 3) | high_roads.at(x, z)]
    log('walls of roads and passages', len(built_walls), 'of buildings', len(house_walls), 'of fences', len(fence_walls))
    segs = [tuple(w) for w in built_walls + house_walls.tolist()] + fence_walls + limit_walls + rail_walls   # trunks are solid by their code
    for i, k in sorted({(i, (cx // CELLS, cz // CELLS)) for (cx, cz), i in cells_touched(segs, CELL)}):
        walls[k].append(segs[i])
    # doors, windows, roofs and balconies
    with open(os.path.join(OUT, 'streets.json'), encoding='utf8') as f:
        stops = np.array(json.load(f)['stops'], float).reshape(-1, 6)[:, 2:4] / 10
    own = label[tri[:, 0]]
    owners = np.concatenate([own[solid_faces], own[source]])
    facades = Facades(BOUNDS, faces, rgba, owners, floors[:, 0], int(solid_faces.sum()), terrain, net, stops, linear, forts, blocks, cellars, landmarks.old_outlines(monuments))
    painted = facades.corners()
    seen = ~np.isin(owners[painted[2]], list(plain))   # not the plain shapes inside the landmarks
    faces, rgba, source, along, grid, door, lines_, small = (v[seen] for v in painted)
    tcx, tcz = tcx[source], tcz[source]
    plans = np.concatenate([np.concatenate([grid, door], 1).copy().view(np.int16).reshape(-1, 4), (lines_ / UNIT).round().clip(-32767, 32767).astype(np.int16)], 1)
    log('walls', facades.count, dict(facades.counts), 'building triangles', len(faces))

    shown = [s for m, y in zip(monuments, doorstep) for s in m.shapes(y)]
    log('landmarks', len(monuments), 'triangles', len(shown))
    structure = defaultdict(list)
    for t, colour, *light in shown + sheets.triangles + shore.triangles + passages.triangles + fences + limit_shapes + rails + facades.rails + stops_and_masts + tracks.triangles + buses.triangles:
        corners = [linear(c) + (light[0] if light else 255,) for c in (colour if isinstance(colour, tuple) else (colour,) * 3)]
        structure[tile_of(sum(p[0] for p in t) / 3), tile_of(sum(p[2] for p in t) / 3)].append((t, corners))

    # tiles
    keys = np.stack([np.floor(tcx / TILE), np.floor(tcz / TILE)], 1).astype(int)
    by_tile = defaultdict(list)
    order = np.argsort(small, kind='stable')   # details last, so that the game can leave them out
    for i, k in zip(order.tolist(), map(tuple, keys[order].tolist())):
        by_tile[k].append(i)
    tiles, total = [], 0
    blue = linear(dict(AREAS)['water'])
    for k in sorted(set(by_tile) | set(ground) | set(structure)):
        if k not in by_tile and k not in structure and len(ground[k][0]) == 2 and (ground[k][1][:, :3] == blue).all():
            continue   # nothing but open sea: the distant ground in the game already shows that
        t = np.array(by_tile.get(k, []), int)
        size = write_tile(k, faces[t].reshape(-1, 3), np.repeat(rgba[t], 3, 0), along[t].reshape(-1), np.repeat(plans[t], 3, 0), int((~small[t]).sum()) * 3,
                          np.array([p for q, _ in structure.get(k, []) for p in q], np.float64).reshape(-1, 3),
                          np.array([c for _, corners in structure.get(k, []) for c in corners], np.uint8).reshape(-1, 4),
                          ground.get(k), far.get(k), walls.get(k, []), terrain, opened.get(k, ([], [])), trees_in.get(k, []))
        tiles.append([k[0], k[1], size]); total += size
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump({'tileSize': TILE, 'turns': [[[round(v, 2) for v in net.pos[a]] for a in t] for t in net.turns], 'bounds': BOUNDS, 'waterCell': WATER_CELL, 'origin': [float(scene['lat']), float(scene['lon'])],
                   'landmarks': [{'name': m.name, 'outline': [round(float(v), 1) for p in l for v in m.world(*p)]} for m in monuments for l, _ in m.solids],
                   'carPark': park.about(), 'funicular': landmarks_slope.track(), 'limit': limit.line.round(1).ravel().tolist(), 'classes': CLASSES, 'terrainGrid': GRID, 'distantGrid': DISTANT, 'terrainFar': FAR,
                   'rough': [[x // 5 + int(BOUNDS[0] // TILE), z // 5 + int(BOUNDS[1] // TILE)] for z, x in sorted({(int(z) // 5 * 5, int(x) // 5 * 5) for z, x in np.argwhere(distant.rough)})], 'tiles': tiles}, f, separators=(',', ':'))
    replace(OUT, FINAL)
    log('tiles', len(tiles), 'total MB', round(total / 1e6, 1), 'largest KB', round(max(t[2] for t in tiles) / 1e3))


main()

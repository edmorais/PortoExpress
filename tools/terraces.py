"""The terrace of Serra do Pilar, on its granite wall high above the avenue, and the ramp that climbs to it.

The ground of the game has one height every ten metres, and is smoothed between them. A wall as high as a house does not
fit in there: it became a slope, and the church slid down with it. So the terrace is a surface of its own on top of the
ground, with the ground hidden below it, and the ramp is a raised road that leads there. The wall itself is a landmark,
see landmarks_gaia.py. Its line comes from OpenStreetMap, the heights from the laser survey, like those of the ground.
"""
import numpy as np
from terrain import UNIT

TOP = 50.4            # of the terrace: 84 m in reality, where the avenue below is at 61.5 m
RAMP, FOOT = 98754125, (2368.5, 2924.0)   # Rampa do Infante Santo in OpenStreetMap, and where it leaves the street
LEFT_OUT = {1079535225, 1079535228}       # paths for cars on the terrace itself, which is open everywhere
CLIMB = [(2762.5, 50.4), (2802, 48.1), (2832, 46.0), (2889, 41.4), (2914, 38.9), (2924, 38.0)]   # height of the ramp at each z
# the top of the wall, from the monastery past the corner at the bridge, and down along the ramp
WALL = [(2362.7, 2683.8), (2312.4, 2703.0), (2311.2, 2704.0), (2310.7, 2705.5), (2322.9, 2755.1), (2323.9, 2756.4), (2331.2, 2755.3), (2333.3, 2763.5),
        (2342.8, 2796.7), (2348.8, 2830.7), (2356.1, 2890.6), (2360.6, 2908.1), (2363.6, 2917.6)]
CORNER = 7            # number of the point of the wall where the ramp arrives
HILL = [(2341.2, 2763.0), (2380.4, 2749.3), (2400.0, 2743.0)]   # the edge of the terrace below the hill, away from the wall
BEHIND = [(2400.0, 2743.0), (2404.0, 2676.0)]                   # and somewhere below the monastery
BARRIERS = {332760429, 699946095, 332760385}                    # walls and fences in the street data that the wall takes the place of
TREES = [(2318.3, 2713), (2320.1, 2720.5), (2321.9, 2728), (2323.7, 2735.5), (2325.5, 2743), (2327.3, 2750.5), (2322.5, 2705.6), (2330.2, 2702.7), (2337.9, 2699.8)]
PAVING, GRASS = '#c9bca2', '#8aa35a'
SINK = .06            # the terrace is this much lower than the end of the ramp, so that both do not show at once
UNDER = .45           # and the ground at least this much lower than the terrace


def height(z):
    """Of the ramp, and of the terrace beyond it."""
    return np.interp(z, *zip(*CLIMB))


def inside(polygon, x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    hit = np.zeros(x.shape, bool)
    for (ax, az), (bx, bz) in zip(polygon, polygon[1:] + polygon[:1]):
        if az != bz:
            hit ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
    return hit


TERRACE = WALL[:CORNER + 1] + HILL + BEHIND[1:]


class Terrace:
    """road: points of the ramp from the top down (x, z), and half its width."""

    def __init__(self, road, half):
        from model_kit import cut_up
        self.triangles = []   # with their colours, as in RoadSheets
        flat = lambda p, y: (p[0], y, p[1])
        for t in cut_up(TERRACE):
            self.add([flat(p, TOP - SINK) for p in t], PAVING)
        # beside the ramp: up to the wall, and into the hill
        road = np.array(road, float)
        zs = np.unique(np.r_[np.linspace(WALL[CORNER][1], WALL[-1][1], 24), [p[1] for p in WALL[CORNER:]], road[:, 1]])
        zs = zs[(zs >= WALL[CORNER][1]) & (zs <= WALL[-1][1])]
        way = lambda z, p: np.interp(z, p[:, 1], p[:, 0])
        wall = way(zs, np.array(WALL[CORNER:]))
        middle, wide = way(zs, road), half * 1.04
        y = height(zs) - SINK
        def strip(x0, y0, x1, y1, colour):
            for k in range(len(zs) - 1):
                a, b, c, d = (x0[k], y0[k], zs[k]), (x1[k], y1[k], zs[k]), (x1[k + 1], y1[k + 1], zs[k + 1]), (x0[k + 1], y0[k + 1], zs[k + 1])
                self.add((a, b, c), colour); self.add((a, c, d), colour)
        self.wall = [(float(x), float(v), float(z)) for x, v, z in zip(wall, y, zs)]
        strip(wall, y, middle - wide + .2, y, PAVING)
        fade = np.clip((WALL[-1][1] - zs) / 12, 0, 1)   # the bank is lower where the ramp meets the street
        strip(middle + wide - .2, y, middle + wide + 1.2, y, PAVING)
        strip(middle + wide + 1.2, y, middle + wide + 7, y + 3.2 * fade, GRASS)
        strip(middle + wide + 7, y + 3.2 * fade, middle + wide + 7.1, y - 2, GRASS)
        self.road, self.half = road, half
        self.corners = np.array([t for t, _ in self.triangles], float)

    def add(self, t, colour):
        self.triangles.append((tuple(tuple(float(v) for v in p) for p in t), colour))

    def trees(self):
        """A row of plane trees along the wall, as Greenery.trees gives them."""
        return np.array([(x, TOP - SINK - .1, z, 4 * (7 + k % 3) + 64 * (k * 5 % 16)) for k, (x, z) in enumerate(TREES)], float)

    def at(self, x, z):
        """The height of the terrace at each place, and nothing (-inf) where there is none. The ramp counts as part of it."""
        x, z = np.asarray(x, float), np.asarray(z, float)
        out = np.full(x.shape, -np.inf)
        c = self.corners
        near = (x > c[:, :, 0].min()) & (x < c[:, :, 0].max()) & (z > c[:, :, 2].min()) & (z < c[:, :, 2].max())
        if not near.any():
            return out
        px, pz = x[near], z[near]
        best = np.full(px.shape, -np.inf)
        for (ax, ay, az), (bx, by, bz), (cx, cy, cz) in c:
            size = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
            if abs(size) < 1e-6:
                continue
            v, w = ((px - ax) * (cz - az) - (pz - az) * (cx - ax)) / size, ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) / size
            hit = (v > -1e-6) & (w > -1e-6) & (v + w < 1 + 1e-6)
            best = np.where(hit, np.maximum(best, ay + v * (by - ay) + w * (cy - ay)), best)
        on = (pz > self.road[0, 1]) & (pz < WALL[-1][1]) & (abs(px - np.interp(pz, self.road[:, 1], self.road[:, 0])) < self.half * 1.05)
        out[near] = np.where(on, np.maximum(best, height(pz) - SINK), best)
        return out

    def shape(self, terrain):
        """The ground below: well under the terrace and the ramp, and at the foot of the wall no higher than the street
        there. Behind the terrace the hill goes on, at least as high."""
        h, g = terrain.h.copy(), terrain.grid
        c0, c1, r0, r1 = (int((v - o) / g) for v, o in ((2280, terrain.x0), (2430, terrain.x0), (2650, terrain.z0), (2950, terrain.z0)))
        r, c = np.mgrid[r0:r1, c0:c1]
        x, z = terrain.x0 + c * g, terrain.z0 + r * g
        ramp = [*WALL[CORNER:], *((float(np.interp(z, self.road[:, 1], self.road[:, 0])) + self.half + 7, z) for z in range(2917, 2762, -8))]
        on, low = inside(TERRACE, x, z), inside(ramp, x, z)
        hill = ~on & ~low & (x > np.where(z < 2764, 2339, np.interp(z, self.road[:, 1], self.road[:, 0])))
        north = ~on & (z < np.interp(x, [2312, 2363, 2404], [2703, 2684, 2676]))
        hill &= ~north
        street = ~on & ~low & ~hill
        # the bank between the avenue and the wall is as low as the avenue, except where the ramp is nearly down
        near = street & (z > 2756) & (z < 2905) & (x > 2325)
        avenue = h[r0:r1, int((2320 - terrain.x0) / g)][:, None]
        h[r0:r1, c0:c1] = np.where(near, np.minimum(h[r0:r1, c0:c1], avenue + .4), h[r0:r1, c0:c1])
        # the points of the triangles that a point belongs to
        ring = [(-1, 0), (1, 0), (0, -1), (0, 1), (1, 1), (-1, -1)]
        foot = np.full(x.shape, np.inf)
        for i, j in ring:
            there = np.roll(street, (i, j), (0, 1))
            foot = np.where(there, np.minimum(foot, np.roll(h[r0:r1, c0:c1], (i, j), (0, 1))), foot)
        part = h[r0:r1, c0:c1]
        edge = np.isfinite(foot)
        part = np.where(on, np.where(edge, np.minimum(part, foot), TOP - UNDER), part)
        part = np.where(low, np.where(edge, np.minimum(part, foot), np.minimum(part, height(z) - UNDER)), part)
        beside = hill & (z < 2775) & (z > 2735) & (x < 2430)   # right behind the edge of the terrace
        part = np.where(beside, np.maximum(part, TOP + .1), part)
        h[r0:r1, c0:c1] = part
        terrain.use((h / UNIT).round() * UNIT, g)

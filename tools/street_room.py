"""Room for streets between the houses.

The map only has a line for every street. Here each street gets its width, from its class and its number of lanes, and a
place between the houses on both sides:
- a street that runs too close to one side moves over, slowly along its length, so that it stays straight
- a single building that sticks out into the street moves back to the line of its neighbours
- where the houses really stand close together, the asphalt gets narrower, so that there is always some pavement
- a wide street has one width and one number of lanes from junction to junction (street_widths.py)
All widths are half widths, from the middle of the road to its edge.
"""
import math
from collections import defaultdict
import numpy as np
from street_lines import CORNER, near_works, turn
from street_widths import Stretches, fitting

KINDS = {'residential', 'living_street', 'road', 'unclassified', 'tertiary', 'secondary', 'primary'}
LANE, SIDES = 3.2, .6         # width of a lane, where a street has more than two, and what its two edges take together
PIECE = 8.0                   # streets get a point at least this often
STEP = 1.6                    # and are measured this often
FAR = 12.0                    # as far as this to both sides
CELL = 16.0
PAVED, TIGHT_PAVED = 1.0, .4  # pavement between the asphalt and a house, and in the narrowest streets
LANES_PAVED = .75             # and beside three or more lanes, where there is not enough room for everything
NARROWEST = 1.6               # half width that is always left, for one car
AT_LEAST = {'primary': 3.7, 'secondary': 3.3, 'tertiary': 3.0}   # half width that houses make room for, however long they are. 2 on others
SHARE = .11                   # a pavement takes this part of the room between the houses
MOST = 4.5                    # metres a street may move over
STIFF = 22.0                  # it does so over about this length
DIP = 26.0                    # a building that is closer than its neighbours for less than this length sticks out
BACK = 4.0                    # and moves back by up to this much,
SLIGHT = .35                  # if it is more than this
CLIP, ALONG = 4.0, 60.0       # a street that cuts off no more than this from a building, for less than this length, does not go through it
TAPER = 16.0                  # streets get one metre wider or narrower, on each side, over this many metres
EVEN = 18.0                   # and keep the width of the narrowest place for at least this long, so that their kerbs are straight
STAGE = .55                   # and get a point at least every time they are this much wider or narrower
APART = .3                    # from the asphalt to the line between two streets side by side


def lanes_of(t):
    v = t.get('lanes', '')
    return int(v) if v.isdigit() else 0


def one_way(t):
    return t.get('oneway') in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular')


def is_street(w):
    return w['tags']['highway'] in KINDS and 'halves' not in w


def works(t):
    """What keeps a street in its place: a tunnel, a passage through a building or a bridge."""
    return next((k for k in ('tunnel', 'bridge') if t.get(k) not in (None, 'no')), None)


def spread_lanes(streets):
    """Pieces without a number of lanes get it from the pieces of the same street that they join."""
    at = defaultdict(list)
    for w in streets:
        for n in (w['nodes'][0], w['nodes'][-1]):
            at[str(n)].append(w)
    count, found = {id(w): lanes_of(w['tags']) for w in streets}, 0
    same = lambda a, b: a is not b and all(a.get(k) == b.get(k) for k in ('name', 'highway')) and one_way(a) == one_way(b) and a.get('name')
    for _ in range(4):
        new = {}
        for w in streets:
            if not count[id(w)]:
                near = [count[id(o)] for n in (w['nodes'][0], w['nodes'][-1]) for o in at[str(n)] if same(o['tags'], w['tags']) and count[id(o)]]
                if near:
                    new[id(w)] = min(near)
        count |= new
        found += len(new)
    return count, found


def join(a, b):
    """All pairs of points in a and b, given by their squares (n,2), that lie in the same or neighbouring squares."""
    code = lambda c: c[:, 0] * 100003 + c[:, 1]
    order = np.argsort(code(b), kind='stable')
    keys, starts, sizes = np.unique(code(b)[order], return_index=True, return_counts=True)
    squares, mine = np.unique(code(a), return_inverse=True)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            k = squares + i * 100003 + j
            at = np.searchsorted(keys, k).clip(max=len(keys) - 1)
            there = keys[at] == k
            lo, n = starts[at][mine], np.where(there, sizes[at], 0)[mine]
            if n.sum():
                first = np.repeat(np.arange(len(a)), n)
                at = np.arange(len(first)) - np.repeat(np.cumsum(n) - n, n) + lo[first]
                yield first, order[at]


def outlines(pos, tri, label):
    """The walls of buildings where they stand on the ground: x0, z0, x1, z1, and the building of each."""
    a, b, c = (pos[tri[:, k]].astype(np.float64) for k in range(3))
    n = np.cross(b - a, c - a)
    size = np.linalg.norm(n, axis=1)
    t = tri[(np.abs(n[:, 1]) < .3 * size) & (size > 1e-4)]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = e[(pos[e, 1] < 1.0).all(1)]
    e = np.unique(np.sort(e, 1), axis=0)
    s = np.concatenate([pos[e[:, 0]][:, [0, 2]], pos[e[:, 1]][:, [0, 2]]], 1).astype(np.float64)
    long = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return s[long > .05], label[e[:, 0]][long > .05]


def turned_over(tri, before, after, label):
    """Buildings that moved corners would spoil: with a roof turned inside out, or much smaller than it was."""
    def flat(p):
        a, b, c = (p[tri[:, k]] for k in range(3))
        return ((b[:, 2] - a[:, 2]) * (c[:, 0] - a[:, 0]) - (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2])) / 2
    s, t, n, own = flat(before.astype(np.float64)), flat(after.astype(np.float64)), label.max() + 1, label[tri[:, 0]]
    turned = np.bincount(own, np.abs(t) * (s * t < 0), n) > .2
    size, left = np.bincount(own, np.abs(s), n), np.bincount(own, np.abs(t), n)
    return np.flatnonzero(turned | (left < .6 * size))


class Streets:
    """The points of all streets, and places along them where the room on both sides is measured."""

    def __init__(self, ways, place, base_of, fixed):
        self.place, self.fixed = place, fixed
        self.streets = [w for w in ways if is_street(w) and len(w['nodes']) > 1]
        count, self.guessed = spread_lanes(self.streets)
        close, ramps = near_works(ways, place), near_works([w for w in ways if w['tags']['highway'] != 'service'], place)   # not those of car parks
        still = {str(n) for w in ways if works(w['tags']) or w['tags'].get('name') in fixed or 'halves' in w for n in w['nodes']}
        self.ids, self.at, self.moves = {}, [], []
        self.a, self.b, self.way, self.nodes = [], [], [], []
        self.base, self.held, self.many, self.cramped = [], [], [], []   # per street: usual width, whether its width is fixed, its lanes in the map, whether there is no room for them
        for i, w in enumerate(self.streets):
            t, n = w['tags'], count[id(w)]
            base = base_of(w)
            kind = works(t)
            self.base.append(base); self.held.append(kind); self.many.append(n)
            self.cramped.append(kind == 'tunnel' or n >= 3 and kind != 'bridge' and any(ramps(place[str(k)], ('tunnel',)) for k in w['nodes']))   # also beside the ramps of a tunnel
            line = []
            for k, (p, q) in enumerate(zip(w['nodes'], w['nodes'][1:])):
                P, Q = place[str(p)], place[str(q)]
                m = max(1, math.ceil(math.dist(P, Q) / PIECE))
                line.append(self.point(p, P, str(p) in still or close(P)))
                for j in range(1, m):
                    R = P[0] + (Q[0] - P[0]) * j / m, P[1] + (Q[1] - P[1]) * j / m
                    line.append(self.point(f'room {w["id"]} {k} {j}', R, kind is not None or close(R)))
            line.append(self.point(w['nodes'][-1], place[str(w['nodes'][-1])], str(w['nodes'][-1]) in still or close(place[str(w['nodes'][-1])])))
            line = [n for j, n in enumerate(line) if not j or n != line[j - 1]]
            self.nodes.append(line)
            for p, q in zip(line, line[1:]):
                self.a.append(p); self.b.append(q); self.way.append(i)
        self.at, self.moves = np.array(self.at, np.float64), np.array(self.moves, bool)
        self.a, self.b, self.way = np.array(self.a), np.array(self.b), np.array(self.way)
        self.base, self.cramped = np.array(self.base), np.array(self.cramped)
        self.chain()
        self.sample()

    def point(self, key, p, still):
        if key not in self.ids:
            self.ids[key] = len(self.at)
            self.at.append(p); self.moves.append(not still)
        i = self.ids[key]
        return i

    def chain(self):
        """Joins pieces into lines, straight on across junctions."""
        around = defaultdict(list)
        for e, (a, b) in enumerate(zip(self.a.tolist(), self.b.tolist())):
            around[a].append(e); around[b].append(e)
        at = [tuple(p) for p in self.at.tolist()]
        other = lambda e, n: self.b[e] if self.a[e] == n else self.a[e]
        self.next = {}   # (piece, point): the piece that goes on there
        self.bends = []  # point, and its neighbours before and after it
        for n, own in around.items():
            pairs = sorted((abs(turn(at[other(e, n)], at[n], at[other(f, n)])) + 25 * (self.streets[self.way[e]]['tags'].get('name') != self.streets[self.way[f]]['tags'].get('name')), e, f)
                           for i, e in enumerate(own) for f in own[i + 1:] if at[other(e, n)] != at[n] != at[other(f, n)])
            done = set()
            for angle, e, f in pairs:
                if angle < CORNER + 25 and not {e, f} & done:
                    done |= {e, f}
                    self.next[e, n], self.next[f, n] = f, e
                    self.bends.append((n, other(e, n), other(f, n)))
        self.bends = np.array(self.bends)
        seen, self.order = set(), []   # lines: lists of (piece, whether it runs from a to b)
        def walk(e, n):
            out = []
            while (e, n) in self.next:
                e = self.next[e, n]
                if e in seen:
                    break
                seen.add(e)
                out.append((e, self.a[e] == n))
                n = other(e, n)
            return out
        for e in range(len(self.a)):
            if e not in seen:
                seen.add(e)
                ahead = walk(e, self.b[e])
                self.order.append([(f, not on) for f, on in reversed(walk(e, self.a[e]))] + [(e, True)] + ahead)

    def sample(self):
        """Places along the lines: piece, how far along it (0 to 1), whether the line runs from a to b, line, metres along the line."""
        e, on, line = (np.array(v) for v in zip(*((e, on, k) for k, l in enumerate(self.order) for e, on in l)))
        long = np.hypot(*(self.at[self.b[e]] - self.at[self.a[e]]).T)
        n = np.maximum(1, np.ceil(long / STEP)).astype(int)
        who = np.repeat(np.arange(len(e)), n)
        k = np.arange(len(who)) - np.repeat(np.cumsum(n) - n, n)
        start = np.cumsum(long) - long
        u = (k + .5) / n[who]
        self.e, self.on, self.line, self.s, self.reach = e[who], on[who], line[who], start[who] + u * long[who] + 1000.0 * line[who], long[who] / n[who] / 2
        self.t = np.where(self.on, u, 1 - u)
        self.w = self.way[self.e]

    def wanted(self, n):
        """Half the width that every place should have. n: lanes there."""
        base = self.base[self.w]
        return np.where((n > 2) & ~self.cramped[self.w], np.maximum(base, (n * LANE + SIDES) / 2), base)

    def where(self):
        """Position and direction of every place, now."""
        a, b = self.at[self.a[self.e]], self.at[self.b[self.e]]
        p, d = a + (b - a) * self.t[:, None], np.where(self.on[:, None], b - a, a - b)
        return p, d / np.maximum(np.hypot(*d.T), 1e-6)[:, None]

    # ------------------------------------------------------------ measuring
    def rooms(self, segs, own):
        """Metres from the middle of the street to the houses, (n,2) for left and right, and which buildings those are.
        Less than nothing where a corner of a building reaches over the middle. Also returns, by line and building,
        where a street goes through one."""
        p, d = self.where()
        n = np.stack([-d[:, 1], d[:, 0]], 1)   # to the right
        long = np.hypot(segs[:, 2] - segs[:, 0], segs[:, 3] - segs[:, 1])
        m = np.maximum(1, np.ceil(long / 7)).astype(int)
        who = np.repeat(np.arange(len(segs)), m)
        k = (np.arange(len(who)) - np.repeat(np.cumsum(m) - m, m))[:, None]
        A, B = segs[who, :2], segs[who, 2:]
        A, B = A + (B - A) * k / m[who, None], A + (B - A) * (k + 1) / m[who, None]
        cells = lambda q: np.floor(q / CELL).astype(np.int64)
        rows = []
        for i, j in join(cells(p), cells((A + B) / 2)):
            a, b = A[j] - p[i], B[j] - p[i]
            ua, ub, va, vb = (a * d[i]).sum(1), (b * d[i]).sum(1), (a * n[i]).sum(1), (b * n[i]).sum(1)
            r = self.reach[i]
            ok = (np.minimum(ua, ub) <= r) & (np.maximum(ua, ub) >= -r) & (np.minimum(np.abs(va), np.abs(vb)) < FAR + 4)
            i, j, ua, ub, va, vb, r = (v[ok] for v in (i, j, ua, ub, va, vb, r))
            du = np.where(np.abs(ub - ua) < 1e-9, 1e-9, ub - ua)
            t0, t1 = (-r - ua) / du, (r - ua) / du
            t0, t1 = np.minimum(t0, t1).clip(0, 1), np.maximum(t0, t1).clip(0, 1)
            v0, v1 = va + (vb - va) * t0, va + (vb - va) * t1
            dv = np.where(np.abs(vb - va) < 1e-9, 1e-9, vb - va)
            cross = (v0 * v1 < 0) | ((va * vb < 0) & (np.abs(ua - va / dv * du) < r))
            rows.append(np.stack([i, own[who[j]], v0, v1, cross, np.where(cross, ua - va / dv * du, 0)], 1))
        rows = np.concatenate(rows)
        i, b, v0, v1, cross = rows[:, 0].astype(int), rows[:, 1].astype(int), rows[:, 2], rows[:, 3], rows[:, 4] > 0
        code = self.line[i] * 1000003 + b
        use, clipped, through = np.ones(len(rows), bool), [], {}
        meets = defaultdict(list)
        for c, s in zip(code[cross].tolist(), (self.s[i] + rows[:, 5])[cross].tolist()):
            meets[c].append(s)
        some = np.isin(code, list(meets))
        at = np.flatnonzero(some)
        at = at[np.argsort(code[at], kind='stable')]
        keys = code[at]
        first = np.concatenate([[True], self.line[1:] != self.line[:-1]])
        begin = dict(zip(self.line[first].tolist(), self.s[first].tolist()))
        last = np.concatenate([self.line[1:] != self.line[:-1], [True]])
        end = dict(zip(self.line[last].tolist(), self.s[last].tolist()))
        for c, ss in meets.items():
            l, mine = c // 1000003, at[np.searchsorted(keys, c, 'left'):np.searchsorted(keys, c, 'right')]
            ss = sorted(ss)
            ss = [s for k, s in enumerate(ss) if not k or s - ss[k - 1] > .05]
            if len(ss) % 2:   # the street ends or begins inside
                ss = [begin[l] - 1] + ss if ss[0] - begin[l] < end[l] - ss[-1] else ss + [end[l] + 1]
            for s0, s1 in zip(ss[::2], ss[1::2]):
                s = self.s[i[mine]]
                around = mine[(s > s0 - 10) & (s < s1 + 10)]
                side = int((v0[around] + v1[around]).sum() > 0)   # where most of the building is
                over = defaultdict(float)   # how far it reaches to the other side, at each place
                for r in mine[(s > s0 - STEP) & (s < s1 + STEP)].tolist():
                    k = i[r]
                    over[k] = max(over[k], *((v if side == 0 else -v) for v in (v0[r], v1[r])))
                if s1 - s0 < ALONG and max(over.values(), default=0) < CLIP:   # only a corner
                    clipped += [(q, side, -v, c % 1000003) for q, v in over.items() if v > 0]
                    away = np.sign(v0[mine] + v1[mine]) == (1 if side == 0 else -1)
                    use[mine[(s > s0 - 2 * STEP) & (s < s1 + 2 * STEP) & (away | cross[mine])]] = False
                else:
                    through.setdefault((l, c % 1000003), []).append((s0 - 6, s1 + 6))
                    use[mine[(s > s0 - 6) & (s < s1 + 6)]] = False
        use &= ~cross
        room, who = np.full((len(p), 2), FAR), np.full((len(p), 2), -1)
        i, b, v = i[use], b[use], np.where(np.abs(v0) < np.abs(v1), v0, v1)[use]
        for side in (0, 1):
            on = (v > 0) == bool(side)
            order = np.argsort(-np.abs(v[on]), kind='stable')   # the nearest comes last, and stays
            room[i[on][order], side] = np.minimum(np.abs(v[on][order]), FAR)
            who[i[on][order], side] = b[on][order]
        for q, side, v, b_ in clipped:
            if v < room[q, side]:
                room[q, side], who[q, side] = v, b_
        self.p, self.n = p, n
        return room, who, through

    def neighbours(self, ways, place, half_of):
        """Finds other streets that run beside each place, for beside()."""
        p, d = self.where()
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        q, dq, h = [], [], []
        for w in ways:   # motorways and slip roads
            if is_street(w) or w['tags']['highway'] == 'service':
                continue
            for k, (a, b) in enumerate(zip(w['nodes'], w['nodes'][1:])):
                P, Q = place[str(a)], place[str(b)]
                l = math.dist(P, Q)
                if l < .1:
                    continue
                for j in range(m := max(1, math.ceil(l / STEP))):
                    q.append((P[0] + (Q[0] - P[0]) * (j + .5) / m, P[1] + (Q[1] - P[1]) * (j + .5) / m)); dq.append(((Q[0] - P[0]) / l, (Q[1] - P[1]) / l)); h.append(half_of(w, k))
        q, dq = np.concatenate([p, np.array(q).reshape(-1, 2)]), np.concatenate([d, np.array(dq).reshape(-1, 2)])
        line = np.concatenate([self.line, np.full(len(h), -1)])
        self.fast, found = np.array(h, np.float64), []
        for i, j in join(np.floor(p / 20).astype(np.int64), np.floor(q / 20).astype(np.int64)):
            other = line[j] != self.line[i]
            i, j = i[other], j[other]
            r = q[j] - p[i]
            u = (r * d[i]).sum(1)
            ok = np.abs(u) < STEP
            i, j, r = i[ok], j[ok], r[ok]
            v = (r * n[i]).sum(1)
            ok = (np.abs(v) > .5) & (np.abs((dq[j] * d[i]).sum(1)) > .9)
            found.append((i[ok], j[ok], v[ok]))
        self.near = [np.concatenate(v) for v in zip(*found)]

    def beside(self, half):
        """How wide a street can get before it meets the next one that runs beside it, (n,2) for left and right."""
        (i, j, v), own = self.near, half
        far, theirs = np.abs(v), np.concatenate([own, self.fast])[j]
        room = np.where(j >= len(own), far - theirs - 2 * APART, far * own[i] / (own[i] + theirs) - APART)
        cap = np.full((len(own), 2), 99.0)
        np.minimum.at(cap, (i, (v > 0).astype(int)), room)
        return cap

    # ------------------------------------------------------------ moving streets
    def move_over(self, room, cap, half, rounds=9):
        """Finds how far each point should move, so that the street has its width on both sides."""
        n, m = self.n, len(self.at)
        a, b, t = self.a[self.e], self.b[self.e], self.t
        need = half + PAVED
        left, right = np.minimum(room[:, 0], need), np.minimum(room[:, 1], need)
        # beside another street, only as far as the line between them
        need_cap = self.base[self.w]
        for side, r in ((0, left), (1, right)):
            near = (cap[:, side] < need_cap) & (cap[:, side] > .5 * need_cap)
            r[near] = np.minimum(r[near], cap[near, side] - need_cap[near] + need[near])
        free = self.moves
        D = np.zeros((m, 2))
        i, p, q = self.bends.T
        la, lb = np.hypot(*(self.at[p] - self.at[i]).T), np.hypot(*(self.at[q] - self.at[i]).T)
        k = lb / np.maximum(la + lb, 1e-6)
        stiff = np.minimum(400.0, (STIFF / np.maximum(2.0, (la + lb) / 2)) ** 4) * np.maximum(la + lb, 2) / 2 / PIECE
        ends = np.stack([self.a, self.b], 1)
        soft = .4 * PIECE / np.maximum(1.0, np.hypot(*(self.at[self.a] - self.at[self.b]).T))
        add = lambda at, v: np.stack([np.bincount(at, v[:, c], m) for c in (0, 1)], 1)
        firm = .02 + sum(np.bincount(at, v, m) for at, v in ((self.a, soft), (self.b, soft), (i, stiff), (p, stiff * k ** 2), (q, stiff * (1 - k) ** 2)))
        for _ in range(rounds):
            now = ((D[a] * (1 - t)[:, None] + D[b] * t[:, None]) * n).sum(1)
            lo, hi = need - left, right - need   # the street may move between these
            goal = np.where(lo <= hi, now.clip(lo, np.maximum(lo, hi)), (lo + hi) / 2)
            weight = np.where((lo > hi) | (goal != now), 1.0, 0.0) * np.where((lo > 0) | (hi < 0), 1.0, .3)
            weight[~(free[a] | free[b])] = 0
            # the sum over all places, by piece: a 4 x 4 matrix and 4 numbers each
            v = np.concatenate([n * (1 - t)[:, None], n * t[:, None]], 1)
            M = np.stack([np.bincount(self.e, weight * v[:, r] * v[:, c], len(self.a)) for r in range(4) for c in range(4)], 1).reshape(-1, 4, 4)
            f = np.stack([np.bincount(self.e, weight * goal * v[:, r], len(self.a)) for r in range(4)], 1)
            def force(X):
                x = np.concatenate([X[self.a], X[self.b]], 1)
                y = np.einsum('irc,ic->ir', M, x)
                out = add(self.a, y[:, :2]) + add(self.b, y[:, 2:]) + .02 * X
                g = (X[self.a] - X[self.b]) * soft[:, None]
                out += add(self.a, g) - add(self.b, g)
                g = (X[i] - X[p] * k[:, None] - X[q] * (1 - k)[:, None]) * stiff[:, None]
                out += add(i, g) - add(p, g * k[:, None]) - add(q, g * (1 - k)[:, None])
                return out * free[:, None]
            rhs = (add(self.a, f[:, :2]) + add(self.b, f[:, 2:])) * free[:, None]
            own = np.stack([np.bincount(self.a, M[:, c, c], m) + np.bincount(self.b, M[:, c + 2, c + 2], m) for c in (0, 1)], 1) + firm[:, None]
            D = solve(force, rhs, D, 1 / own)
            far = np.hypot(*D.T)
            D *= np.minimum(1, MOST / np.maximum(far, 1e-9))[:, None]
        self.at = self.at + D
        return np.hypot(*D.T)


def running(v, s, line, change):
    """The largest values under v that change by no more than this per metre, for each line on its own."""
    out = v.copy()
    starts = np.flatnonzero(np.r_[True, line[1:] != line[:-1]])
    stops = np.r_[starts[1:], len(v)]
    for a, b in zip(starts.tolist(), stops.tolist()):
        w, x = out[a:b], s[a:b] * change
        w = np.minimum(w, np.minimum.accumulate(w - x) + x)
        out[a:b] = np.minimum(w, np.minimum.accumulate((w + x)[::-1])[::-1] - x)
    return out


def closed(v, s, line, length):
    """v with every dip that is shorter than this filled up to the lower of its two sides."""
    out = v.copy()
    starts = np.flatnonzero(np.r_[True, line[1:] != line[:-1]])
    stops = np.r_[starts[1:], len(v)]
    k = max(1, round(length / STEP / 2))
    for a, b in zip(starts.tolist(), stops.tolist()):
        w = np.pad(v[a:b], 2 * k, mode='edge')
        view = np.lib.stride_tricks.sliding_window_view
        high = view(w, 2 * k + 1).max(1)
        out[a:b] = view(high, 2 * k + 1).min(1)
    return out


def least(v, line, length):
    """The smallest value within half this length, for each line on its own."""
    out, k = v.copy(), max(1, round(length / STEP / 2))
    starts = np.flatnonzero(np.r_[True, line[1:] != line[:-1]])
    for a, b in zip(starts.tolist(), np.r_[starts[1:], len(v)].tolist()):
        out[a:b] = np.lib.stride_tricks.sliding_window_view(np.pad(v[a:b], k, mode='edge'), 2 * k + 1).min(1)
    return out


def solve(force, rhs, x, share, steps=45, off=2e-3):
    """Conjugate gradients. share: one over how strongly each point holds itself."""
    r = rhs - force(x)
    z = r * share
    p, rz = z.copy(), (r * z).sum()
    stop = off ** 2 * max((rhs * rhs * share).sum(), 1e-9)
    for _ in range(steps):
        if rz < stop:
            break
        q = force(p)
        a = rz / max((p * q).sum(), 1e-12)
        x = x + a * p
        r = r - a * q
        z = r * share
        p, rz = z + p * ((new := (r * z).sum()) / rz), new
    return x


def fit(ways, place, houses, base_of, half_of, fixed, wet=None, log=print):
    """Changes place and the nodes of the ways, and gives every street 'wide': half its width at every node, and 'many':
    the lanes from each node to the next, both directions together. houses: corners (n,3), triangles, the building of each
    corner, and those that have to stay. base_of: half the usual width of a way, half_of: that of a motorway or slip road at
    one of its nodes. wet: tells for points (n,2) whether they lie in the water. Returns a table for the corners of buildings
    that move, from old x, z and building to new x, z, and the buildings that go away."""
    pos, tri, label, stay = houses
    net = Streets(ways, place, base_of, fixed)
    parts = Stretches(net, ways, is_street, one_way)
    lanes, of = parts.lanes(net.many), parts.of[net.e]
    base, want = net.base[net.w], net.wanted(lanes[of])
    segs, own = outlines(pos, tri, label)
    room, who, _ = net.rooms(segs, own)
    def ashore(room):
        """Streets do not move or grow into the river, but they may stand on a quay that is there already."""
        if wet:
            usual = net.base[net.w] + PAVED
            for side, k in ((0, -1), (1, 1)):
                for far in np.arange(FAR, 2, -1):
                    hit = wet(net.p + net.n * k * far)
                    room[hit, side] = np.minimum(room[hit, side], np.maximum(usual[hit], far - .6))
        return room
    room = ashore(room)
    def short(room):
        """Metres of street with a wall in the asphalt."""
        return round(float((2 * net.reach)[(np.minimum(room[:, 0], room[:, 1]) < width - .3) & ~np.isin(net.w, tunnels)].sum()))
    tunnels = [i for i, k in enumerate(net.held) if k == 'tunnel']
    width = net.base[net.w]
    count = {'walls in the asphalt, m': [short(room)]}
    net.neighbours(ways, place, half_of)
    moved = net.move_over(room, net.beside(base), want)
    net.neighbours(ways, place, half_of)
    widest = np.minimum(want, np.maximum(base, net.beside(want).min(1)))
    count['streets moved over, points'] = int((moved > .3).sum()), 'by up to', round(float(moved.max()), 1)

    # single buildings that stick out
    in_the_way = blocks(net, pos, tri, label, stay)
    count['small shapes in the middle of a street, taken away'] = len(in_the_way)
    tri = tri[~np.isin(label[tri[:, 0]], in_the_way)]
    old = pos[:, [0, 2]].astype(np.float64)
    new, stuck = old.copy(), np.zeros(label.max() + 1, bool)
    stuck[list(stay)] = True
    spots, back = np.unique(np.concatenate([old.round(2), label[:, None]], 1), axis=0, return_inverse=True)
    back = back.ravel()
    xz, whose = spots[:, :2], spots[:, 2].astype(int)
    for attempt in range(3):
        now = xz.copy()
        for turn_ in range(2):
            shaped = pos.astype(np.float64)
            shaped[:, [0, 2]] = now[back]
            segs, own = outlines(shaped, tri, label)
            room, who, through = net.rooms(segs, own)
            if turn_ == 0:
                goal = np.minimum(room, widest[:, None] + PAVED)
                aim = parts.aim(np.minimum(widest, fits(np.stack([closed(goal[:, side], net.s, net.line, DIP) for side in (0, 1)], 1), lanes[of])), lanes)
                floor = np.array([min(AT_LEAST.get(w['tags']['highway'], 2.0), net.base[k]) + TIGHT_PAVED for k, w in enumerate(net.streets)])[net.w]
                floor = np.maximum(floor, np.minimum(aim + PAVED, aim / (1 - 2 * SHARE)))   # for one width all along a wide street
                for side in (0, 1):
                    g = np.minimum(np.maximum(floor, closed(goal[:, side], net.s, net.line, DIP)), np.maximum(goal[:, side], room[:, side] + BACK))
                    held = (who[:, side] >= 0) & stuck[who[:, side]]
                    goal[:, side] = np.where(held, goal[:, side], g)
            table = push(net, now, whose, goal, through, stuck, xz, room, who)
            if not table:
                break
        shaped = pos.astype(np.float64)
        far = np.hypot(*(now - xz).T)
        shaped[:, [0, 2]] = now[back]
        spoiled = turned_over(tri, pos, shaped, label)
        spoiled = spoiled[~stuck[spoiled]]
        if not len(spoiled) or attempt == 2:
            break
        stuck[spoiled] = True
    bad = np.isin(whose, spoiled)
    now[bad] = xz[bad]
    shaped[:, [0, 2]] = now[back]
    far = np.hypot(*(now - xz).T)
    count['buildings moved back'] = len(np.unique(whose[far > .05])), 'corners', int((far > .05).sum()), 'kept their shape', int(stuck.sum()) - len(stay)
    segs, own = outlines(shaped, tri, label)
    room = ashore(net.rooms(segs, own)[0])
    # the street goes to the middle of the room that there is now
    net.neighbours(ways, place, half_of)
    again = net.move_over(room, net.beside(base), want, rounds=5)
    count['moved once more, points'] = int((again > .3).sum()), 'by up to', round(float(again.max()), 1)
    net.neighbours(ways, place, half_of)
    side_by_side = net.beside(want).min(1)
    room = ashore(net.rooms(segs, own)[0])
    count['walls in the asphalt, m'].append(short(room))

    half = set_widths(net, parts, lanes, room, side_by_side, count)
    for k, i in net.ids.items():
        place[str(k)] = tuple(net.at[i].tolist())
    d = (2 * net.reach)
    count['wider streets, km'] = round(float(d[half > net.base[net.w] + .3].sum()) / 1000, 1)
    count['narrower streets, km'] = round(float(d[half < net.base[net.w] - .3].sum()) / 1000, 1)
    width = half
    count['walls in the asphalt, m'].append(short(room))
    count['pieces that got their lanes from their neighbours'] = net.guessed
    log('room for streets', count)
    changed = far > .005
    return {(x, z, b): (u, v) for (x, z), b, (u, v) in zip(xz[changed].tolist(), whose[changed].tolist(), now[changed].tolist())}, in_the_way, net


def fits(room, lanes):
    """Half the width that there is room for. lanes: at the same places as the room."""
    gap = np.minimum(room[:, 0], room[:, 1])
    return np.maximum(NARROWEST, gap - (2 * gap * SHARE).clip(TIGHT_PAVED, np.where(lanes > 2, LANES_PAVED, PAVED)))


def set_widths(net, parts, lanes, room, side_by_side, count):
    """Gives every street its 'nodes', 'wide' and 'many' (see fit). lanes: of each stretch. Returns half the width at every place."""
    base, of = net.base[net.w], parts.of[net.e]
    works_ = np.array([k is not None for k in net.held])[net.w]   # tunnels and bridges keep one width
    for _ in range(3):
        want = net.wanted(lanes[of])
        half = np.where(works_, want, np.minimum(np.minimum(want, np.maximum(base, side_by_side)), fits(room, lanes[of])))
        half, wide, even = parts.even(half, lanes)
        fewer = parts.lanes(net.many, np.where(wide, fitting(even), 99))
        if (fewer == lanes).all():
            break
        lanes = np.minimum(lanes, fewer)   # houses stand in the way of the others
    part = np.where(wide[of], of, -1)   # wide stretches each on their own
    line = np.cumsum(np.r_[False, (net.line[1:] != net.line[:-1]) | (part[1:] != part[:-1])])
    half = running(least(half, line, EVEN), net.s, line, 1 / TAPER)
    held = {}
    for k in np.flatnonzero([net.held[i] is not None for i in parts.first]).tolist():
        i, at = parts.first[k], of == k
        if net.streets[i]['tags'].get('tunnel') != 'building_passage':
            held[k] = net.base[i]
            if net.held[i] == 'bridge':   # as wide as the street that crosses it
                near = [even[m[0]] for m in parts.next[k] if m and wide[m[0]] and parts.alike(k, m[0])]
                held[k] = min([float(want[at].max()), max(near, default=99)])
    width_at = parts.join(half, np.where(works_, want, fits(room, lanes[of])), wide, held, TAPER)
    for k in np.flatnonzero([net.streets[i]['tags'].get('tunnel') == 'building_passage' for i in parts.first]).tolist():   # passages through houses
        for n, v in {n: max(NARROWEST, min(width_at[k, n] for n in parts.nodes[k])) for n in parts.nodes[k]}.items():
            width_at[k, n] = v
    count['wide stretches with one width, and km'] = int(wide.sum()), round(float(parts.size[wide].sum()) / 1000, 1)
    count['with three lanes or more, km'] = round(float(parts.size[lanes > 2].sum()) / 1000, 1)
    many = lanes[parts.of]
    keys = [None] * len(net.at)
    for k, i in net.ids.items():
        keys[i] = k
    xy = [tuple(p) for p in net.at.tolist()]
    kept = start = 0
    for w, line in zip(net.streets, net.nodes):
        own = parts.of[start:start + len(line) - 1].tolist()
        wide = [max(width_at[k, n] for k in {own[max(0, j - 1)], own[min(j, len(own) - 1)]}) for j, n in enumerate(line)]
        path = [(*xy[n], h) for n, h in zip(line, wide)]
        need = {0, len(line) - 1} | {j for j, n in enumerate(line) if not str(keys[n]).startswith('room ')}
        todo = list(zip(sorted(need), sorted(need)[1:]))
        while todo:
            p, q = todo.pop()
            if q - p < 2:
                continue
            j, off = worst(path[p:q + 1])
            if off <= 1 and abs(path[p][2] - path[q][2]) > STAGE:
                j, off = (q - p) // 2, 2
            if off > 1:
                need.add(p + j); todo += [(p, p + j), (p + j, q)]
        need = sorted(need)
        kept += sum(str(keys[line[j]]).startswith('room ') for j in need)
        w['nodes'] = [keys[line[j]] for j in need]
        w['wide'] = [round(wide[j], 2) for j in need]
        w['many'] = [int(many[start + j]) for j in need[:-1]]
        start += len(line) - 1
    count['new points'] = kept
    return half


def blocks(net, pos, tri, label, stay, small=45.0):
    """Small shapes that stand in the asphalt: their middle and most of their corners are on it."""
    n = label.max() + 1
    a, b, c = (pos[tri[:, k]][:, [0, 2]].astype(np.float64) for k in range(3))
    size = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])) / 2
    own = label[tri[:, 0]]
    area = np.bincount(own, size, n)
    used = np.zeros(len(pos), bool); used[tri.ravel()] = True
    count = np.maximum(1, np.bincount(label[used], minlength=n))
    mid = np.stack([np.bincount(label[used], pos[used, k], n) / count for k in (0, 2)], 1)
    maybe = (area > 0) & (area < small)
    maybe[list(stay)] = False
    which = np.flatnonzero(maybe)
    p, d = net.where()
    out = set()
    for k, i in join(np.floor(mid[which] / CELL).astype(np.int64), np.floor(p / CELL).astype(np.int64)):
        r = mid[which[k]] - p[i]
        near = (np.abs((r * d[i]).sum(1)) < net.reach[i] + .1) & (np.abs(r[:, 0] * -d[i][:, 1] + r[:, 1] * d[i][:, 0]) < net.base[net.w[i]] - 1.5)
        out |= {int(which[q]) for q, w in zip(k[near].tolist(), net.w[i[near]].tolist()) if not net.held[w]}
    return sorted(out)


def worst(path, off=.03, wide=.06):
    """The point furthest from the straight line between the first and the last, in allowed distances."""
    (x0, z0, h0), (x1, z1, h1) = path[0], path[-1]
    dx, dz = x1 - x0, z1 - z0
    l = dx * dx + dz * dz or 1e-9
    best = 0, 0.0
    for j, (x, z, h) in enumerate(path[1:-1], 1):
        t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / l))
        far = max(math.hypot(x - x0 - dx * t, z - z0 - dz * t) / off, abs(h - h0 - (h1 - h0) * t) / wide)
        if far > best[1]:
            best = j, far
    return best


def push(net, now, whose, goal, through, stuck, was, room, who):
    """Moves corners that are closer to the street than they should be. Returns how many moved."""
    i, j, v = [], [], []
    p, d, n = net.p, np.stack([net.n[:, 1], -net.n[:, 0]], 1), net.n
    use = np.flatnonzero((goal > room + SLIGHT).any(1))   # places where something sticks out
    if not len(use):
        return 0
    cells = lambda q: np.floor(q / CELL).astype(np.int64)
    best = {}
    for k, c in join(cells(p[use]), cells(now)):
        k = use[k]
        r = now[c] - p[k]
        u, v = (r * d[k]).sum(1), (r * n[k]).sum(1)
        ok = (np.abs(u) <= net.reach[k] + .4) & (np.abs(v) < FAR) & ~stuck[whose[c]]
        for q, m, x in zip(k[ok].tolist(), c[ok].tolist(), v[ok].tolist()):
            b = int(whose[m])
            side = int(x > 0)
            if who[q, 1 - side] == b and room[q, 1 - side] < 0:   # it reaches over the middle, from the other side
                side = 1 - side
            far = x if side else -x
            if far >= goal[q, side] - .01 or goal[q, side] <= room[q, side] + SLIGHT:
                continue
            spans = through.get((int(net.line[q]), b))
            if spans and any(a <= net.s[q] <= z for a, z in spans):
                continue
            move = goal[q, side] - far
            if move > best.get(m, (0,))[0]:
                best[m] = move, q, side
    moved = 0
    for m, (move, q, side) in best.items():
        k = 1 if side else -1
        to = now[m] + n[q] * k * move
        if math.dist(to, was[m]) > BACK + .3:
            continue
        now[m] = to
        moved += 1
    return moved

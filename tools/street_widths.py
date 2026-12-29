"""One width and one number of lanes from junction to junction.

OpenStreetMap notes the lanes of every short piece of a street, with each lane for turning and each bus stop. So a wide
avenue would get wider and narrower all the time. Here the streets are cut at their junctions, into stretches:
- the lanes only change at a junction, and only where they stay changed for long;
- a wide street has the same width all along a stretch, and takes it from there to the next one if that is hardly wider;
- where the next stretch is wider, or a street splits in two, the narrower side widens towards the junction.
"""
from collections import defaultdict
import numpy as np

PLENTY = .3           # houses make room for the width that this part of a stretch does not have
LONG = 300.0          # an avenue keeps its lanes for at least this many metres
NARROW_LANE = 2.6     # lanes are at least this wide
WIDE = 3.0            # half width of the streets that are even all the way, unless houses leave less room
TIGHT = .75           # a place with less than this part of the usual room is a bottleneck, and only narrows the street around it
ONE = .5              # a metre of a one-way street with a single lane counts this much: two lanes fit on it as well, and it would hold up the traffic
ALIKE = .45           # stretches with as many lanes and half widths this close get the same one
FLARE = 8.0           # towards a wider stretch, half the width grows by one metre over this many


def fitting(half):
    """How many lanes fit on a street with this half width."""
    return np.floor((2 * np.asarray(half) - .3) / NARROW_LANE + 1e-6).astype(int)


class Stretches:
    """The streets of street_room.Streets, cut where three or more roads meet."""

    def __init__(self, net, ways, is_street, one_way):
        self.net = net
        tags = [w['tags'] for w in net.streets]
        self.one = np.array([one_way(t) for t in tags])
        self.name = [t.get('name') for t in tags]
        self.ring = [t.get('junction') in ('roundabout', 'circular') for t in tags]
        a, b = net.a.tolist(), net.b.tolist()
        way = net.way.tolist()
        around = defaultdict(list)
        for e, (p, q) in enumerate(zip(a, b)):
            around[p].append(e); around[q].append(e)
        arms = {n: len(v) for n, v in around.items()}
        for w in ways:   # slip roads and motorways count as well
            if not is_street(w) and w['tags']['highway'] != 'service':
                for k, n in enumerate(w['nodes']):
                    if n in net.ids:
                        arms[net.ids[n]] = arms.get(net.ids[n], 0) + (1 if k in (0, len(w['nodes']) - 1) else 2)
        self.long = np.hypot(*(net.at[net.b] - net.at[net.a]).T)
        self.of, self.pieces, self.ends = np.full(len(a), -1), [], []   # the stretch of each piece. Per stretch: its pieces in order, and its two ends
        def on(e, n):
            """The piece that goes on from e at a point, if no other road joins there."""
            if arms[n] != 2 or len(around[n]) != 2:
                return None
            f = around[n][0] if around[n][1] == e else around[n][1]
            same = lambda i, j: self.one[i] == self.one[j] and net.held[i] == net.held[j] and tags[i].get('tunnel') == tags[j].get('tunnel')
            return f if f != e and same(way[f], way[e]) else None
        for e in range(len(a)):
            if self.of[e] >= 0:
                continue
            k, both, ends = len(self.pieces), [], []
            self.of[e] = k
            for n in (a[e], b[e]):
                own, f = [], e
                while (g := on(f, n)) is not None and self.of[g] < 0:
                    self.of[g] = k
                    own.append(g)
                    n, f = (b[g] if a[g] == n else a[g]), g
                both.append(own); ends.append((f, n))
            self.pieces.append(both[0][::-1] + [e] + both[1])
            self.ends.append(ends)
        self.size = np.bincount(self.of, self.long)
        # where each stretch goes on, on the other side of the junction: (stretch, which end of it) or None
        side = {(e, n): (k, i) for k, ends in enumerate(self.ends) for i, (e, n) in enumerate(ends)}
        self.next = [[side.get((net.next.get((e, n)), n)) for e, n in ends] for ends in self.ends]
        self.main = np.array([max(own, key=lambda e: self.long[e]) for own in self.pieces])   # its longest piece
        self.first = np.array([way[e] for e in self.main])
        self.nodes = []   # the points of each stretch, in order
        for own, ends in zip(self.pieces, self.ends):
            line = [ends[0][1]]
            for e in own:
                line.append(b[e] if a[e] == line[-1] else a[e])
            self.nodes.append(line)
        self.lines = self.follow()
        self.pairs = self.meet(arms)

    def alike(self, k, m):
        """Whether two stretches belong to the same avenue. A roundabout with its name does not: it has lanes of its own."""
        i, j, net = self.first[k], self.first[m], self.net
        same = self.name[i] and self.name[i] == self.name[j] and self.one[i] == self.one[j] and self.ring[i] == self.ring[j]
        return k != m and same and 'tunnel' not in (net.held[i], net.held[j])

    def follow(self):
        """Stretches of the same avenue one after the other."""
        seen, out = set(), []
        def walk(k, i):
            own = []
            while (to := self.next[k][i]) and to[0] not in seen and self.alike(k, to[0]):
                k, i = to[0], 1 - to[1]
                seen.add(k); own.append(k)
            return own
        for k in range(len(self.pieces)):
            if k not in seen:
                seen.add(k)
                ahead = walk(k, 1)
                out.append(walk(k, 0)[::-1] + [k] + ahead)
        return out

    def meet(self, arms):
        """Ends of stretches that go on as each other: straight on over a junction, where only the kind of street changes,
        and where an avenue splits in two."""
        out, at = set(), defaultdict(list)
        for k, ends in enumerate(self.ends):
            for i, (_, n) in enumerate(ends):
                at[n].append((k, i))
                if self.next[k][i]:
                    out.add(tuple(sorted([(k, i), self.next[k][i]])))
        for n, ends in at.items():
            if len(ends) == 2 and arms[n] == 2:
                out.add(tuple(sorted(ends)))
            for k, i in ends:
                if not self.one[self.first[k]] and self.name[self.first[k]]:
                    halves = [(m, j) for m, j in ends if self.one[self.first[m]] and self.name[self.first[m]] == self.name[self.first[k]]]
                    if len(halves) == 2:
                        out |= {tuple(sorted([(k, i), h])) for h in halves}
        return sorted(p for p in out if p[0][0] != p[1][0])

    def lanes(self, count, most=None):
        """Lanes of each stretch, both directions together. count: what the map has for each way, 0 if it has nothing.
        most: how many there is room for."""
        net, usual = self.net, {'primary': 2, 'secondary': 2}
        n = np.zeros(len(self.pieces), int)
        for k, own in enumerate(self.pieces):
            votes = defaultdict(float)
            for e in own:
                i = net.way[e]
                v = count[i] or (usual.get(net.streets[i]['tags']['highway'], 1) if self.one[i] else 2)
                votes[v] += self.long[e] * (ONE if v == 1 else 1)
            n[k] = max(votes, key=lambda v: (votes[v], v))
            if not self.one[self.first[k]]:
                n[k] = max(2, n[k])
        most = np.full(len(n), 99) if most is None else np.maximum(most, 1)
        n = np.minimum(n, most)
        for line in self.lines:
            runs = []   # lanes, metres, stretches
            for k in line:
                if not runs or runs[-1][0] != n[k]:
                    runs.append([int(n[k]), 0.0, []])
                runs[-1][1] += self.size[k] * (ONE if n[k] == 1 else 1); runs[-1][2].append(k)
            while len(runs) > 1:
                todo = []
                for i, (v, long, own) in enumerate(runs):
                    if long >= LONG:
                        continue
                    for j in (i - 1, i + 1):
                        if 0 <= j < len(runs) and runs[j][0] <= min(most[own]):
                            todo.append((long, abs(runs[j][0] - v), -runs[j][1], i, j))
                if not todo:
                    break
                *_, i, j = min(todo)
                runs[j][1] += runs[i][1]; runs[j][2] += runs[i][2]
                del runs[i]
                for i in range(len(runs) - 1, 0, -1):   # two that have the same number now
                    if runs[i][0] == runs[i - 1][0]:
                        runs[i - 1][1] += runs[i][1]; runs[i - 1][2] += runs[i][2]
                        del runs[i]
            for v, _, own in runs:
                n[own] = v
        return n

    def split(self, v):
        """The numbers of the places on each stretch."""
        order = np.argsort(v, kind='stable')
        cuts = np.flatnonzero(np.diff(v[order])) + 1
        return dict(zip(v[order][np.r_[0, cuts]].tolist(), np.split(order, cuts)))

    def which(self, half, n):
        """Which stretches are wide. half: at each place of the network, n: lanes of the stretches."""
        net = self.net
        kinds = np.array([w['tags']['highway'] in ('primary', 'secondary', 'tertiary') for w in net.streets])[self.first]
        wide = np.zeros(len(self.pieces), bool)
        for k, at in self.split(self.of[net.e]).items():
            wide[k] = net.held[self.first[k]] is None and (n[k] > 2 or kinds[k] and np.median(half[at]) >= WIDE)
        return wide

    def aim(self, half, n):
        """The half width that houses should make room for at every place, 0 on narrow streets."""
        of, wide, out = self.of[self.net.e], self.which(half, n), np.zeros(len(half))
        for k, at in self.split(of).items():
            if wide[k]:
                out[at] = np.quantile(half[at], PLENTY)
        return out

    def even(self, half, n):
        """One width for every wide stretch. half: what fits at each place, n: lanes of the stretches. Returns half
        widths at the places, which stretches are wide, and their half widths."""
        of, wide = self.of[self.net.e], self.which(half, n)
        own, width, out = self.split(of), np.full(len(wide), 99.0), half.copy()
        low = {k: TIGHT * float(np.median(half[own[k]])) for k in np.flatnonzero(wide).tolist()}
        for k, v in low.items():
            width[k] = half[own[k]][half[own[k]] >= v].min()
        for line in self.lines:   # stretches that are nearly as wide as the one before
            group = []
            for k in [*line, None]:
                if k is not None and self.net.held[self.first[k]] == 'bridge':
                    continue   # it gets the width of its street later
                if group and (k is None or not wide[k] or n[k] != n[group[0]] or np.ptp(width[[*group, k]]) > ALIKE):
                    width[group] = width[group].min()
                    group = []
                if k is not None and wide[k]:
                    group.append(k)
        for k, v in low.items():
            out[own[k]] = np.where(half[own[k]] >= v, width[k], np.minimum(half[own[k]], width[k]))
        return out, wide, width

    def axis(self, k, i, far=15.0):
        """The direction of a stretch at one of its ends."""
        line = self.net.at[self.nodes[k][::-1] if i else self.nodes[k]]
        r = line[0] - line
        r = r[min(int(np.argmax(np.hypot(*r.T) > far)) or len(r) - 1, len(r) - 1)]
        return r / max(float(np.hypot(*r)), 1e-9)

    def join(self, half, room, wide, held, taper):
        """Half widths at the points of every stretch, from those at the places (half) and what there is room for (room).
        They are the same where one street goes on as the next, and change slowly from there. A wide street keeps its
        width up to the junction, and the narrower one makes up the difference behind it. held: widths of tunnels and
        bridges, by stretch: the streets at their ends fit those."""
        net, first = self.net, np.cumsum([0] + [len(v) for v in self.nodes])
        def at_points(v):
            """The smallest value at the places beside each point of each stretch."""
            least = np.full(len(net.a), 99.0)
            np.minimum.at(least, net.e, v)
            return np.concatenate([np.minimum(np.r_[least[own[0]], least[own]], np.r_[least[own], least[own[-1]]]) for own in self.pieces])
        value, most, firm = at_points(half), at_points(room), np.zeros(first[-1], bool)
        for k, v in held.items():
            value[first[k]:first[k + 1]], firm[first[k]:first[k + 1]] = v, True
        fixed = value[firm]
        nodes = np.concatenate([np.array(v) for v in self.nodes])
        a = np.setdiff1d(np.arange(first[-1] - 1), first[1:-1] - 1)
        long = np.hypot(*(net.at[nodes[a + 1]] - net.at[nodes[a]]).T)
        end = lambda k, i: first[k + 1] - 1 if i else first[k]
        flared = [(p, q) for p, q in self.pairs if (wide[p[0]] or wide[q[0]]) and p[0] not in held and q[0] not in held]
        even = np.array([(end(*p), end(*q)) for p, q in self.pairs if (p, q) not in set(flared)])
        p, q = even.T
        for _ in range(300):
            was = value.copy()
            np.minimum.at(value, p, was[q]); np.minimum.at(value, q, was[p])
            np.minimum.at(value, a, was[a + 1] + long / taper); np.minimum.at(value, a + 1, was[a] + long / taper)
            value[firm] = fixed
            if (was - value).max() < .005:
                break
        was, step = value.copy(), long / FLARE
        where = {int(v): j for j, v in enumerate(a)}   # the piece after each point
        for p, q in flared:
            (k, i), (m, j) = (p, q) if was[end(*p)] < was[end(*q)] else (q, p)
            at, way, d, goal = end(k, i), -1 if i else 1, 0.0, was[end(m, j)]
            here, off = net.at[nodes[at]], 0.0
            axis = self.axis(m, j) if self.one[self.first[k]] and not self.one[self.first[m]] else np.zeros(2)
            while first[k] <= at < first[k + 1] and goal - d / FLARE - off > was[at]:
                value[at] = max(value[at], min(goal - d / FLARE - off, max(was[at], most[at])))
                if not first[k] <= at + way < first[k + 1]:
                    break
                piece, before, r = where[min(at, at + way)], off, net.at[nodes[at + way]] - here
                d, off = d + float(long[piece]), abs(float(r[0] * axis[1] - r[1] * axis[0]))   # one side of an avenue that splits gets away from its middle
                step[piece] = max(step[piece], long[piece] / FLARE + abs(off - before))
                at += way
        for _ in range(60):   # also where a house stands in the way of that
            had = value.copy()
            np.minimum.at(value, a, had[a + 1] + step); np.minimum.at(value, a + 1, had[a] + step)
            value = np.maximum(value, was)
            if (had - value).max() < .005:
                break
        out = {}
        for k, line in enumerate(self.nodes):
            for j, m in enumerate(line):
                out[k, m] = max(out.get((k, m), 0), float(value[first[k] + j]))
        return out

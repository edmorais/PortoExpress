/** Where something is on the screen. */
export interface Box { left: number; top: number; right: number; bottom: number }

/**
 * Which of some buttons comes next in a direction, for arrow keys and the d-pad: the nearest one on that side, and rather one straight
 * ahead than one off to the side. After the last one in a column comes the first again. -1: there is none.
 */
export function next(from: Box, all: readonly Box[], dx: number, dy: number): number {
  const mid = (b: Box) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2], [x, y] = mid(from), down = dy !== 0;
  let best = -1, least = Infinity, round = -1, farthest = Infinity;
  for (const [i, b] of all.entries()) {
    const [bx, by] = mid(b), ahead = (bx - x) * dx + (by - y) * dy;
    if (Math.abs(ahead) < 2) continue;
    // how far it is off to the side: nothing if a part of it is straight ahead
    const off = down ? Math.max(0, b.left - from.right, from.left - b.right) : Math.max(0, b.top - from.bottom, from.top - b.bottom), skew = down ? Math.abs(bx - x) : Math.abs(by - y);
    if (ahead > 0) {
      const gap = Math.max(0, down ? (dy > 0 ? b.top - from.bottom : from.top - b.bottom) : dx > 0 ? b.left - from.right : from.left - b.right), cost = gap + off * 1.5 + skew * 0.15;
      // to the side, only what is in the same row
      if (cost < least && (down || off === 0)) [best, least] = [i, cost];
    } else if (down && ahead + off * 0.5 < farthest) [round, farthest] = [i, ahead + off * 0.5];
  }
  return best < 0 ? round : best;
}

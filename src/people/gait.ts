/**
 * How people move their legs. A foot that is on the ground stays where it is while the body passes over it, and then swings
 * forward for the next step, so nobody slides. All of it is worked out for somebody of size 1, who is 1.7 m tall: small
 * people take shorter and quicker steps.
 */

/** Heights of the joints, and the length of the thigh and of the shin. */
export const HIP = 0.84, KNEE = 0.46, ANKLE = 0.08;
const BONE = HIP - KNEE;
/** How high the hips are on a chair. */
const SEAT = 0.53;
/** Where a shoe ends, before and behind the ankle. Forward is -z. */
export const TOE = -0.18, HEEL = 0.09;
/** Below this speed people take smaller steps instead of slower ones. The longest way a foot stays behind on the ground. */
const SLOW = 0.6, LONGEST = 0.89;

const clamp = (v: number) => Math.max(0, Math.min(1, v)), smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Metres that two steps take somebody forward. speed: metres per second. */
export function twoSteps(speed: number) {
  const v = Math.abs(speed);
  return v < SLOW ? (v / SLOW) * (0.62 + 0.5 * SLOW) : v < 2 ? 0.62 + 0.5 * v : 1.62 + 0.42 * (v - 2);
}

/** How far through two steps somebody is after a moment. size: 1 for 1.7 m. A negative speed is a step back. */
export function onward(stride: number, speed: number, size: number, dt: number) {
  const v = speed / size;
  if (Math.abs(v) < 0.02) return stride;
  const s = stride + (v * dt) / twoSteps(v);
  return s - Math.floor(s);
}

/** Where an ankle is, and how the foot is turned: heel up is positive. */
const foot = { z: 0, y: 0, turn: 0, down: false };

/** A foot whose sole would be at z if it were flat. It turns around its tip or its heel, so it never sinks into the ground. */
function put(z: number, turn: number, lift: number, down: boolean) {
  const about = turn > 0 ? TOE : HEEL, s = Math.sin(turn), c = Math.cos(turn);
  foot.z = z + about - about * c - ANKLE * s; foot.y = lift - about * s + ANKLE * c; foot.turn = turn; foot.down = down;
}

/** phase: 0 when this foot comes down, 1 when it does so again. */
function step(phase: number, v: number) {
  const run = smooth((v - 1.9) / 1.6), go = clamp(v / 1), way = twoSteps(v), long = Math.min(0.6 * way, LONGEST), stay = way ? long / way : 0.6;
  const front = mix(0.42, 0.34, run) * long, back = long - front, strike = mix(0.3, 0.08, run) * go, push = mix(0.62, 0.9, run) * go;
  if (phase < stay) {
    const p = phase / stay, turn = p < 0.18 ? -strike * (1 - p / 0.18) : p > 0.5 ? push * ((p - 0.5) / 0.5) ** 2 : 0;
    put(-front + phase * way, turn, 0, true);
    return;
  }
  // forward through the air, and already on the way back when it lands
  const s = (phase - stay) / (1 - stay), s2 = s * s, s3 = s2 * s, slope = Math.min(0.4, (1 - stay) * way);
  const z = (2 * s3 - 3 * s2 + 1) * back + (s3 - 2 * s2 + s) * slope - (3 * s2 - 2 * s3) * front + (s3 - s2) * slope;
  put(z, mix(push, -strike, smooth(s)), mix(0.045 * go, 0.3 * clamp(v / 5.5), run) * Math.sin(Math.PI * s ** 0.8), false);
}

/** How high the hips can be with this foot where it is. */
const reach = () => foot.y + Math.sqrt(Math.max(0, (2 * BONE * 0.997) ** 2 - foot.z * foot.z));

/**
 * The pose of the legs, for the graphics card. For each leg, left and then right: how far the thigh swings forward, the knee
 * bends, and the shoe turns, all in radians. In the fourth places: how much lower the hips are, and how far the left arm
 * swings forward (the right one swings back as much).
 */
export function pose(stride: number, speed: number, out: { [i: number]: number }, at = 0) {
  const v = Math.abs(speed);
  if (v < 0.02) { for (let i = 0; i < 8; i++) out[at + i] = 0; return; }
  const run = smooth((v - 1.9) / 1.6), turn = stride * 4 * Math.PI, way = twoSteps(v), stay = Math.min(0.6 * way, LONGEST) / way;
  // walking: highest when one leg stands straight. Running: lowest then, and highest in the air
  step(0, v);
  let hips = mix(Math.min(HIP, reach() - 0.004 + 0.016 * (1 - Math.cos(turn))), 0.785 - 0.03 * Math.cos(turn - 2 * Math.PI * stay), run);
  for (const half of [0, 0.5]) { step((stride + half) % 1, v); if (foot.down) hips = Math.min(hips, reach()); }
  for (const [i, half] of [0, 0.5].entries()) {
    step((stride + half) % 1, v);
    const down = hips - foot.y, far = Math.min(2 * BONE, Math.hypot(foot.z, down)), towards = Math.atan2(-foot.z, down), bend = Math.acos(far / (2 * BONE)), o = at + i * 4;
    out[o] = towards + bend; out[o + 1] = 2 * bend; out[o + 2] = -foot.turn - (towards - bend);
  }
  out[at + 3] = hips - HIP;
  out[at + 7] = -Math.min(0.85, 0.3 * v) * Math.cos(stride * 2 * Math.PI);
}

/** Bends the legs of a pose for somebody who has sat down this far, 0 to 1: thighs forward, shins straight down, and hips as low as a chair. */
export function seated(share: number, out: { [i: number]: number }, at = 0) {
  for (const o of [at, at + 4]) { out[o] = mix(out[o], 1.5, share); out[o + 1] = mix(out[o + 1], 1.5, share); out[o + 2] *= 1 - share; }
  out[at + 3] = mix(out[at + 3], SEAT - HIP, share);
}

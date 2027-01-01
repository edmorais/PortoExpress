/** Plays the game: the car, the other cars, crashes and the city around them. Works out loudness, pitch and direction 60 times a second. */
import { easyRpm, Gearbox } from './gearbox.ts';
import type { TuneName } from './music.ts';
import { BANDS, type Sample, type SoundName } from './recipes.ts';
import type { Make } from '../city/breakable.ts';
import type { Time } from '../city/day.ts';
import type { Bell, Surroundings } from './surroundings.ts';
import { PICKUP } from '../traffic/kinds.ts';

export type Struck = 'wall' | 'post' | 'car' | 'ground';
/** Another car, as far as one can hear it. */
export interface Other { x: number; z: number; vx: number; vz: number; speed: number; kind: number; paint: number; honk: number }
/** Somebody on foot. stride: how far the step has got, 0 to 1. */
export interface Walker { x: number; z: number; stride: number; speed: number; chatting: boolean; onRoad: boolean }
export interface Cry { x: number; z: number; high: boolean; pitch: number }
export interface Moment {
  /** The camera. rx, rz points to its right. inside: it sits in the car. */
  ear: { x: number; z: number; rx: number; rz: number; inside: boolean };
  car: { x: number; z: number; yaw: number; vx: number; vz: number; speed: number; vehicle: { pitch: number; diesel?: boolean } };
  throttle: number; brake: number; handbrake: boolean; horn: boolean;
  /** The hardest hit since the last time, in m/s, what it was, and whether the car touches something. */
  impact: number; struck: Struck; touching: boolean;
  /** What has just been knocked over. */
  broke: readonly Make[];
  others: readonly Other[];
  /** Trams nearby, and the bells that ring now. */
  trams: readonly { x: number; z: number; speed: number }[];
  rings: readonly { x: number; z: number; old: boolean }[];
  people: readonly Walker[];
  /** Those who cry out now. */
  cries: readonly Cry[];
  /** Birds that fly up now, and pigeons that coo. */
  birds: readonly { x: number; z: number; what: 'wings' | 'coo'; many: number }[];
  around: Surroundings;
  /** Rain and fog at this place, 0 to 1. */
  rain: number; fog: number;
  /** How much of each time of day there is, together 1. */
  mix: Record<Time, number>;
}

/** How loud everything is. Loops are equally loud before this, see recipes.ts. */
const LOUD = { engine: 0.3, squeal: 0.17, tyres: 0.12, wind: 0.13, rough: 0.3, scrape: 0.26, others: 0.42, roar: 0.3, horn: 0.2, sea: 0.34, river: 0.15, city: 0.13, crickets: 0.055, gull: 0.1, bird: 0.06, bell: 0.22, hit: 0.75, jingle: 0.42, crowd: 0.2, step: 0.075, cry: 0.34, music: 0.85, tram: 0.34, ding: 0.17, wings: 0.3, coo: 0.07, rain: 0.26, foghorn: 0.3 };
/** The jingles are in D and the music is in C, so together with it they play a whole tone lower. */
const IN_C = 2 ** (-2 / 12);
const VOICES = 6, HEARD = 75;

/** A setting that glides to its new value instead of jumping, which would click. */
class Knob {
  private last: number;
  private param: AudioParam;
  constructor(param: AudioParam, value = param.value) { this.param = param; this.last = param.value = value; }
  turn(value: number, now: number, seconds = 0.04) {
    if (Math.abs(value - this.last) < 0.0004 + Math.abs(this.last) * 0.004) return;
    this.last = value;
    this.param.setTargetAtTime(value, now, seconds);
  }
}
interface Loop { source: AudioBufferSourceNode; gain: Knob; rate: Knob; out: GainNode }
interface Voice { car: Other; engine: Loop; roar: Loop; air: Knob; pan: Knob; stop(now: number): void }
interface Horn { gain: GainNode; source: AudioBufferSourceNode; pan: Knob; loud: Knob }

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

export class Sound {
  readonly gearbox = new Gearbox();
  private ctx: BaseAudioContext;
  private buffers = new Map<string, AudioBuffer>();
  private random: () => number;
  private bells: Bell[];
  private volumeKnob: Knob;
  private worldKnob: Knob;
  private world: GainNode;
  private menu: GainNode;
  private musicOut: GainNode;
  private musicKnob: Knob;
  private wanted: TuneName | null = null;
  private playingNow: { name: TuneName; source: AudioBufferSourceNode; out: GainNode } | null = null;
  /** The car and everything on the road, which echo in a tunnel. */
  private road: GainNode;
  private echo: ConvolverNode;
  private echoIn: GainNode;
  private echoKnob: Knob;
  /** When the echo was last needed. It costs time, so it is only connected in tunnels. */
  private echoed = -9;
  private echoing = false;
  private carAir: Knob;
  private engineKnob: Knob;
  private pull: Loop[] = [];
  private roll: Loop[] = [];
  private loops: Record<'squeal' | 'tyres' | 'wind' | 'rough' | 'scrape' | 'diesel' | 'sea' | 'river' | 'city' | 'crickets' | 'rain', Loop>;
  private crowd: { loop: Loop; pan: Knob };
  private tram: { loop: Loop; pan: Knob };
  /** How far the steps nearby had got the last time. */
  private strides = new Map<Walker, number>();
  private cried = -9;
  private voices: Voice[] = [];
  private horns = new Map<object, Horn>();
  private lastHit = { at: -9, hard: 0 };
  private rub = 0;
  private toll: { bell: Bell; left: number; at: number } | null = null;
  private quietBells = 25;
  /** Seconds until the foghorn sounds again. */
  private quietHorn = 6;

  constructor(ctx: BaseAudioContext, samples: Map<SoundName | TuneName, Sample>, bells: Bell[], random: () => number = Math.random) {
    this.ctx = ctx; this.bells = bells; this.random = random;
    for (const [name, sample] of samples) this.keep(name, sample);
    // everything → volume → a limiter, so that a crash on top of a loud engine does not distort
    const limit = ctx.createDynamicsCompressor(), volume = ctx.createGain();
    limit.threshold.value = -12; limit.knee.value = 10; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.16;
    limit.connect(volume).connect(ctx.destination);
    this.volumeKnob = new Knob(volume.gain, 0);
    this.world = ctx.createGain(); this.world.connect(limit);
    this.worldKnob = new Knob(this.world.gain, 0);
    this.menu = ctx.createGain(); this.menu.connect(limit);
    this.musicOut = ctx.createGain(); this.musicOut.connect(volume); // it is even already, and a limiter would make it pump
    this.musicKnob = new Knob(this.musicOut.gain, 0);
    this.road = ctx.createGain(); this.road.connect(this.world);
    this.echo = ctx.createConvolver(); this.echo.buffer = this.tunnel(); this.echo.connect(this.world);
    this.echoIn = ctx.createGain();
    this.echoKnob = new Knob(this.echoIn.gain, 0);
    const carAir = ctx.createBiquadFilter(), own = ctx.createGain(); carAir.type = 'lowpass'; carAir.connect(own).connect(this.road);
    this.engineKnob = new Knob(own.gain, 1);
    this.carAir = new Knob(carAir.frequency, 9000);
    // the engine's loops start together and stay in step, whatever their speed
    const start = ctx.currentTime + 0.02;
    for (let i = 0; i < BANDS.length; i++) { this.pull.push(this.loop(`pull${i}` as SoundName, carAir, start)); this.roll.push(this.loop(`roll${i}` as SoundName, carAir, start)); }
    const near = (name: SoundName) => this.loop(name, this.road, start, random()), far = (name: SoundName) => this.loop(name, this.world, start, random());
    this.loops = { squeal: near('squeal'), tyres: near('tyres'), wind: near('wind'), rough: near('rough'), scrape: near('scrape'), diesel: this.loop('diesel', carAir, start), sea: far('sea'), river: far('river'), city: far('city'), crickets: far('crickets'), rain: far('rain') };
    const placed = (name: SoundName) => { const side = ctx.createStereoPanner(); side.connect(this.road); return { loop: this.loop(name, side, start, random()), pan: new Knob(side.pan, 0) }; };
    this.crowd = placed('crowd'); this.tram = placed('rails');
  }

  private keep(name: string, { rate, channels }: Sample) {
    const b = this.ctx.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    this.buffers.set(name, b);
  }
  /** Something that was not ready at the start: the music. */
  add(name: SoundName | TuneName, sample: Sample) { this.keep(name, sample); this.tune = this.wanted; }

  /** How loud the music is, 0 to 1. */
  set music(v: number) { this.musicKnob.turn(v * LOUD.music, this.ctx.currentTime, 0.05); }
  /** The piece to play, from its beginning. What played before fades away first. */
  set tune(name: TuneName | null) {
    this.wanted = name;
    const before = this.playingNow, { ctx } = this;
    if (before?.name === name) return;
    if (before) { before.out.gain.setTargetAtTime(0, ctx.currentTime, 0.14); before.source.stop(ctx.currentTime + 1); this.playingNow = null; }
    if (!name || !this.buffers.has(name)) return;
    const source = this.source(name, true), out = ctx.createGain();
    source.connect(out).connect(this.musicOut);
    source.start(ctx.currentTime + (before ? 0.4 : 0.05));
    this.playingNow = { name, source, out };
  }

  /** 0 to 1. */
  set volume(v: number) { this.volumeKnob.turn(v, this.ctx.currentTime, 0.03); }
  /** How loud the player's own engine is, 0 to 1. */
  set engine(v: number) { this.engineKnob.turn(v, this.ctx.currentTime, 0.03); }
  /** Silences the city, but not the menus. */
  set playing(on: boolean) { this.worldKnob.turn(on ? 1 : 0, this.ctx.currentTime, on ? 0.15 : 0.06); if (!on) for (const [who, h] of this.horns) this.hush(who, h); }

  /** A short piece of music or a signal. */
  jingle(name: SoundName) { this.once(name, this.menu, LOUD.jingle, 0, this.playingNow ? IN_C : 1); }

  update(dt: number, m: Moment) {
    const now = this.ctx.currentTime, { around, ear } = m, v = Math.abs(m.car.speed), day = 1 - m.mix.night, by = (t: Record<Time, number>) => t.morning * m.mix.morning + t.noon * m.mix.noon + t.dusk * m.mix.dusk + t.night * m.mix.night;
    // the engine
    const g = this.gearbox;
    g.update(dt, m.car.speed, m.throttle, m.brake);
    const revs = clamp((g.rpm - 850) / 5000), strength = LOUD.engine * (0.17 + 0.62 * g.load + 0.45 * revs) * (ear.inside ? 1.15 : 1);
    const { pitch, diesel } = m.car.vehicle;
    let k = 0;
    while (k < BANDS.length - 2 && g.rpm > BANDS[k + 1]) k++;
    const mix = clamp(Math.log(g.rpm / BANDS[k]) / Math.log(BANDS[k + 1] / BANDS[k]));
    BANDS.forEach((rpm, i) => {
      const share = i === k ? Math.cos((mix * Math.PI) / 2) : i === k + 1 ? Math.sin((mix * Math.PI) / 2) : 0;
      for (const [l, part] of [[this.pull[i], Math.sqrt(g.load)], [this.roll[i], Math.sqrt(1 - g.load)]] as const) { l.gain.turn(share * part * strength * (diesel ? 0.72 : 1), now, 0.03); l.rate.turn((g.rpm / rpm) * pitch, now, 0.03); }
    });
    // vans knock, most of all when they stand and when they pull away
    this.loops.diesel.gain.turn(diesel ? strength * (0.85 - 0.35 * revs) : 0, now, 0.03); this.loops.diesel.rate.turn((g.rpm / 1700) * pitch, now, 0.03);
    this.carAir.turn(ear.inside ? 2400 : 9000, now);

    // the road
    const sin = Math.sin(m.car.yaw), cos = Math.cos(m.car.yaw), slip = Math.abs(m.car.vx * cos - m.car.vz * sin), grip = 1 - around.rough;
    const skid = Math.max(clamp((slip - 1.3) / 4), m.brake > 0.7 && m.car.speed > 6 ? clamp((v - 6) / 20) * 0.55 : 0, m.handbrake && v > 3 ? clamp(v / 14) * 0.6 : 0) * grip * (1 - 0.55 * m.rain), L = this.loops; // wet tyres slide without a sound
    L.squeal.gain.turn(LOUD.squeal * skid, now, skid > 0.05 ? 0.03 : 0.09); L.squeal.rate.turn(0.86 + 0.22 * clamp(v / 25) + 0.08 * skid, now);
    L.tyres.gain.turn(LOUD.tyres * grip * clamp(v / 26) ** 1.2 * (1 + 1.1 * m.rain), now); L.tyres.rate.turn((0.7 + 0.6 * clamp(v / 40)) * (1 + 0.75 * m.rain), now);
    L.rough.gain.turn(LOUD.rough * around.rough * clamp(v / 12), now); L.rough.rate.turn(0.55 + 0.8 * clamp(v / 18), now);
    L.wind.gain.turn(LOUD.wind * clamp((v - 9) / 30) ** 1.6 * (ear.inside ? 0.7 : 1), now, 0.1); L.wind.rate.turn(0.8 + 0.5 * clamp(v / 40), now);

    // crashes, and rubbing along a wall
    this.rub += ((m.touching && v > 1 ? clamp(v / 9) : 0) - this.rub) * (1 - Math.exp(-dt / 0.06));
    L.scrape.gain.turn(LOUD.scrape * this.rub, now); L.scrape.rate.turn(0.75 + 0.5 * clamp(v / 20), now);
    const heavy = (make: Make) => make === 'lamp' || make === 'sign', light = m.broke.filter((make) => !heavy(make));
    if (light.length) { // all the furniture at once: the more of it, the louder
      const cart = light.includes('cart'), loud = LOUD.hit * (cart ? 0.85 : Math.min(0.8, 0.34 + 0.12 * light.length));
      this.once('clatter', this.road, loud, 0, 0.88 + 0.28 * this.random());
      if (cart) this.once('crash', this.road, loud * 0.75, 0, 1.2);
      else if (light.includes('table') || light.includes('barrier')) this.once('thud', this.road, loud * 0.6, 0, 1.25);
      this.once('clatter', this.road, loud * 0.45, 0, 1.15 + 0.3 * this.random(), 0.4 + 0.25 * this.random()); // it comes down again
      this.lastHit = { at: now, hard: Math.max(m.impact, 4) };
    }
    for (const make of m.broke) {
      if (!heavy(make)) continue;
      const small = make === 'sign', rate = (small ? 1.55 : 0.95) + 0.12 * this.random(), loud = LOUD.hit * (small ? 0.55 : 0.85);
      this.once('clang', this.road, loud, 0, rate);
      this.once(small ? 'bump' : 'crash', this.road, loud * 0.7, 0, small ? 1.3 : 1.12);
      this.once('clang', this.road, loud * 0.4, 0, rate * 1.2, 0.55 + 0.3 * this.random()); // it comes down again
      this.lastHit = { at: now, hard: Math.max(m.impact, 5) };
    }
    if (m.impact > 1.2 && (now - this.lastHit.at > 0.3 || m.impact > this.lastHit.hard * 1.5)) {
      this.lastHit = { at: now, hard: m.impact };
      const loud = LOUD.hit * clamp(0.18 + m.impact / 13), rate = 0.92 + 0.16 * this.random();
      if (m.struck === 'post' && m.impact > 2) this.once('clang', this.road, loud * 0.9, 0, rate);
      if (m.struck !== 'post' || m.impact > 6) this.once(m.struck === 'ground' || m.impact < 3.5 ? 'thud' : m.impact < 9 ? 'bump' : 'crash', this.road, loud, 0, rate);
    }

    this.traffic(m, now);
    this.rails(m, now);
    this.walkers(m, now);
    this.honk(m.car, m.horn, m.car.vehicle.diesel ? 'hornLow' : 'horn', 1, 0, now);

    // the city
    const out = 1 - around.tunnel, dry = 1 - 0.85 * m.rain, hour = by({ morning: 0.8, noon: 1, dusk: 1, night: 0.6 });
    L.sea.gain.turn(LOUD.sea * around.sea * out, now, 0.8); L.river.gain.turn(LOUD.river * around.river * out, now, 0.8);
    L.city.gain.turn(LOUD.city * (0.35 + 0.65 * around.town) * hour * out, now, 0.6);
    L.crickets.gain.turn(LOUD.crickets * by({ morning: 0, noon: 0, dusk: 0.35, night: 1 }) * clamp(around.green * 1.4) * out * dry, now, 0.8);
    L.rain.gain.turn(LOUD.rain * m.rain * out * (ear.inside ? 1.15 : 1), now, 0.25); L.rain.rate.turn(ear.inside ? 0.72 : 1, now);
    this.warn(dt, m, out);
    if (out && this.random() < dt * day * dry * (0.09 * around.sea + 0.07 * around.river + 0.012)) this.once(`gull${Math.floor(this.random() * 3)}` as SoundName, this.world, LOUD.gull * (0.25 + 0.75 * this.random() ** 2), this.random() * 1.6 - 0.8, 0.88 + 0.24 * this.random());
    if (out && this.random() < dt * dry * around.green * by({ morning: 0.6, noon: 0.3, dusk: 0.35, night: 0 })) this.once(`bird${Math.floor(this.random() * 4)}` as SoundName, this.world, LOUD.bird * (0.2 + 0.8 * this.random() ** 2), this.random() * 1.8 - 0.9, 0.9 + 0.2 * this.random());
    for (const b of m.birds) {
      const dx = b.x - ear.x, dz = b.z - ear.z, d = Math.hypot(dx, dz) || 1, wing = b.what === 'wings';
      this.once(`${b.what}${Math.floor(this.random() * 2)}` as SoundName, this.road, (wing ? LOUD.wings * Math.min(1, 0.35 + 0.09 * b.many) : LOUD.coo) / (1 + (d / 13) ** 1.6), this.side(ear, dx, dz, d), 0.92 + 0.16 * this.random());
    }
    this.ringBells(dt, m, now, out);
    // in a tunnel the road echoes
    if (around.tunnel) {
      this.echoed = now;
      if (!this.echoing) { this.road.connect(this.echoIn).connect(this.echo); this.echoing = true; }
    } else if (this.echoing && now - this.echoed > 3) { this.road.disconnect(this.echoIn); this.echoIn.disconnect(); this.echoing = false; }
    this.echoKnob.turn(around.tunnel * 0.5, now, 0.12);
  }

  /** The nearest cars that move or stand with their engine running. */
  private traffic(m: Moment, now: number) {
    const { ear } = m, far = (c: Other) => Math.hypot(c.x - ear.x, c.z - ear.z);
    const near = m.others.map((c) => ({ c, d: far(c) })).filter((o) => o.d < HEARD).sort((a, b) => a.d - b.d);
    // a voice keeps its car until others are clearly closer
    const keep = new Set(near.slice(0, VOICES + 2).map((o) => o.c));
    this.voices = this.voices.filter((v) => keep.has(v.car) || (v.stop(now), false));
    for (const { c } of near.slice(0, VOICES)) if (this.voices.length < VOICES && !this.voices.some((v) => v.car === c)) this.voices.push(this.voice(c, now));
    for (const v of this.voices) {
      const { car: c } = v, dx = c.x - ear.x, dz = c.z - ear.z, d = Math.hypot(dx, dz) || 1, close = 1 / (1 + (d / 6.5) ** 1.7) * clamp((HEARD - d) / 15);
      // higher while it comes, lower once it has passed
      const away = ((c.vx - m.car.vx) * dx + (c.vz - m.car.vz) * dz) / d, shift = clamp(1 - (away * 1.3) / 343, 0.8, 1.2), diesel = c.kind >= PICKUP;
      v.engine.gain.turn(LOUD.others * close * (0.3 + 0.7 * clamp(c.speed / 12)), now, 0.06);
      v.engine.rate.turn((easyRpm(c.speed) / (diesel ? 1700 : 1900)) * (diesel ? 0.85 : 1) * (0.94 + (c.paint % 5) * 0.03) * shift, now, 0.09);
      v.roar.gain.turn(LOUD.roar * close * clamp(c.speed / 16) ** 1.3, now, 0.06); v.roar.rate.turn((0.8 + 0.4 * clamp(c.speed / 25)) * shift, now, 0.09);
      v.air.turn(11000 / (1 + d / 14), now); v.pan.turn(this.side(ear, dx, dz, d), now);
    }
    for (const c of m.others) if (c.honk > 0 || this.horns.has(c)) {
      const dx = c.x - ear.x, dz = c.z - ear.z, d = Math.hypot(dx, dz) || 1;
      this.honk(c, c.honk > 0 && d < 120, c.kind >= PICKUP ? 'hornLow' : c.paint % 2 ? 'hornHigh' : 'horn', 1 / (1 + (d / 14) ** 1.6), this.side(ear, dx, dz, d), now);
    }
    // cars that are gone
    for (const [who, h] of this.horns) if (who !== m.car && !m.others.includes(who as Other)) this.hush(who, h);
  }

  /** Trams rumble past, and ring their bells: twice in a row. */
  private rails(m: Moment, now: number) {
    const { ear } = m;
    let loud = 0, lean = 0, fast = 0;
    for (const t of m.trams) {
      const dx = t.x - ear.x, dz = t.z - ear.z, d = Math.hypot(dx, dz) || 1, close = clamp((110 - d) / 30) * clamp(t.speed / 9) ** 0.8 / (1 + (d / 11) ** 1.6);
      loud += close; lean += close * this.side(ear, dx, dz, d); fast += close * t.speed;
    }
    this.tram.loop.gain.turn(LOUD.tram * Math.min(1, loud), now, 0.08);
    if (loud) { this.tram.pan.turn(lean / loud, now, 0.08); this.tram.loop.rate.turn(0.6 + 0.045 * (fast / loud), now, 0.1); }
    for (const r of m.rings) {
      const dx = r.x - ear.x, dz = r.z - ear.z, d = Math.hypot(dx, dz) || 1;
      if (d < 160) for (const later of [0, 0.24]) this.once('bell', this.road, LOUD.ding / (1 + (d / 24) ** 1.5), this.side(ear, dx, dz, d), r.old ? 3.7 : 4.6, later);
    }
  }

  /** People talk, walk, and cry out when they have to jump. */
  private walkers(m: Moment, now: number) {
    const { ear } = m, steps = new Map<Walker, number>();
    let talk = 0, lean = 0, near = 0;
    for (const p of m.people) {
      const dx = p.x - ear.x, dz = p.z - ear.z, d = Math.hypot(dx, dz);
      if (d > 45) continue;
      const close = (p.chatting ? 1 : 0.22) / (1 + (d / 7) ** 2), side = this.side(ear, dx, dz, d || 1);
      talk += close; lean += close * side;
      if (d > 16 || p.speed < 0.4) continue;
      steps.set(p, p.stride);
      const was = this.strides.get(p);
      if (was !== undefined && Math.floor(was * 2) !== Math.floor(p.stride * 2) && near++ < 3) this.once(`step${Math.floor(this.random() * 3)}` as SoundName, this.road, (LOUD.step * Math.min(1.8, 0.6 + 0.3 * p.speed)) / (1 + (d / 5) ** 1.8), side, 0.88 + 0.24 * this.random());
    }
    this.strides = steps;
    this.crowd.loop.gain.turn(LOUD.crowd * Math.min(1, talk * 0.55) * (ear.inside ? 0.6 : 1), now, 0.3);
    this.crowd.pan.turn(talk ? (lean / talk) * 0.7 : 0, now, 0.3);
    for (const c of m.cries) {
      if (now - this.cried < 0.11) break;
      this.cried = now;
      const dx = c.x - ear.x, dz = c.z - ear.z, d = Math.hypot(dx, dz) || 1;
      this.once(`${c.high ? 'woman' : 'man'}${Math.floor(this.random() * 4)}` as SoundName, this.road, LOUD.cry / (1 + (d / 14) ** 1.6), this.side(ear, dx, dz, d), c.pitch * (0.93 + 0.14 * this.random()));
    }
  }

  private side(ear: Moment['ear'], dx: number, dz: number, d: number) { return clamp((dx * ear.rx + dz * ear.rz) / Math.max(d, 4), -1, 1) * 0.85; }

  private honk(who: object, on: boolean, name: SoundName, loud: number, side: number, now: number) {
    const h = this.horns.get(who);
    if (!on) { if (h) this.hush(who, h); return; }
    if (h) { h.loud.turn(loud * LOUD.horn, now); h.pan.turn(side, now); return; }
    const source = this.source(name, true), gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner(), knob = new Knob(gain.gain, 0);
    source.connect(gain).connect(pan).connect(this.road);
    knob.turn(loud * LOUD.horn, now, 0.012);
    source.start(now);
    this.horns.set(who, { source, gain, loud: knob, pan: new Knob(pan.pan, side) });
  }
  private hush(who: object, h: Horn) { h.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025); h.source.stop(this.ctx.currentTime + 0.25); this.horns.delete(who); }

  /** In fog a horn sounds at the mouth of the river, twice in a row. Far from the water it is only just there. */
  private warn(dt: number, m: Moment, out: number) {
    if (!m.fog || (this.quietHorn -= dt) > 0) return;
    this.quietHorn = 38 + 22 * this.random();
    const loud = LOUD.foghorn * out * (0.12 + 0.88 * Math.max(m.around.sea, 0.6 * m.around.river)) * (0.35 + 0.65 * m.fog), side = -0.6 * m.ear.rx; // it is in the west
    for (const later of [0, 5.2]) this.once('foghorn', this.world, loud, side, 1, later);
  }

  /** Now and then a church nearby rings a few times. */
  private ringBells(dt: number, m: Moment, now: number, out: number) {
    const far = (b: Bell) => Math.hypot(b.x - m.ear.x, b.z - m.ear.z);
    this.quietBells -= dt;
    if (!this.toll && this.quietBells < 0 && m.mix.night < 0.7) {
      const bell = this.bells.filter((b) => far(b) < 420).sort((a, b) => far(a) - far(b))[0];
      if (bell) { this.toll = { bell, left: 3 + Math.floor(this.random() * 5), at: now }; this.quietBells = 80 + 90 * this.random(); }
    }
    const t = this.toll;
    if (!t || now < t.at) return;
    const { bell } = t, d = far(bell), dx = bell.x - m.ear.x, dz = bell.z - m.ear.z;
    if (d < 600) this.once('bell', this.world, (LOUD.bell * out) / (1 + (d / 130) ** 1.5), this.side(m.ear, dx, dz, d) * 0.7, bell.pitch);
    t.at = now + 2.3 / bell.pitch;
    if (--t.left <= 0) this.toll = null;
  }

  private source(name: SoundName | TuneName, loop = false) { const s = this.ctx.createBufferSource(); s.buffer = this.buffers.get(name)!; s.loop = loop; return s; }

  /** Plays something once, at once or some seconds later. */
  private once(name: SoundName, to: AudioNode, loud: number, side = 0, rate = 1, later = 0) {
    if (loud < 0.002) return;
    const s = this.source(name), g = this.ctx.createGain();
    s.playbackRate.value = rate; g.gain.value = loud;
    s.connect(g);
    if (side) { const p = this.ctx.createStereoPanner(); p.pan.value = side; g.connect(p).connect(to); } else g.connect(to);
    s.start(later ? this.ctx.currentTime + later : 0);
  }

  private loop(name: SoundName, to: AudioNode, start: number, from = 0): Loop {
    const source = this.source(name, true), out = this.ctx.createGain();
    source.connect(out).connect(to);
    source.start(start, from * source.buffer!.duration);
    return { source, out, gain: new Knob(out.gain, 0), rate: new Knob(source.playbackRate, 1) };
  }

  private voice(car: Other, now: number): Voice {
    const { ctx } = this, air = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), start = now;
    air.type = 'lowpass'; air.connect(pan).connect(this.road);
    const engine = this.loop(car.kind >= PICKUP ? 'diesel' : 'petrol', air, start, this.random()), roar = this.loop('tyres', air, start, this.random());
    return { car, engine, roar, air: new Knob(air.frequency, 3000), pan: new Knob(pan.pan, 0), stop: (t) => { for (const l of [engine, roar]) { l.out.gain.setTargetAtTime(0, t, 0.05); l.source.stop(t + 0.4); } } };
  }

  /** What comes back from the walls of a tunnel after a clap. */
  private tunnel(): AudioBuffer {
    const { sampleRate: rate } = this.ctx, n = Math.round(rate * 1.5), b = this.ctx.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = Math.round(0.012 * rate), low = 0; i < n; i++) { const t = i / rate, open = 0.12 + 0.5 * Math.exp(-t / 0.25); low += open * (this.random() * 2 - 1 - low); d[i] = low * Math.exp(-t / 0.33); }
    }
    return b;
  }
}

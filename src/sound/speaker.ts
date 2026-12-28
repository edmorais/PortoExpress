/** Turns the sound on as soon as the browser allows it: only after a key, a click or a button. */
import type { Made } from './factory.ts';
import type { TuneName } from './music.ts';
import type { Sample, SoundName } from './recipes.ts';
import { Sound, type Moment } from './sound.ts';
import type { Bell } from './surroundings.ts';

/** What there is to choose from in the settings. The names are in src/text. */
export const VOLUMES = [0, 0.3, 0.65, 1];
export const NORMAL = 2;
/** The same for the engine of the player's own car, compared with everything else. */
export const ENGINES = [0, 0.4, 1];
export const FULL = 2;
/** And for the music of the title screen and the garage. FULL here too, unless the player chose something else. */
export const MUSICS = [0, 0.45, 1];

export class Speaker {
  private ctx?: AudioContext;
  private sound?: Sound;
  private samples = new Map<Made['name'], Sample>();
  private making = false;
  private ready = false;
  private bells: Bell[] = [];
  private on = false;
  private tune: TuneName | null = null;
  /** One of VOLUMES. */
  level: number;
  /** One of ENGINES. */
  engine: number;
  /** One of MUSICS. */
  music: number;

  constructor(level: number, engine: number, music: number) {
    this.level = VOLUMES[level] === undefined ? NORMAL : level;
    this.engine = ENGINES[engine] === undefined ? FULL : engine;
    this.music = MUSICS[music] === undefined ? FULL : music;
    if (this.level) this.make();
    for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, () => this.wake(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx?.suspend(); else if (this.ctx) this.wake(); });
  }

  /** Works out all the sounds, about a second's work, while the city loads. The music follows some seconds later. */
  private make() {
    if (this.making) return;
    this.making = true;
    const factory = new Worker(new URL('./factory.ts', import.meta.url), { type: 'module' });
    factory.onmessage = ({ data }: MessageEvent<Made | 'sounds' | 'music'>) => {
      if (data === 'music') factory.terminate();
      else if (data === 'sounds') { this.ready = true; this.open(); }
      else if (this.sound) this.sound.add(data.name, data.sample);
      else this.samples.set(data.name, data.sample);
    };
    factory.onerror = (e) => console.warn('The game stays silent:', e.message);
  }

  /** Where the bells are. */
  place(bells: Bell[]) { this.bells.push(...bells); }

  /** Allowed only while the player presses something, so it is tried again every time. */
  private wake() {
    if (!this.level) return;
    this.make();
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.open();
  }

  private open() {
    if (this.sound || !this.ctx || !this.ready) return;
    this.sound = new Sound(this.ctx, this.samples, this.bells);
    this.samples.clear();
    this.sound.volume = VOLUMES[this.level];
    this.sound.engine = ENGINES[this.engine];
    this.sound.playing = this.on;
    this.sound.music = MUSICS[this.music];
    this.sound.tune = this.tune;
  }

  /** level: one of VOLUMES. A short jingle lets the player hear how loud it is, unless there is music. */
  setVolume(level: number) {
    this.level = level;
    if (this.level) this.wake();
    if (this.sound) this.sound.volume = VOLUMES[this.level];
    if (!this.level) setTimeout(() => { if (!this.level) this.ctx?.suspend(); }, 200);
    else if (!this.tune || !this.music) this.jingle('collected');
  }

  /** engine: one of ENGINES. */
  setEngine(engine: number) { this.engine = engine; if (this.sound) this.sound.engine = ENGINES[engine]; }

  /** music: one of MUSICS. */
  setMusic(music: number) { this.music = music; if (this.sound) this.sound.music = MUSICS[music]; }

  /** The music to play, or null for none. Some browsers let it begin before the player has pressed anything. */
  play(tune: TuneName | null) {
    this.tune = tune;
    if (this.sound) this.sound.tune = tune;
    if (tune && !document.hidden) this.wake();
  }

  /** false while a menu is open or the city loads. */
  set playing(on: boolean) { if (on !== this.on) { this.on = on; if (this.sound) this.sound.playing = on; } }
  jingle(name: SoundName) { if (this.level && this.ctx?.state === 'running') this.sound?.jingle(name); }
  update(dt: number, moment: () => Moment) { if (this.level && this.sound && this.ctx!.state === 'running') this.sound.update(dt, moment()); }
}

import type { Controls } from './car/physics.ts';

export type Action = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake' | 'camera' | 'map' | 'reset' | 'pause' | 'stats' | 'time' | 'back' | 'horn' | 'next' | 'one' | 'two' | 'three' | 'four' | 'five' | 'six';
export type Device = 'keyboard' | 'gamepad';

// One table per device, so remapping is easy to add.
const KEYS: Record<Action, string[]> = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], camera: ['KeyC'], map: ['KeyM'], reset: ['KeyR'], pause: ['Escape', 'KeyP'], stats: ['KeyF'], time: ['KeyT'], back: [], horn: ['KeyH'],
  next: ['KeyE'], one: ['Digit1', 'Numpad1'], two: ['Digit2', 'Numpad2'], three: ['Digit3', 'Numpad3'], four: ['Digit4', 'Numpad4'], five: ['Digit5', 'Numpad5'], six: ['Digit6', 'Numpad6'],
};
const PAD: Record<Action, number[]> = {
  throttle: [7], brake: [6], left: [14], right: [15], handbrake: [0, 5], camera: [3], map: [2], reset: [8], pause: [9], stats: [], time: [], back: [1], horn: [10], next: [4], one: [], two: [], three: [], four: [], five: [], six: [],
};
const ACTIONS = Object.keys(KEYS) as Action[];

export class Input {
  readonly controls: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  /** Actions that started this frame. */
  readonly pressed = new Set<Action>();
  look = 0;
  /** Held down. */
  horn = false;
  /** One step in a menu this frame, from the arrow keys, the stick or the d-pad: right and down are 1. */
  readonly step = { x: 0, y: 0 };
  confirm = false;
  device: Device = 'keyboard';
  onDevice: (device: Device) => void = () => {};
  private held = new Set<string>();
  private edges = new Set<string>();
  private padBefore: boolean[] = [];
  private stepBefore = '';

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const inMenu = document.querySelector('dialog[open]');
      // in a menu, Escape would also close the dialog by itself and the game would reopen it
      // a key still held from driving must not press the button of a dialog that has just opened
      if (inMenu ? e.code === 'Escape' || e.code.startsWith('Arrow') || e.repeat : e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.edges.add(e.code);
      this.held.add(e.code);
      this.use('keyboard');
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('gamepadconnected', () => this.use('gamepad'));
  }

  clear() { this.held.clear(); this.edges.clear(); }

  private use(device: Device) {
    if (device === this.device) return;
    this.device = device;
    this.onDevice(device);
  }

  /** Call once per frame, before anything reads the controls. */
  update() {
    const key = (a: Action) => (KEYS[a].some((k) => this.held.has(k)) ? 1 : 0);
    const c = this.controls;
    c.throttle = key('throttle'); c.brake = key('brake');
    c.steer = key('right') - key('left'); c.handbrake = !!key('handbrake');
    this.horn = !!key('horn');
    this.look = 0; this.confirm = false;
    this.pressed.clear();
    for (const a of ACTIONS) if (KEYS[a].some((k) => this.edges.has(k))) this.pressed.add(a);
    const arrow = (code: string) => (this.edges.has(`Arrow${code}`) ? 1 : 0);
    this.step.x = arrow('Right') - arrow('Left'); this.step.y = arrow('Down') - arrow('Up');
    this.edges.clear();

    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) { this.padBefore = []; return; }
    const value = (a: Action) => Math.max(0, ...PAD[a].map((i) => pad.buttons[i]?.value ?? 0));
    const down = pad.buttons.map((b) => b.pressed);
    const stick = deadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.15);
    const steer = stick.x || value('right') - value('left');
    if (down.some(Boolean) || steer) this.use('gamepad');
    if (steer) c.steer = Math.sign(steer) * Math.abs(steer) ** 1.4; // finer control near the centre
    const go = value('throttle'), stop = value('brake');
    if (go > 0.05) c.throttle = go;
    if (stop > 0.05) c.brake = stop;
    if (value('handbrake') > 0.5) c.handbrake = true;
    if (value('horn') > 0.5) this.horn = true;
    this.look = deadzone(pad.axes[2] ?? 0, 0, 0.2).x;
    for (const a of ACTIONS) if (PAD[a].some((i) => down[i] && !this.padBefore[i])) this.pressed.add(a);
    this.confirm = down[0] && !this.padBefore[0];
    const y = down[13] || stick.y > 0.6 ? 1 : down[12] || stick.y < -0.6 ? -1 : 0, x = y ? 0 : down[15] || stick.x > 0.6 ? 1 : down[14] || stick.x < -0.6 ? -1 : 0;
    if ((x || y) && `${x} ${y}` !== this.stepBefore) Object.assign(this.step, { x, y });
    this.stepBefore = `${x} ${y}`;
    this.padBefore = down;
  }

  rumble(strength: number) {
    if (this.device !== 'gamepad') return;
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    pad?.vibrationActuator?.playEffect('dual-rumble', { duration: 180, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength) }).catch(() => {});
  }
}

function deadzone(x: number, y: number, dead: number) {
  const m = Math.hypot(x, y);
  if (m < dead) return { x: 0, y: 0 };
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return { x: x * k, y: y * k };
}

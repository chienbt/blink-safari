// Replay signal for development and for people without a camera. The timings are
// scripted, not recorded. They go through the SDK's own packet format, so the reading code is the same.
import { Emitter } from './emitter.js';
import { readPacket } from './packets.js';

const HAPPY = 5, NEUTRAL = 6;

export class ReplaySource extends Emitter {
  #deps; #on = false; #cue = 'none'; #from = 0;

  constructor(deps) { super(); this.#deps = deps; }
  get kind() { return 'replay'; }

  async start() { this.#on = true; this.#from = this.#deps.now(); this.emit('status', 'running'); }
  async stop() { this.#on = false; }
  cue(name) { this.#cue = name; this.#from = this.#deps.now(); }

  packet(closed, smile, ms) {
    const { Metrics } = this.#deps.codec;
    const timestamp = Math.round(ms) * 1000;
    return Metrics.encode(Metrics.create({ face: {
      blinking: [{ detected: closed, stable: true, timestamp }],
      expression: [{ timestamp, scores: [
        { type: HAPPY, confidence: smile ? 0.9 : 0.1 }, { type: NEUTRAL, confidence: smile ? 0.1 : 0.9 }] }],
    } })).finish();
  }

  // Called about thirty times a second, like a camera frame.
  step() {
    if (!this.#on) return;
    const now = this.#deps.now(), t = now - this.#from;
    const inside = (list) => (list ?? []).some(([at, ms]) => t >= at && t < at + ms);
    const { script, codec } = this.#deps;
    const bytes = this.packet(inside(script[this.#cue]), inside(script[this.#cue + 'Smiles']), now);
    const { samples, smile } = readPacket(codec.decodeMetrics(bytes));
    this.emit('smile', smile);
    this.emit('samples', samples);
  }
}

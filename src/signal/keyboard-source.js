// Keyboard fallback: the space bar stands in for the eyes. Marked as such on screen.
import { Emitter } from './emitter.js';

export class KeyboardSource extends Emitter {
  #now; #on = false; #down = false; #tapped = false;

  constructor({ now }) { super(); this.#now = now; }
  get kind() { return 'keyboard'; }

  async start() { this.#on = true; this.emit('status', 'running'); }
  async stop() { this.#on = false; this.#down = false; this.#tapped = false; }
  cue() {}
  press() { this.#down = true; this.#tapped = true; }
  release() { this.#down = false; }

  step() {
    if (!this.#on) return;
    const closed = this.#down || this.#tapped;   // a tap shorter than one step still counts
    this.#tapped = false;
    this.emit('samples', [{ closed, ts: this.#now() }]);
  }
}

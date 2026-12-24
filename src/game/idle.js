// Turns the camera off when nobody is playing.
export class IdleTimer {
  #limit; #last = null;
  constructor(limitMs) { this.#limit = limitMs; }
  arm(now) { this.#last = now; }
  touch(now) { if (this.#last !== null) this.#last = now; }
  disarm() { this.#last = null; }
  due(now) {
    if (this.#last === null || now - this.#last < this.#limit) return false;
    this.#last = null;
    return true;
  }
}

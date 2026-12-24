// The camera path asks this gate first. Consent lasts until the camera is turned off
// and is never written to disk.
export class ConsentGate {
  #given = false;
  get given() { return this.#given; }
  grant() { this.#given = true; }
  revoke() { this.#given = false; }
  require() { if (!this.#given) throw new Error('No camera consent has been given'); }
}

export class Emitter {
  #listeners = new Map();
  on(name, fn) { this.#listeners.set(name, [...(this.#listeners.get(name) ?? []), fn]); return this; }
  emit(name, value) { for (const fn of this.#listeners.get(name) ?? []) fn(value); }
}

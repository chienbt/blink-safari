// The one place where the game gets its signal. The game never asks which source it has,
// but the screen always shows it: the label comes from the source, not from a setting.
import { LiveSource } from './live-source.js';
import { ReplaySource } from './replay-source.js';
import { KeyboardSource } from './keyboard-source.js';

const label = (short, long) => Object.freeze({ short, long });
export const SOURCE_LABELS = Object.freeze({
  live: label('LIVE', 'Your camera, measured by SmartSpectra'),
  replay: label('REPLAY', 'Scripted timings. No camera, no person'),
  keyboard: label('KEYBOARD', 'Space bar instead of your eyes. No camera'),
});

const KINDS = { live: LiveSource, replay: ReplaySource, keyboard: KeyboardSource };

export function createSource(kind, deps) {
  if (!Object.hasOwn(KINDS, kind)) throw new Error(`Unknown signal source: ${kind}`);
  return new KINDS[kind](deps);
}

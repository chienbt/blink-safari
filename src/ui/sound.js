// Three short sounds made with the Web Audio API. The chime matters most: it tells a player
// whose eyes are closed that they can open them again.
let audio = null;
export const sound = { on: true };
function tone(freq, start, length, gain = 0.12, type = 'triangle') {
  const t = audio.currentTime + start, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length + 0.02);
}
export function play(name) {
  if (!sound.on) return;
  audio ??= new AudioContext();
  if (name === 'shutter') { tone(1300, 0, 0.05, 0.08, 'square'); tone(700, 0.07, 0.06, 0.08, 'square'); }
  if (name === 'good') { tone(1300, 0, 0.05, 0.08, 'square'); tone(784, 0.08, 0.16); tone(1175, 0.18, 0.24); }
  if (name === 'chime') { tone(523, 0, 0.5); tone(784, 0.14, 0.6); }
  if (name === 'owl') { tone(330, 0, 0.3, 0.16, 'sine'); tone(294, 0.36, 0.6, 0.16, 'sine'); }
}

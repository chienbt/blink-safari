// Words for everything that can go wrong or needs attention. Kept in one place so that
// every problem says what happened and what to do next.
const problem = (id, title, text) => Object.freeze({ id, title, text });

export const PROBLEMS = Object.freeze({
  'no-key': problem('no-key', 'The camera game needs a key',
    'Set the environment variable SMARTSPECTRA_API_KEY to your free SmartSpectra key, then start the game again. The README shows the clicks. The keyboard game and the replay work without it.'),
  'key-refused': problem('key-refused', 'The key was not accepted',
    'Check SMARTSPECTRA_API_KEY: the whole key, no spaces. Then start the game again.'),
  'no-credits': problem('no-credits', 'This key has no scanning time left',
    'Look at the plan page of your SmartSpectra account, or play with the keyboard.'),
  network: problem('network', 'SmartSpectra could not be reached',
    'The SDK checks the key online before it measures. Check the internet connection and try again.'),
  'camera-denied': problem('camera-denied', 'Windows is blocking the camera',
    'Open Settings, Privacy & security, Camera, and allow desktop apps to use it. Then try again.'),
  'no-camera': problem('no-camera', 'No camera found',
    'Plug in a webcam, or connect an Android phone as a camera in Windows Settings, Mobile devices. Then try again.'),
  'camera-busy': problem('camera-busy', 'The camera is in use',
    'Close the other program that uses the camera, then try again.'),
  'camera-lost': problem('camera-lost', 'The camera went away',
    'Connect it again, then try again. Your photos so far are gone, the animals are not.'),
  'slow-start': problem('slow-start', 'SmartSpectra did not get ready',
    'It had a minute to load its measuring models. The camera is off again. Check the internet connection and try once more.'),
  'too-slow': problem('too-slow', 'The camera is too slow',
    'SmartSpectra needs a steady picture. More light helps, and so does closing other programs.'),
  sdk: problem('sdk', 'SmartSpectra stopped',
    'Try again. If it keeps happening, the line below helps to find out why.'),
});

// Numbers from SmartSpectraErrorCode in @smartspectra/node-sdk 3.5.0
const BY_CODE = { 2: 'key-refused', 4: 'no-credits', 5: 'network', 6: 'network', 7: 'camera-lost', 14: 'too-slow' };
export function problemFromSdk(code, message = '') {
  return { ...PROBLEMS[BY_CODE[code] ?? 'sdk'], detail: `SmartSpectra error ${code}: ${message}` };
}

const BY_NAME = {
  NotAllowedError: 'camera-denied', SecurityError: 'camera-denied',
  NotFoundError: 'no-camera', OverconstrainedError: 'no-camera',
  NotReadableError: 'camera-busy', AbortError: 'camera-busy',
};
export function problemFromCamera(error) {
  return { ...PROBLEMS[BY_NAME[error?.name] ?? 'no-camera'], detail: error?.name ?? '' };
}

// Numbers from ValidationCode. Only the first two stop the game: without exactly one face
// there is nobody to blink. "Chest not visible" matters for breathing, not for eyes.
const HINTS = {
  1: ['I cannot see a face. Move into the picture.', true],
  2: ['I see more than one face. One photographer at a time.', true],
  3: ['Move to the middle of the picture.', false],
  4: ['Move a little closer or further away.', false],
  5: ['It is too dark. Turn on a light in front of you.', false],
  6: ['It is too bright. Turn away from the strong light.', false],
  10: ['The camera is getting ready.', false],
  11: ['The camera picture is slow. More light helps.', false],
  12: ['Hold still for a moment.', false],
  13: ['You are very close. Move back a little.', false],
  14: ['You are far away. Come a little closer.', false],
  15: ['Tilt the camera up a little.', false],
  16: ['Tilt the camera down a little.', false],
  17: ['Look towards the camera.', false],
};
// Shown while the game starts again with a smaller picture, after the player asked for it.
export const SMALLER = Object.freeze({ code: null, text: 'Starting again with a smaller picture. One moment.', blocking: true });

export function hintFor(code) {
  const [text, blocking] = HINTS[code] ?? ['', false];
  return { code, text, blocking };
}

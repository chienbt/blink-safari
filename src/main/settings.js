// What the app takes from outside. The key is read from one environment variable only.
export const KEY_NAME = 'SMARTSPECTRA_API_KEY';

export function readKey(env) {
  const key = String(env[KEY_NAME] ?? '').trim().replace(/^["']|["']$/g, '').trim();
  return key === 'YOUR_API_KEY' ? '' : key;
}

// Safe to send to the window: says if there is a key, never what it is.
export function readSettings(env, argv) {
  return {
    hasKey: readKey(env) !== '',
    open: argv.includes('--replay') ? 'replay' : argv.includes('--keyboard') ? 'keyboard' : 'permit',
  };
}

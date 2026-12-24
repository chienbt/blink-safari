// Which screen comes next. Events that do not fit the current screen change nothing,
// so a late packet or a double click cannot throw the player somewhere else.
export const START = Object.freeze({ screen: 'permit', kind: null, error: null });

const MOVES = {
  permit: {},
  starting: { running: (s) => ({ ...s, screen: 'warmup' }) },
  warmup: { begin: (s) => ({ ...s, screen: 'round' }) },
  round: { finished: (s) => ({ ...s, screen: 'album' }) },
  album: { begin: (s) => ({ ...s, screen: 'round' }) },
  problem: {},
};

export function nextScreen(state, event) {
  if (event.type === 'stop') return START;
  if (event.type === 'choose') return { screen: 'starting', kind: event.kind, error: null };
  if (event.type === 'error' && !['permit', 'problem'].includes(state.screen)) {
    return { ...state, screen: 'problem', error: event.error };
  }
  return MOVES[state.screen][event.type]?.(state, event) ?? state;
}

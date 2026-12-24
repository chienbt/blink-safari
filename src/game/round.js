// One round: six animals, one at a time, then the owl. No drawing and no clock in here,
// time is pushed in from outside so that every rule can be tested.
export const ANIMALS = Object.freeze(['giraffe', 'hippo', 'meerkats', 'elephant', 'flamingo', 'lion']);
export const MAX_SUNS = ANIMALS.length * 3 + 3;

const VISIT = 6300, GAP = 900, FIRST = 1500;
const OWL_INTRO = 3600, STARE = 7000, OWL_OUTRO = 3400;
const NEAR = 600;          // this close to the pose still gives two suns
const COOLDOWN = 500;      // one closing of the eyes is one photo
const SETTLE = 600;        // wait for late packets before saying "you won"

// Small seeded random generator (mulberry32), so that a replay always sees the same round.
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function planRound(seed) {
  const random = randomFrom(seed);
  const order = [...ANIMALS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let t = FIRST;
  const visits = order.map((animal) => {
    const start = t, poseStart = start + 1900 + Math.round(random() * 1300);
    const visit = { animal, start, poseStart, poseEnd: poseStart + 1900, end: start + VISIT };
    t = visit.end + GAP;
    return visit;
  });
  const start = t, stareStart = start + OWL_INTRO, stareEnd = stareStart + STARE;
  return { seed, visits, owl: { start, stareStart, stareEnd }, length: stareEnd + OWL_OUTRO };
}

export class Round {
  constructor(plan, { stare = true } = {}) {
    this.plan = plan;
    this.time = 0;
    this.paused = false;
    this.album = plan.visits.map(() => null);
    this.bushes = 0;
    this.owl = { result: null, heldMs: 0, suns: 0, smile: false };
    this.stare = stare;                 // a stare only makes sense if someone can see your eyes
    this.maxSuns = stare ? MAX_SUNS : MAX_SUNS - 3;
    this.lastShot = -Infinity;
  }

  get suns() { return this.album.reduce((n, p) => n + (p?.suns ?? 0), 0) + this.owl.suns; }
  get finished() { return this.time >= this.plan.length; }

  visitAt(time) { return this.plan.visits.findIndex((v) => time >= v.start && time < v.end); }

  gradeAt(time) {
    const v = this.plan.visits[this.visitAt(time)];
    if (!v) return 0;
    if (time >= v.poseStart && time <= v.poseEnd) return 3;
    return time >= v.poseStart - NEAR && time <= v.poseEnd + NEAR ? 2 : 1;
  }

  tick(ms) {
    if (this.paused || this.finished) return;
    this.time = Math.min(this.plan.length, this.time + Math.min(ms, 100));
    const { stareEnd } = this.plan.owl;
    if (!this.owl.result && this.time >= stareEnd + SETTLE) {
      this.owl = this.stare
        ? { result: 'you-win', heldMs: stareEnd - this.plan.owl.stareStart, suns: 3, smile: false }
        : { result: 'no-camera', heldMs: 0, suns: 0, smile: false };
    }
  }

  // `time` is when the eyes closed, which can be a little before now.
  blink(time, { smile = false } = {}) {
    if (this.paused || time - this.lastShot < COOLDOWN) return null;
    if (time >= this.plan.owl.start) return this.#blinkAtOwl(time, smile);

    this.lastShot = time;
    const visit = this.visitAt(time);
    if (visit < 0) { this.bushes++; return { kind: 'bush', time }; }

    const suns = this.gradeAt(time), before = this.album[visit];
    const kept = !before || suns > before.suns;
    if (kept) this.album[visit] = { animal: this.plan.visits[visit].animal, suns, time, smile };
    return { kind: 'photo', visit, suns, kept, time, animal: this.plan.visits[visit].animal };
  }

  #blinkAtOwl(time, smile) {
    const { stareStart, stareEnd } = this.plan.owl;
    if (!this.stare || this.owl.result || time < stareStart || time >= stareEnd) return null;
    const heldMs = time - stareStart;
    this.owl = { result: 'owl-wins', heldMs, suns: heldMs >= 4000 ? 2 : 1, smile, time };
    return { kind: 'owl', result: 'owl-wins', heldMs, time };
  }
}

const RANKS = [
  [0, 'Photographer of bushes'],
  [0.3, 'Friend of the animals'],
  [0.55, 'Safari regular'],
  [0.8, 'Fastest eyelids in the savanna'],
  [1, 'Cover of the magazine'],
];
export function rankFor(suns, max) {
  const level = RANKS.findLastIndex(([share]) => suns / max >= share);
  return { level, title: RANKS[level][1] };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { Round, planRound, ANIMALS, MAX_SUNS, rankFor } from '../src/game/round.js';

const at = (round, ms) => { while (round.time < ms && !round.finished) round.tick(Math.min(50, ms - round.time)); return round; };

test('a round is about sixty seconds, visits do not overlap and every animal comes once', () => {
  for (const seed of [1, 2, 3, 99]) {
    const plan = planRound(seed);
    assert.ok(plan.length >= 57_000 && plan.length <= 63_000, `length ${plan.length}`);
    assert.deepEqual([...plan.visits.map((v) => v.animal)].sort(), [...ANIMALS].sort());
    plan.visits.forEach((v, i) => {
      assert.ok(v.start < v.poseStart && v.poseStart < v.poseEnd && v.poseEnd < v.end);
      if (i) assert.ok(v.start >= plan.visits[i - 1].end);
    });
    assert.ok(plan.owl.start >= plan.visits.at(-1).end);
  }
});

test('the same seed gives the same round, another seed another one', () => {
  assert.deepEqual(planRound(5), planRound(5));
  assert.notDeepEqual(planRound(5), planRound(6));
});

test('a blink during the pose takes a three-sun photo', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  at(r, v.poseStart + 300);
  const shot = r.blink(r.time);
  assert.equal(shot.kind, 'photo'); assert.equal(shot.suns, 3); assert.equal(shot.visit, 0);
  assert.equal(r.album[0].time, v.poseStart + 300);
});

test('just before or after the pose gives two suns, any other visible moment one', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  assert.equal(r.gradeAt(v.poseStart - 300), 2);
  assert.equal(r.gradeAt(v.poseEnd + 300), 2);
  assert.equal(r.gradeAt(v.start + 250), 1);
});

test('an early blink is forgiven: the better photo of the same animal is kept', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  at(r, v.start + 300); assert.equal(r.blink(r.time).suns, 1);
  at(r, v.poseStart + 100); const second = r.blink(r.time);
  assert.equal(second.suns, 3); assert.equal(second.kept, true);
  at(r, v.poseEnd + 300); const third = r.blink(r.time);
  assert.equal(third.kept, false);
  assert.equal(r.album[0].suns, 3); assert.equal(r.suns, 3);
});

test('a blink with nobody in the frame costs nothing', () => {
  const r = new Round(planRound(4));
  at(r, r.plan.visits[0].start - 400);
  const shot = r.blink(r.time);
  assert.equal(shot.kind, 'bush'); assert.equal(r.suns, 0); assert.equal(r.bushes, 1);
});

test('two detections within half a second are one photo', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  at(r, v.poseStart + 100); assert.ok(r.blink(r.time));
  at(r, v.poseStart + 400); assert.equal(r.blink(r.time), null);
});

test('a late packet is scored at the moment of the blink, not at its arrival', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  at(r, v.end + 200);                       // the animal has already left
  const shot = r.blink(v.poseEnd - 100);    // but the eyes closed during the pose
  assert.equal(shot.suns, 3);
});

test('a missed animal leaves an empty frame and the round goes on', () => {
  const r = new Round(planRound(4)); at(r, r.plan.length);
  assert.equal(r.finished, true);
  assert.equal(r.album.filter(Boolean).length, 0);
});

test('time does not move while paused', () => {
  const r = new Round(planRound(4)); r.tick(50); r.paused = true; r.tick(5000);
  assert.equal(r.time, 50);
  assert.equal(r.blink(50), null);
});

test('one very long frame cannot skip the game forward', () => {
  const r = new Round(planRound(4)); r.tick(30_000);
  assert.ok(r.time <= 100);
});

test('owl: blinking before the stare begins is allowed', () => {
  const r = new Round(planRound(4)); at(r, r.plan.owl.stareStart - 200);
  assert.equal(r.blink(r.time), null);
  assert.equal(r.owl.result, null);
});

test('owl: a blink during the stare loses, with the seconds that were held', () => {
  const r = new Round(planRound(4)); at(r, r.plan.owl.stareStart + 4200);
  const shot = r.blink(r.time);
  assert.equal(shot.kind, 'owl'); assert.equal(shot.result, 'owl-wins');
  assert.equal(r.owl.heldMs, 4200); assert.equal(r.owl.suns, 2);
  assert.equal(r.blink(r.time + 700), null);
});

test('owl: not blinking wins, but only after late packets had time to arrive', () => {
  const r = new Round(planRound(4)); at(r, r.plan.owl.stareEnd + 100);
  assert.equal(r.owl.result, null);
  at(r, r.plan.owl.stareEnd + 700);
  assert.equal(r.owl.result, 'you-win'); assert.equal(r.owl.suns, 3);
});

test('owl: a blink that arrives late but happened during the stare still counts', () => {
  const r = new Round(planRound(4)); at(r, r.plan.owl.stareEnd + 200);
  r.blink(r.plan.owl.stareEnd - 100);
  assert.equal(r.owl.result, 'owl-wins');
});

test('without a camera there is no stare: the owl is not fooled by a key', () => {
  const r = new Round(planRound(4), { stare: false }); at(r, r.plan.owl.stareEnd + 800);
  assert.equal(r.owl.result, 'no-camera'); assert.equal(r.owl.suns, 0);
  assert.equal(r.maxSuns, MAX_SUNS - 3);
});

test('a perfect round reaches the maximum and ends', () => {
  const r = new Round(planRound(4));
  for (const v of r.plan.visits) { at(r, v.poseStart + 200); r.blink(r.time); }
  at(r, r.plan.length); 
  assert.equal(r.suns, MAX_SUNS); assert.equal(r.finished, true);
});

test('a smile during the visit is remembered with the photo and gives no points', () => {
  const r = new Round(planRound(4)); const v = r.plan.visits[0];
  at(r, v.poseStart + 100);
  assert.equal(r.blink(r.time, { smile: true }).suns, 3);
  assert.equal(r.album[0].smile, true); assert.equal(r.suns, 3);
});

test('every score has a rank and more suns never give a lower one', () => {
  let last = -1;
  for (let s = 0; s <= MAX_SUNS; s++) { const k = rankFor(s, MAX_SUNS); assert.ok(k.title); assert.ok(k.level >= last); last = k.level; }
});

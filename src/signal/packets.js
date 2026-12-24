// Reads the parts of a decoded SmartSpectra Metrics message that the game uses:
// face.blinking[] (DetectionStatus) and face.expression[] (Expression).
const HAPPY = 5; // presage.smartspectra.ExpressionType.HAPPY

const toNumber = (v) => (typeof v?.toNumber === 'function' ? v.toNumber() : Number(v ?? 0));

export function readPacket(metrics) {
  const face = metrics?.face;
  const samples = (face?.blinking ?? []).map((b) => ({
    closed: !!b.detected,
    ts: Math.round(toNumber(b.timestamp) / 1000),     // the SDK counts in microseconds
  }));
  const scores = face?.expression?.at(-1)?.scores;
  let smile = null;                                   // null: this packet says nothing about it
  if (scores?.length) {
    const top = scores.reduce((a, b) => ((b.confidence ?? 0) > (a.confidence ?? 0) ? b : a));
    smile = top.type === HAPPY;
  }
  return { samples, smile };
}

// A packet arrives a little after the blink it describes. The photo must show the
// moment of the blink, so we use the camera time, unless the clocks clearly differ.
export function momentOf(sampleMs, nowMs, maxLateMs = 2500) {
  const late = nowMs - sampleMs;
  return late >= 0 && late <= maxLateMs ? sampleMs : nowMs;
}

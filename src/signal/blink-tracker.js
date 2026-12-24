// Turns "eyes closed: yes or no" samples into game events.
//   blink  the eyes just closed (ts = the moment they closed)
//   hold   they have been closed for about a second (used to press buttons without hands)
//   open   they opened again
export class BlinkTracker {
  constructor({ holdMs = 900, flickerMs = 70, gapMs = 1500 } = {}) {
    Object.assign(this, { holdMs, flickerMs, gapMs });
    this.reset();
  }

  reset() {
    this.closed = null;        // null: we do not know yet
    this.lastTs = -Infinity;
    this.closedAt = 0;
    this.openedAt = null;      // set while we wait to see if an opening is real
    this.held = false;
    this.counted = false;      // did this closing start with a blink event
    this.holdsFrom = -Infinity;
  }

  // Eyes that closed before this moment press no button, however long they stay closed.
  holdFrom(ts) { this.holdsFrom = ts; }

  push(samples) {
    const events = [];
    for (const { closed, ts } of samples) {
      if (!(ts > this.lastTs)) continue;              // repeated or out of order
      if (ts - this.lastTs > this.gapMs) this.closed = null;  // signal was away: start fresh
      this.lastTs = ts;

      if (this.closed === null) {
        this.closed = closed;
        this.closedAt = ts;
        this.openedAt = null;
        this.held = true;                             // eyes closed from the start: no hold either
        this.counted = false;
      } else if (closed && !this.closed) {
        this.closed = true;
        this.closedAt = ts;
        this.held = false;
        this.counted = true;
        events.push({ type: 'blink', ts });
      } else if (closed) {
        this.openedAt = null;                         // it was only a flicker
        if (!this.held && ts - this.closedAt >= this.holdMs) {
          this.held = true;
          if (this.closedAt >= this.holdsFrom) events.push({ type: 'hold', ts });
        }
      } else if (this.closed) {
        if (this.openedAt === null) this.openedAt = ts;
        if (ts - this.openedAt >= this.flickerMs || !this.counted) {
          this.closed = false;
          if (this.counted) events.push({ type: 'open', ts: this.openedAt });
          this.openedAt = null;
        }
      }
    }
    return events;
  }
}

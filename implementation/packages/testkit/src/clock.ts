/** Injectable clock so tests never depend on wall-clock time. */
export interface Clock {
  nowMs(): number;
  /** Advance the clock by `ms` (fake clocks only; real clock ignores it). */
  advance(ms: number): void;
}

export class FakeClock implements Clock {
  private current: number;
  constructor(startMs = 0) {
    this.current = startMs;
  }
  nowMs(): number {
    return this.current;
  }
  advance(ms: number): void {
    if (ms < 0) throw new Error("FakeClock.advance requires ms >= 0");
    this.current += ms;
  }
  set(ms: number): void {
    this.current = ms;
  }
}

export class SystemClock implements Clock {
  nowMs(): number {
    return Date.now();
  }
  advance(_ms: number): void {
    // no-op: wall clock cannot be advanced
  }
}

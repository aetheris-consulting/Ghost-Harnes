/** Deterministic sequential id generator for reproducible test fixtures. */
export class SeqIdGen {
  private counters = new Map<string, number>();
  next(prefix: string): string {
    const n = (this.counters.get(prefix) ?? 0) + 1;
    this.counters.set(prefix, n);
    return `${prefix}-${String(n).padStart(4, "0")}`;
  }
}

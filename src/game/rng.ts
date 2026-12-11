// Kleiner Zufallsgenerator mit Startwert (mulberry32). Gleicher Startwert = gleiche Zahlenfolge,
// damit ein Run nachgespielt und getestet werden kann. Der Zustand ist eine Zahl und lässt sich speichern.

export class Rng {
  state: number;

  constructor(state: number) {
    this.state = state;
  }

  /** Zufallszahl von 0 (inklusive) bis 1 (exklusive) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let r = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }

  /** Ganze Zahl von 0 bis max-1 */
  int(max: number): number {
    return Math.floor(this.next() * max);
  }

  pick<T>(list: readonly T[]): T {
    if (list.length === 0) throw new Error('Leere Liste');
    return list[this.int(list.length)];
  }

  /** `count` verschiedene Elemente in zufälliger Reihenfolge */
  sample<T>(list: readonly T[], count: number): T[] {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  }
}

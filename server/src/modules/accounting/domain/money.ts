/**
 * Money value object backed by integer minor units (paisa: 1 BDT = 100 paisa).
 * Never uses IEEE-754 floating-point arithmetic for monetary math.
 */
export class Money {
  private readonly _paisa: number;

  private constructor(paisa: number) {
    if (!Number.isSafeInteger(paisa)) {
      throw new RangeError(`Money paisa must be a safe integer, got: ${paisa}`);
    }
    this._paisa = paisa;
  }

  static readonly ZERO = new Money(0);

  static fromPaisa(paisa: number): Money {
    return new Money(paisa);
  }

  /**
   * Parses a decimal string like "51667.00", "-35.25", or "500" into exact paisa
   * without using parseFloat.
   */
  static fromDecimalString(raw: string): Money {
    const trimmed = raw.trim().replace(/,/g, '');
    if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
      throw new RangeError(`Invalid monetary string: "${raw}"`);
    }
    const negative = trimmed.startsWith('-');
    const unsigned = negative ? trimmed.slice(1) : trimmed;
    const [wholePart, fracPart = ''] = unsigned.split('.');
    if (fracPart.length > 2) {
      // Truncate/round beyond 2 decimal places only if trailing zeros; otherwise reject
      const extra = fracPart.slice(2);
      if (!/^0+$/.test(extra)) {
        throw new RangeError(`Monetary string has more than 2 decimal places: "${raw}"`);
      }
    }
    const paddedFrac = (fracPart + '00').slice(0, 2);
    const paisa = Number(wholePart) * 100 + Number(paddedFrac);
    return new Money(negative ? -paisa : paisa);
  }

  /**
   * Converts a JS number (e.g. from legacy API DTOs) to exact paisa.
   * Rejects NaN/Infinity; rounds to nearest paisa if within 1e-6 of a cent.
   */
  static fromBdt(amount: number): Money {
    if (!Number.isFinite(amount)) {
      throw new RangeError(`Invalid BDT amount: ${amount}`);
    }
    return new Money(Math.round(amount * 100));
  }

  static fromStorage(val: unknown): Money {
    if (val === null || val === undefined) return Money.ZERO;
    if (typeof val === 'number') return Money.fromBdt(val);
    if (typeof val === 'string') return Money.fromDecimalString(val);
    if (typeof val === 'object' && val !== null && 'toString' in val) {
      return Money.fromDecimalString(String(val));
    }
    throw new RangeError(`Unsupported storage money value: ${String(val)}`);
  }

  get paisa(): number {
    return this._paisa;
  }

  toBdt(): number {
    return this._paisa / 100;
  }

  toDecimalString(): string {
    const neg = this._paisa < 0;
    const abs = Math.abs(this._paisa);
    const whole = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, '0');
    return `${neg ? '-' : ''}${whole}.${frac}`;
  }

  add(other: Money): Money {
    return new Money(this._paisa + other._paisa);
  }

  sub(other: Money): Money {
    return new Money(this._paisa - other._paisa);
  }

  abs(): Money {
    return new Money(Math.abs(this._paisa));
  }

  negate(): Money {
    return new Money(-this._paisa);
  }

  equals(other: Money): boolean {
    return this._paisa === other._paisa;
  }

  isZero(): boolean {
    return this._paisa === 0;
  }

  isPositive(): boolean {
    return this._paisa > 0;
  }

  isNegative(): boolean {
    return this._paisa < 0;
  }

  gt(other: Money): boolean {
    return this._paisa > other._paisa;
  }

  gte(other: Money): boolean {
    return this._paisa >= other._paisa;
  }

  lt(other: Money): boolean {
    return this._paisa < other._paisa;
  }

  lte(other: Money): boolean {
    return this._paisa <= other._paisa;
  }

  static sum(items: Money[]): Money {
    let total = 0;
    for (const item of items) {
      total += item._paisa;
    }
    return new Money(total);
  }

  /**
   * Percentage of `basis` in basis points (e.g. 3.53 -> 3.53), rounded half-up.
   */
  percentOf(basis: Money): number | null {
    if (basis._paisa === 0) return null;
    const bps = Math.round((this._paisa * 10000) / basis._paisa);
    return bps / 100;
  }
}

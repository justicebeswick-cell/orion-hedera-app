const TINYBAR_SCALE = 100_000_000n;

function tinybarsFromDecimal(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error("Invalid HBAR amount");
  const fraction = match[3] ?? "";
  if (fraction.length > 8 && /[1-9]/.test(fraction.slice(8))) {
    throw new Error("Invalid HBAR amount");
  }
  const whole = BigInt(match[2] ?? "0");
  const frac = BigInt((fraction + "00000000").slice(0, 8) || "0");
  const tiny = whole * TINYBAR_SCALE + frac;
  return (match[1] ? -tiny : tiny).toString();
}

/** Convert an HBAR amount to integer tinybars so signing never depends on IEEE floats. */
export function hbarToTinybars(amountHbar: number | string): string {
  if (typeof amountHbar === "string") return tinybarsFromDecimal(amountHbar);
  if (!Number.isFinite(amountHbar)) throw new Error("Invalid HBAR amount");
  // Render the number with HBAR's 8 decimal places, then parse that decimal exactly.
  return tinybarsFromDecimal(amountHbar.toFixed(8));
}

export function hbarFromAmount<T>(
  sdk: { Hbar: { fromTinybars: (tinybars: string) => T } },
  amountHbar: number | string,
): T {
  return sdk.Hbar.fromTinybars(hbarToTinybars(amountHbar));
}

/** Convert an HBAR amount to integer tinybars so signing never depends on IEEE floats. */
export function hbarToTinybars(amountHbar: number): string {
  if (!Number.isFinite(amountHbar)) throw new Error("Invalid HBAR amount");
  return BigInt(Math.round(amountHbar * 1e8)).toString();
}

export function hbarFromAmount<T>(
  sdk: { Hbar: { fromTinybars: (tinybars: string) => T } },
  amountHbar: number,
): T {
  return sdk.Hbar.fromTinybars(hbarToTinybars(amountHbar));
}

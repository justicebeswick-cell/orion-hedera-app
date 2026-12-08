import { useRef } from "react";
import { fmtAmount } from "@/lib/display";

/** Presentation only: the signer always receives the ungrouped decimal string. */
export function groupSwapInput(value: string): string {
  const [whole = "", fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

export function swapDisplayAmount(value: bigint, decimals: number): string {
  const amount = Number(value) / 10 ** decimals;
  return fmtAmount(amount, { minimumFractionDigits: Math.min(decimals, 2), maximumFractionDigits: Math.min(decimals, Math.abs(amount) < 1 ? 8 : 2) });
}

export function exactSwapInput(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, "0");
  if (decimals === 0) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? `.${fraction}` : "");
}

export function SwapAmountInput({ value, onChange, density }: { value: string; onChange: (value: string) => void; density: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return <input ref={ref} aria-label="Swap amount" className="vault-swap-amount tnum" data-density={density} inputMode="decimal" placeholder="0.00" value={groupSwapInput(value)} onChange={(event) => {
    const entered = event.target.value;
    const raw = entered.replace(/,/g, "");
    if (!/^\d*(\.\d*)?$/.test(raw)) return;
    const position = event.target.selectionStart ?? entered.length;
    const logicalPosition = entered.slice(0, position).replace(/,/g, "").length;
    onChange(raw);
    requestAnimationFrame(() => {
      const input = ref.current;
      if (!input || document.activeElement !== input) return;
      let index = 0;
      let count = 0;
      while (index < input.value.length && count < logicalPosition) {
        if (input.value[index] !== ",") count++;
        index++;
      }
      input.setSelectionRange(index, index);
    });
  }} />;
}
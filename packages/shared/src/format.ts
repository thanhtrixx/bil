/** Format an integer currency amount with the active board currency symbol; never hardcode "$". */
export function formatMoney(
  amount: number,
  currencySymbol: string,
  options?: { signed?: boolean },
): string {
  const absFormatted = `${currencySymbol}${Math.abs(amount).toLocaleString()}`;
  if (amount < 0) {
    return `-${absFormatted}`;
  }
  if (options?.signed && amount > 0) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

/** Trigger a browser file download for a serialized JSON payload (single source of truth). */
export function downloadJsonFile(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Return the next item after current in a readonly tuple/array, wrapping to the first element. */
export function cycleNext<T>(items: readonly T[], current: T): T {
  if (items.length === 0) return current;
  return items[(items.indexOf(current) + 1) % items.length]!;
}

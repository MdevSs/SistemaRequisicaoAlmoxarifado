const MAX_QUANTITY = 9_999_999_999.9999;

export function parseQuantity(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(normalized)) return null;
  const quantity = Number(normalized);
  return Number.isFinite(quantity) && quantity <= MAX_QUANTITY ? quantity : null;
}

export function quantityInputValue(value: number): string {
  return String(value);
}

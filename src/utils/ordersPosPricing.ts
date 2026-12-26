export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function weightCalculator(
  w: number,
  rates: [number, number, number, number], // [flat, thresholdKg, additionalPerKg, firstSlabPerKg?]
  mixed: boolean
): { kg: number; rate: number; amount: number }[] {
  const [flat, k, rest, first = flat] = rates;
  if (mixed) {
    const kgUsed = Math.min(w, k);
    const additional = Math.max(0, w - k);
    const firstAmount = round2(kgUsed * first);
    const additionalAmount = round2(additional * rest);
    return [{ kg: kgUsed, rate: first, amount: firstAmount }, { kg: additional, rate: rest, amount: additionalAmount }];
  } else {
    const amount = round2(w * flat);
    return [{ kg: w, rate: flat, amount }];
  }
}

export function costLine(line: { price: number; qty: number; fast?: boolean }): number {
  return round2(line.price * line.qty * (line.fast ? 1.5 : 1));
}

export function totalLines(lines: Array<{ price: number; qty: number; fast?: boolean }>): number {
  return round2(lines.reduce((sum, l) => sum + costLine(l), 0));
}

export function applyDiscount(subtotal: number, discount: number): number {
  const off = Math.min(discount, subtotal);
  return round2(subtotal - off);
}

export function checkoutCalculation(
  subtotal: number,
  discount: number,
  payment: 'Cash' | 'UPI' | 'Card',
  method?: 'Cash' | 'UPI' | 'Card'
) {
  const due = round2(subtotal - Math.min(discount, subtotal));
  return {
    subtotal,
    discount: Math.min(discount, subtotal),
    due,
    payment,
    method: method || 'Cash',
  };
}

export interface CartLine {
  /** service index (0=SteamIron,1=WashFold,2=Wash&Iron,3=Wash+PieceIron,4=LaundryWash&Iron,5=DryCleaning,6=ShoeLaundry,7=HouseholdLaundry) */
  s: number;
  i?: number; // item index in catalog
  name: string;
  price: number; // price per piece/kg
  qty: number;
  fast?: boolean; // express surcharge flag
  w?: string; // weight in kg for weight‑based lines
  mix?: boolean; // mixed‑rate flag
  extra?: Record<string, number>; // piece counts for service 3
}

export function cartSubtotal(cart: CartLine[]): number {
  return round2(
    cart.reduce((sum, line) => sum + costLine({ price: line.price, qty: line.qty, fast: line.fast }), 0)
  );
}

export function cartTotalWithDiscount(
  cart: CartLine[],
  discount: number
): { subtotal: number; discountApplied: number; due: number } {
  const subtotal = cartSubtotal(cart);
  const discountApplied = Math.min(discount, subtotal);
  const due = round2(subtotal - discountApplied);
  return { subtotal, discountApplied, due };
}

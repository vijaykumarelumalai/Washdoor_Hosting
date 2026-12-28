import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PieceRateMap,
  PosCartLine,
  PosOrder,
  QuoteLoadResult,
  ServiceRateEntry,
  WeightBreakdownRow,
  WeightRateTuple,
} from '../types/orderTypes';

export const FOLDPOS_ITEMS: readonly string[] = [
  'Shirt',
  'Pant',
  'T-Shirt',
  'Jeans',
  'Saree',
  'Kurta',
  'Blazer',
  'Dress',
  'Sweater',
  'Leather shoes',
  'Canvas shoes',
  'Sports shoes',
  'Quilt',
  'Curtains',
  'Towel',
  'Laundry',
] as const;

export const FOLDPOS_SERVICES: readonly string[] = [
  'Steam Iron',
  'Wash & Fold',
  'Wash & Iron',
  'Wash + Piece Iron',
  'Laundry Wash & Iron',
  'Dry Cleaning',
  'Shoe Laundry',
  'Household Laundry',
] as const;

export function getServiceUnitLabel(serviceIndex: number): string {
  if (serviceIndex === 6) return 'Per pair';
  if (serviceIndex === 3) return 'Per kg + piece';
  if (serviceIndex === 1 || serviceIndex === 2) return 'Per kg';
  return 'Per piece';
}

export function getServiceTitle(serviceIndex: number): string {
  const base = FOLDPOS_SERVICES[serviceIndex] ?? 'Service';
  if (serviceIndex === 4) return `${base} (piece)`;
  if (serviceIndex === 2) return `${base} (kg)`;
  return base;
}

export function isWeightBasedService(serviceIndex: number): boolean {
  return serviceIndex > 0 && serviceIndex < 4;
}

const pieceMapFromArray = (prices: readonly number[]): PieceRateMap => {
  const map: PieceRateMap = {};
  prices.forEach((p, idx) => {
    map[idx] = p;
  });
  return map;
};

export function createDefaultRates(): ServiceRateEntry[] {
  return [
    pieceMapFromArray([20, 25, 15, 30, 60, 35, 90, 55, 50]),
    [120, 3, 80, 120],
    [120, 3, 80, 120],
    [120, 3, 80, 120],
    pieceMapFromArray([45, 55, 35, 60, 120, 75, 160, 110, 95]),
    pieceMapFromArray([85, 95, 70, 100, 200, 140, 250, 200, 160]),
    { 9: 330, 10: 120, 11: 180 },
    { 12: 200, 13: 80, 14: 30 },
  ];
}

export function normalizeRateBook(rates: ServiceRateEntry[]): ServiceRateEntry[] {
  return rates.map((entry, idx) => {
    if (isWeightBasedService(idx) && Array.isArray(entry)) {
      const tuple: WeightRateTuple = [
        entry[0],
        entry[1],
        entry[2],
        entry[3] ?? entry[0],
      ];
      return tuple;
    }
    return Array.isArray(entry) ? pieceMapFromArray(entry) : { ...entry };
  });
}

export function roundAmount(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatMoney(n: number, currencySymbol: string = '₹'): string {
  return `${currencySymbol}${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function weighLoad(
  weightKg: number,
  rates: WeightRateTuple,
  mixed: boolean
): number {
  const [flat, thresholdKg, additionalRate, firstSlabRate = flat] = rates;
  if (!mixed) {
    return roundAmount(weightKg * flat);
  }
  const firstKg = Math.min(thresholdKg, weightKg);
  const extraKg = Math.max(0, weightKg - thresholdKg);
  return roundAmount(firstKg * firstSlabRate + extraKg * additionalRate);
}

export function calculateLineCost(line: {
  price: number;
  qty: number;
  fast?: boolean;
}): number {
  return roundAmount(line.price * line.qty * (line.fast ? 1.5 : 1));
}

export function calculateLinesTotal(
  lines: ReadonlyArray<{ price: number; qty: number; fast?: boolean }>
): number {
  return roundAmount(lines.reduce((sum, line) => sum + calculateLineCost(line), 0));
}

export function quoteLoad(
  weightKg: number,
  rates: WeightRateTuple,
  mixed: boolean,
  extraPieces: Record<number, number>,
  includeIroningCost: boolean,
  steamIronRates: PieceRateMap
): QuoteLoadResult {
  const [flat, thresholdKg, additionalRate, firstSlabRate = flat] = rates;
  const base = weighLoad(weightKg, rates, mixed);
  const kg = mixed ? Math.min(weightKg, thresholdKg) : weightKg;
  const rate = mixed ? firstSlabRate : flat;

  const rows: WeightBreakdownRow[] = [
    { kg, rate, amount: roundAmount(kg * rate) },
  ];

  if (mixed && weightKg > thresholdKg) {
    rows.push({
      kg: roundAmount(weightKg - thresholdKg),
      rate: additionalRate,
      amount: roundAmount(base - rows[0].amount),
    });
  }

  const plus = Object.keys(extraPieces)
    .map((key) => Number(key))
    .filter((itemIdx) => (extraPieces[itemIdx] ?? 0) > 0)
    .map((itemIdx) => ({
      name: FOLDPOS_ITEMS[itemIdx] ?? `Item ${itemIdx}`,
      price: includeIroningCost ? (steamIronRates[itemIdx] ?? 0) : 0,
      qty: extraPieces[itemIdx] ?? 0,
    }));

  const count = plus.reduce((sum, item) => sum + item.qty, 0);
  const price = roundAmount(base + calculateLinesTotal(plus));

  return { rows, base, plus, count, price };
}

export function updateOrderInList(
  orders: PosOrder[],
  id: string,
  data: Partial<{ status: OrderStatus; payment: PaymentStatus; method: PaymentMethod }>
): PosOrder[] {
  const summary = Object.values(data)
    .filter((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
    .join(' ');
  return orders.map((order) =>
    order.id === id
      ? {
          ...order,
          ...data,
          history: [
            ...order.history,
            `${summary || 'Updated'} · ${new Date().toLocaleString('en-IN')}`,
          ],
        }
      : order
  );
}

export function getCartTotalCount(cart: ReadonlyArray<PosCartLine>): number {
  return cart.reduce((sum, line) => sum + line.qty, 0);
}

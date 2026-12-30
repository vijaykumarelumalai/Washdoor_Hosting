import type {
  GarmentItem,
  OrderStatus,
  PosCartLine,
  PosOrder,
} from '../types/orderTypes';
import { FOLDPOS_ITEMS, getServiceTitle } from './pricingCalculator.ts';

export const GARMENT_COLOR_PRESETS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'White', hex: '#ffffff' },
  { name: 'Black', hex: '#111827' },
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Red', hex: '#dc2626' },
  { name: 'Green', hex: '#16a34a' },
  { name: 'Yellow', hex: '#eab308' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Purple', hex: '#9333ea' },
  { name: 'Brown', hex: '#78350f' },
  { name: 'Grey', hex: '#6b7280' },
  { name: 'Beige', hex: '#e7dcc8' },
  { name: 'Cream', hex: '#fef9c3' },
  { name: 'Maroon', hex: '#7f1d1d' },
  { name: 'Navy', hex: '#1e3a8a' },
  { name: 'Olive', hex: '#4d7c0f' },
  { name: 'Multi-color', hex: '#6366f1' },
];

export const GARMENT_STAIN_OPTIONS: readonly string[] = [
  'Food / Sauce',
  'Oil / Grease',
  'Ink',
  'Blood',
  'Coffee / Tea',
  'Wine',
  'Mud',
  'Paint',
  'Sweat',
  'Grass',
  'Cosmetic / Make-up',
  'Deodorant',
  'Yellowing (age)',
  'Color Bleed',
  'Unknown',
];

export const GARMENT_DAMAGE_OPTIONS: readonly string[] = [
  'Torn / Rip',
  'Hole',
  'Missing Button',
  'Broken Zipper',
  'Fraying / Loose Threads',
  'Faded',
  'Shrunk',
  'Colour Bleed',
  'Pilling',
  'Stretched / Out of Shape',
  'Sequin / Embellishment Loose',
  'No Visible Damage',
];

export const GARMENT_FABRIC_OPTIONS: readonly string[] = [
  'Cotton',
  'Polyester',
  'Cotton Blend',
  'Linen',
  'Silk',
  'Wool',
  'Denim',
  'Rayon / Viscose',
  'Synthetic',
  'Leather / Suede',
];

export const GARMENT_CONDITION_OPTIONS: readonly string[] = [
  'Good',
  'Fair',
  'Delicate',
  'Heavily Soiled',
  'Damaged',
];

export const GARMENT_TREATMENT_OPTIONS: readonly string[] = [
  'Proceed Normal Wash',
  'Pre-spot Stain Treatment',
  'Gentle / Delicate Wash',
  'Dry Clean Only',
  'Steam Press Only',
  'Hold for Customer Approval',
];

export const GARMENT_PACKING_OPTIONS: readonly string[] = [
  'Standard Fold',
  'Hanger Pack',
  'Vacuum / Poly Pack',
  'Box Pack',
];

export function normalizeOrderStatus(status: string): OrderStatus {
  switch (status) {
    case 'Order Received':
    case 'Orders Received':
      return 'Orders Received';
    case 'Yet to Update':
      return 'Yet to Update';
    case 'In Progress':
    case 'Orders Processing':
      return 'Orders Processing';
    case 'Laundry Completed':
      return 'Laundry Completed';
    case 'Ready':
    case 'Ready for Collection':
      return 'Ready for Collection';
    case 'Delivered':
    case 'Collected / Delivered':
      return 'Collected / Delivered';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return 'Orders Received';
  }
}

export function buildInitialGarments(orderId: string, cart: PosCartLine[]): GarmentItem[] {
  const garments: GarmentItem[] = [];
  let seq = 1;

  const pushGarment = (
    name: string,
    serviceIndex: number,
    pieceNumber: number,
    line?: PosCartLine,
    piece?: NonNullable<PosCartLine['pieces']>[number]
  ) => {
    const tagCode = `${orderId}-G${String(seq).padStart(3, '0')}`;
    const stainSpots: Record<string, string[]> = {};
    const damageSpots: Record<string, string[]> = {};
    if (piece?.spots) {
      for (const s of piece.stains) {
        if (piece.spots[s]?.length) stainSpots[s] = piece.spots[s];
      }
      for (const d of piece.damages) {
        if (piece.spots[d]?.length) damageSpots[d] = piece.spots[d];
      }
    }
    garments.push({
      id: `${orderId}_g_${seq}`,
      tagCode,
      name,
      serviceIndex,
      serviceName: getServiceTitle(serviceIndex),
      pieceNumber,
      color: piece?.color ?? '',
      customColorHex: piece?.customColorHex,
      stains: piece?.stains ? [...piece.stains] : [],
      damages: piece?.damages ? [...piece.damages] : [],
      stainSpots: Object.keys(stainSpots).length ? stainSpots : undefined,
      damageSpots: Object.keys(damageSpots).length ? damageSpots : undefined,
      photos: piece?.photos?.length ? [...piece.photos] : undefined,
      inspectionMarkers: piece?.inspectionMarkers?.length ? [...piece.inspectionMarkers] : undefined,
      notes: piece?.note || undefined,
      condition: 'Good',
      severity: 'Low',
      treatmentAction: 'Proceed Normal Wash',
      extraCharge: 0,
      finishPacking: 'Standard Fold',
      processingStage: 'Received',
      customerApproval: 'Not Required',
      qcPassed: false,
      customerAcknowledgedRisks: false,
      tracking: line?.tracking,
      tag: line?.tag,
      addons: line?.addons?.length ? [...line.addons] : undefined,
      customPrice: line?.price,
    });
    seq += 1;
  };

  for (const line of cart) {
    if (line.w) {
      const extraEntries = Object.entries(line.extra ?? {}).filter(([, q]) => q > 0);
      if (extraEntries.length > 0) {
        for (const [itemIdxStr, count] of extraEntries) {
          const itemName = FOLDPOS_ITEMS[Number(itemIdxStr)] ?? `Garment ${itemIdxStr}`;
          for (let p = 1; p <= count; p += 1) {
            pushGarment(itemName, line.s, p, line);
          }
        }
      } else {
        pushGarment(`${line.name} Load`, line.s, 1, line);
      }
    } else {
      const qty = Math.max(1, line.qty);
      for (let p = 1; p <= qty; p += 1) {
        pushGarment(line.name, line.s, p, line, line.pieces?.[p - 1]);
      }
    }
  }

  return garments;
}

export function isGarmentMandatoryComplete(g: GarmentItem): boolean {
  return Boolean(
    g.color.trim() &&
      g.condition.trim() &&
      g.treatmentAction.trim()
  );
}

export function countPendingGarments(garments: GarmentItem[]): number {
  return garments.filter((g) => !isGarmentMandatoryComplete(g)).length;
}

export function areAllGarmentsComplete(garments: GarmentItem[]): boolean {
  return garments.length > 0 && countPendingGarments(garments) === 0;
}

export function resolveAutoStatusOnGarmentSave(
  currentStatus: OrderStatus,
  garments: GarmentItem[],
  startProcessing: boolean
): OrderStatus {
  const normalized = normalizeOrderStatus(currentStatus);
  if (
    normalized === 'Cancelled' ||
    normalized === 'Collected / Delivered' ||
    normalized === 'Laundry Completed' ||
    normalized === 'Ready for Collection'
  ) {
    return normalized;
  }
  const allComplete = areAllGarmentsComplete(garments);
  if (!allComplete) {
    return 'Yet to Update';
  }
  if (startProcessing || normalized === 'Orders Received' || normalized === 'Yet to Update') {
    return 'Orders Processing';
  }
  return normalized;
}

export function canTransitionToStatus(
  targetStatus: OrderStatus,
  garments: GarmentItem[]
): { allowed: boolean; reason?: string } {
  if (
    targetStatus === 'Orders Received' ||
    targetStatus === 'Yet to Update' ||
    targetStatus === 'Cancelled'
  ) {
    return { allowed: true };
  }
  const pending = countPendingGarments(garments);
  if (pending > 0) {
    return {
      allowed: false,
      reason: `${pending} garment(s) still have pending mandatory details (Color, Condition, Treatment). Complete them first.`,
    };
  }
  return { allowed: true };
}

export function getOrderGarments(order: PosOrder): GarmentItem[] {
  if (order.garments && order.garments.length > 0) {
    return order.garments;
  }
  return buildInitialGarments(order.id, order.cart);
}

import type { GarmentInspectionMarker } from '../components/GarmentInspectionModal';

export type OrderStatus =
  | 'Orders Received'
  | 'Yet to Update'
  | 'Orders Processing'
  | 'Laundry Completed'
  | 'Ready for Collection'
  | 'Collected / Delivered'
  | 'Cancelled';

export const WORKFLOW_ORDER_STATUSES: readonly OrderStatus[] = [
  'Orders Received',
  'Yet to Update',
  'Orders Processing',
  'Laundry Completed',
  'Ready for Collection',
  'Collected / Delivered',
] as const;

export const ORDER_STATUSES: readonly OrderStatus[] = [
  ...WORKFLOW_ORDER_STATUSES,
  'Cancelled',
] as const;

export type GarmentProcessingStage =
  | 'Received'
  | 'Tagging'
  | 'Washing'
  | 'Drying'
  | 'Pressing'
  | 'QC'
  | 'Ready'
  | 'Delivered';

export interface GarmentItem {
  id: string;
  tagCode: string;
  name: string;
  serviceIndex: number;
  serviceName: string;
  pieceNumber: number;
  color: string;
  customColorHex?: string;
  stains: string[];
  damages: string[];
  make?: string;
  brand?: string;
  fabricType?: string;
  condition: string;
  defectLocation?: string;
  severity?: 'Low' | 'Medium' | 'High';
  treatmentAction: string;
  extraCharge?: number;
  finishPacking?: string;
  sizeMeasure?: string;
  processingStage: GarmentProcessingStage;
  assignedHandler?: string;
  customerApproval?: 'Not Required' | 'Pending' | 'Approved';
  qcPassed?: boolean;
  customerAcknowledgedRisks?: boolean;
  notes?: string;
  updatedAt?: string;
  tracking?: string;
  tag?: string;
  addons?: string[];
  customPrice?: number;
  stainSpots?: Record<string, string[]>;
  damageSpots?: Record<string, string[]>;
  photos?: string[];
  inspectionMarkers?: GarmentInspectionMarker[];
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface OrderMessageEntry {
  id: string;
  channel: 'WhatsApp' | 'SMS';
  to: string;
  text: string;
  at: string;
}

export type PaymentStatus = 'Unpaid' | 'Paid';

export type PaymentMethod = 'Cash' | 'UPI' | 'Card';

export type CustomerType = 'Walk-in' | 'On-Call' | 'Regular';

export type OrdersNewScreenId = 'new-order' | 'orders-pos' | 'customers' | 'service-rates';

export type WeightRateTuple = [number, number, number, number];
export type PieceRateMap = Record<number, number>;
export type ServiceRateEntry = WeightRateTuple | PieceRateMap;

export type GarmentSpriteSheet = 'base' | 'ext1' | 'ext2' | 'hd1';

export interface GarmentSpriteRef {
  sheet: GarmentSpriteSheet;
  index: number;
  label?: string;
  customImageUrl?: string;
}

export interface CustomerAddress {
  id: string;
  label: string;
  addressLine: string;
  city?: string;
  pincode?: string;
  mapLink?: string;
}

export interface PosCustomer {
  name: string;
  phone: string;
  customerType?: CustomerType;
  address?: string;
  city?: string;
  pincode?: string;
  mapLink?: string;
  altPhone?: string;
  email?: string;
  dob?: string;
  additionalAddresses?: CustomerAddress[];
  companyName?: string;
  gstNumber?: string;
  communicationPreference?: string;
  preferredLanguage?: string;
  internalComments?: string;
  classification?: string;
  customerStatus?: string;
  serviceZone?: string;
  membershipId?: string;
  priceList?: string;
  orderPreference?: string;
  marketingSource?: string;
  defaultDiscountPercent?: number;
  referralCode?: string;
  creditLimit?: number;
}

export interface CartPieceInspection {
  color: string;
  customColorHex?: string;
  stains: string[];
  damages: string[];
  note: string;
  photos: string[];
  spots: Record<string, string[]>;
  inspectionMarkers?: GarmentInspectionMarker[];
}

export interface PosCartLine {
  s: number;
  i?: number;
  name: string;
  price: number;
  qty: number;
  fast?: boolean;
  w?: string;
  mix?: boolean;
  extra?: Record<number, number>;
  detail?: string;
  photo?: GarmentSpriteRef;
  addons?: string[];
  tracking?: string;
  tag?: string;
  pieces?: CartPieceInspection[];
}

export interface PosOrder {
  id: string;
  person: PosCustomer;
  customerType?: CustomerType;
  selectedAddressLabel?: string;
  selectedAddressText?: string;
  pickupDate?: string;
  pickupTime?: string;
  assignedDriver?: string;
  serviceZone?: string;
  weightKg?: number;
  cart: PosCartLine[];
  subtotal: number;
  off: number;
  due: number;
  payment: PaymentStatus;
  method: PaymentMethod;
  delivery?: string;
  notes?: string;
  status: OrderStatus;
  time: string;
  day: string;
  history: string[];
  garments?: GarmentItem[];
  statusHistory?: OrderStatusHistoryEntry[];
  messageLog?: OrderMessageEntry[];
  gstPercent?: number;
}

export interface WeightBreakdownRow {
  kg: number;
  rate: number;
  amount: number;
}

export interface QuoteLoadResult {
  rows: WeightBreakdownRow[];
  base: number;
  plus: Array<{ name: string; price: number; qty: number }>;
  count: number;
  price: number;
}

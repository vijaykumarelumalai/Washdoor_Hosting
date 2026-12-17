/**
 * TEMPORARY DEVELOPMENT-ONLY LOGIN PREVIEW CONFIGURATION & SAMPLE DATA
 * =====================================================================
 * Enables an isolated local-development preview without rendering `<LoginScreen />`
 * and without calling backend authentication or production Supabase APIs.
 *
 * IMPORTANT:
 * - Do NOT deploy this temporary configuration to a live/production environment.
 * - Production builds (`import.meta.env.PROD === true` / `!import.meta.env.DEV`)
 *   always evaluate `isDevLoginPreviewActive()` to `false`.
 *
 * TO RESTORE NORMAL LOGIN FLOW:
 * 1. Set `TEMP_DEV_PREVIEW_ENABLED = false` below (or remove this file).
 * 2. Uncomment the Login rendering block in `src/App.tsx` and remove temporary
 *    `devPreviewActive` / `isDevLoginPreviewActive()` guards in `src/App.tsx` and
 *    `src/features/authentication/context/AuthContext.tsx`.
 */

import { isLocalhostRuntime, isProductionRuntime } from '../../app/config/apiConfig.ts';

export const TEMP_DEV_PREVIEW_ENABLED = false;

function isDemoPreviewFlagEnabled(): boolean {
  const viteFlag = typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_DEMO_PREVIEW
    : undefined;
  const nodeFlag = typeof process !== 'undefined' ? process.env?.VITE_ENABLE_DEMO_PREVIEW : undefined;
  return String(viteFlag ?? nodeFlag ?? 'false').trim().toLowerCase() === 'true';
}

export interface DevPreviewOrderItem {
  id: string;
  name: string;
  serviceType: string;
  service: string;
  rate: number;
  qty: number;
  amount: number;
  careNotes: string;
}

export interface DevPreviewOrder {
  id: string;
  order_id: string;
  order_number: string;
  work_number: string;
  order_type: string;
  intake_method: string;
  customer_name: string;
  mobile_number: string;
  alternate_phone: string;
  email: string;
  address: string;
  delivery_address: string;
  service_category: string;
  service_type: string;
  preference: string;
  preference_notes: string;
  order_notes: string;
  special_instructions: string;
  comments: string;
  order_status: string;
  status: string;
  property_status: string;
  priority: string;
  progress: number;
  subtotal: number;
  discount: number;
  discount_amount: number;
  discount_pct: number;
  taxable_amount: number;
  gst_percentage: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  tax: number;
  tax_amount: number;
  total_amount: number;
  grand_total: number;
  advance_paid: number;
  balance_due: number;
  payment_status: string;
  payment_method: string;
  payment: {
    status: string;
    mode: string;
    advancePaid: number;
    balanceDue: number;
    subtotal: number;
    tax: number;
    discount: number;
    grandTotal: number;
  };
  item_count: number;
  total_pieces: number;
  items: DevPreviewOrderItem[];
  garment_inspections: Record<string, unknown>;
  inspections: Record<string, unknown>;
  garment_barcodes: string[];
  photos: unknown[];
  customer_history: { items: DevPreviewOrderItem[] };
  intake_date: string;
  created_at: string;
}

/**
 * Returns `true` only when temporary preview is explicitly enabled via
 * `TEMP_DEV_PREVIEW_ENABLED = true` AND `VITE_ENABLE_DEMO_PREVIEW=true`
 * on localhost development runtime. Always `false` when disabled or in production.
 */
export function isDevLoginPreviewActive(): boolean {
  if (!TEMP_DEV_PREVIEW_ENABLED || !isDemoPreviewFlagEnabled()) return false;
  const isViteDev = typeof import.meta !== 'undefined' && import.meta.env?.DEV === true;
  const isViteProd = typeof import.meta !== 'undefined' && import.meta.env?.PROD === true;
  if (!isViteDev || isViteProd) return false;
  if (isProductionRuntime() || !isLocalhostRuntime()) return false;
  return true;
}

function buildOrderTimestamp(daysOffset: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysOffset);
  return dt.toISOString();
}

/**
 * Generates sample local-only orders for isolated development preview so UI screens
 * render without accessing production APIs or live Supabase data.
 */
export function createDevPreviewSampleOrders(): DevPreviewOrder[] {
  const todayIso = buildOrderTimestamp(0);
  const yesterdayIso = buildOrderTimestamp(-1);

  return [
    {
      id: 'ORD00091',
      order_id: 'ORD00091',
      order_number: 'ORD00091',
      work_number: 'ORD00091',
      order_type: 'Walk-In',
      intake_method: 'Walk-In',
      customer_name: 'Arun Kumar',
      mobile_number: '+91 98765 43210',
      alternate_phone: '',
      email: 'arun.sample@washdoor.local',
      address: '14 Anna Nagar, Ranipet',
      delivery_address: '14 Anna Nagar, Ranipet',
      service_category: 'Wash & Steam Press',
      service_type: 'Wash & Steam Press',
      preference: 'Wash & Steam Press',
      preference_notes: 'Sample preview order',
      order_notes: 'Sample preview order',
      special_instructions: 'Sample preview order',
      comments: 'Sample preview order',
      order_status: 'Order Received',
      status: 'Order Received',
      property_status: 'No',
      priority: 'Normal',
      progress: 25,
      subtotal: 420,
      discount: 0,
      discount_amount: 0,
      discount_pct: 0,
      taxable_amount: 420,
      gst_percentage: 5,
      cgst_amount: 10.5,
      sgst_amount: 10.5,
      igst_amount: 0,
      tax: 21,
      tax_amount: 21,
      total_amount: 441,
      grand_total: 441,
      advance_paid: 200,
      balance_due: 241,
      payment_status: 'Partially Paid',
      payment_method: 'UPI',
      payment: {
        status: 'Partially Paid',
        mode: 'UPI',
        advancePaid: 200,
        balanceDue: 241,
        subtotal: 420,
        tax: 21,
        discount: 0,
        grandTotal: 441,
      },
      item_count: 3,
      total_pieces: 3,
      items: [
        { id: 'prev-1', name: 'Shirt', serviceType: 'Wash & Steam Press', service: 'Wash & Steam Press', rate: 80, qty: 2, amount: 160, careNotes: 'Hanger pack' },
        { id: 'prev-2', name: 'Trousers', serviceType: 'Wash & Steam Press', service: 'Wash & Steam Press', rate: 260, qty: 1, amount: 260, careNotes: 'Light starch' },
      ],
      garment_inspections: {},
      inspections: {},
      garment_barcodes: [],
      photos: [],
      customer_history: {
        items: [
          { id: 'prev-1', name: 'Shirt', serviceType: 'Wash & Steam Press', service: 'Wash & Steam Press', rate: 80, qty: 2, amount: 160, careNotes: 'Hanger pack' },
          { id: 'prev-2', name: 'Trousers', serviceType: 'Wash & Steam Press', service: 'Wash & Steam Press', rate: 260, qty: 1, amount: 260, careNotes: 'Light starch' },
        ],
      },
      intake_date: todayIso,
      created_at: todayIso,
    },
    {
      id: 'ORD00090',
      order_id: 'ORD00090',
      order_number: 'ORD00090',
      work_number: 'ORD00090',
      order_type: 'On-Call',
      intake_method: 'On-Call',
      customer_name: 'Priya Devi',
      mobile_number: '+91 98765 43211',
      alternate_phone: '',
      email: 'priya.sample@washdoor.local',
      address: '28 Gandhi Road, Vellore',
      delivery_address: '28 Gandhi Road, Vellore',
      service_category: 'Dry Clean',
      service_type: 'Dry Clean',
      preference: 'Dry Clean',
      preference_notes: 'Delicate silk care',
      order_notes: 'Delicate silk care',
      special_instructions: 'Delicate silk care',
      comments: 'Delicate silk care',
      order_status: 'In Progress',
      status: 'In Progress',
      property_status: 'Yes',
      priority: 'Yes',
      progress: 50,
      subtotal: 650,
      discount: 0,
      discount_amount: 0,
      discount_pct: 0,
      taxable_amount: 650,
      gst_percentage: 5,
      cgst_amount: 16.25,
      sgst_amount: 16.25,
      igst_amount: 0,
      tax: 32.5,
      tax_amount: 32.5,
      total_amount: 682.5,
      grand_total: 682.5,
      advance_paid: 682.5,
      balance_due: 0,
      payment_status: 'Paid',
      payment_method: 'Card',
      payment: {
        status: 'Paid',
        mode: 'Card',
        advancePaid: 682.5,
        balanceDue: 0,
        subtotal: 650,
        tax: 32.5,
        discount: 0,
        grandTotal: 682.5,
      },
      item_count: 2,
      total_pieces: 2,
      items: [
        { id: 'prev-3', name: 'Silk Saree', serviceType: 'Dry Clean', service: 'Dry Clean', rate: 325, qty: 2, amount: 650, careNotes: 'Gentle cycle' },
      ],
      garment_inspections: {},
      inspections: {},
      garment_barcodes: [],
      photos: [],
      customer_history: {
        items: [
          { id: 'prev-3', name: 'Silk Saree', serviceType: 'Dry Clean', service: 'Dry Clean', rate: 325, qty: 2, amount: 650, careNotes: 'Gentle cycle' },
        ],
      },
      intake_date: todayIso,
      created_at: todayIso,
    },
    {
      id: 'ORD00089',
      order_id: 'ORD00089',
      order_number: 'ORD00089',
      work_number: 'ORD00089',
      order_type: 'Walk-In',
      intake_method: 'Walk-In',
      customer_name: 'Karthik R',
      mobile_number: '+91 98765 43212',
      alternate_phone: '',
      email: 'karthik.sample@washdoor.local',
      address: '91 Kellys Road, Ranipet',
      delivery_address: '91 Kellys Road, Ranipet',
      service_category: 'Steam Iron',
      service_type: 'Steam Iron',
      preference: 'Steam Iron',
      preference_notes: '',
      order_notes: '',
      special_instructions: '',
      comments: '',
      order_status: 'Ready',
      status: 'Ready',
      property_status: 'No',
      priority: 'Normal',
      progress: 75,
      subtotal: 240,
      discount: 0,
      discount_amount: 0,
      discount_pct: 0,
      taxable_amount: 240,
      gst_percentage: 5,
      cgst_amount: 6,
      sgst_amount: 6,
      igst_amount: 0,
      tax: 12,
      tax_amount: 12,
      total_amount: 252,
      grand_total: 252,
      advance_paid: 0,
      balance_due: 252,
      payment_status: 'Unpaid',
      payment_method: 'Cash',
      payment: {
        status: 'Unpaid',
        mode: 'Cash',
        advancePaid: 0,
        balanceDue: 252,
        subtotal: 240,
        tax: 12,
        discount: 0,
        grandTotal: 252,
      },
      item_count: 6,
      total_pieces: 6,
      items: [
        { id: 'prev-4', name: 'Formal Shirt', serviceType: 'Steam Iron', service: 'Steam Iron', rate: 40, qty: 6, amount: 240, careNotes: '' },
      ],
      garment_inspections: {},
      inspections: {},
      garment_barcodes: [],
      photos: [],
      customer_history: {
        items: [
          { id: 'prev-4', name: 'Formal Shirt', serviceType: 'Steam Iron', service: 'Steam Iron', rate: 40, qty: 6, amount: 240, careNotes: '' },
        ],
      },
      intake_date: yesterdayIso,
      created_at: yesterdayIso,
    },
    {
      id: 'ORD00088',
      order_id: 'ORD00088',
      order_number: 'ORD00088',
      work_number: 'ORD00088',
      order_type: 'Walk-In',
      intake_method: 'Walk-In',
      customer_name: 'Meena S',
      mobile_number: '+91 98765 43213',
      alternate_phone: '',
      email: 'meena.sample@washdoor.local',
      address: '5 Bypass Colony, Ranipet',
      delivery_address: '5 Bypass Colony, Ranipet',
      service_category: 'Wash & Fold',
      service_type: 'Wash & Fold',
      preference: 'Wash & Fold',
      preference_notes: '',
      order_notes: '',
      special_instructions: '',
      comments: '',
      order_status: 'Delivered',
      status: 'Delivered',
      property_status: 'No',
      priority: 'Normal',
      progress: 100,
      subtotal: 300,
      discount: 0,
      discount_amount: 0,
      discount_pct: 0,
      taxable_amount: 300,
      gst_percentage: 5,
      cgst_amount: 7.5,
      sgst_amount: 7.5,
      igst_amount: 0,
      tax: 15,
      tax_amount: 15,
      total_amount: 315,
      grand_total: 315,
      advance_paid: 315,
      balance_due: 0,
      payment_status: 'Paid',
      payment_method: 'Cash',
      payment: {
        status: 'Paid',
        mode: 'Cash',
        advancePaid: 315,
        balanceDue: 0,
        subtotal: 300,
        tax: 15,
        discount: 0,
        grandTotal: 315,
      },
      item_count: 5,
      total_pieces: 5,
      items: [
        { id: 'prev-5', name: 'Bed Sheet', serviceType: 'Wash & Fold', service: 'Wash & Fold', rate: 100, qty: 3, amount: 300, careNotes: '' },
      ],
      garment_inspections: {},
      inspections: {},
      garment_barcodes: [],
      photos: [],
      customer_history: {
        items: [
          { id: 'prev-5', name: 'Bed Sheet', serviceType: 'Wash & Fold', service: 'Wash & Fold', rate: 100, qty: 3, amount: 300, careNotes: '' },
        ],
      },
      intake_date: yesterdayIso,
      created_at: yesterdayIso,
    },
  ];
}

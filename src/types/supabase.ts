/**
 * Minimal Supabase row/contract types used by Washdoor services.
 * These are intentionally scoped to actual fields accessed in code.
 * Expand incrementally as strict typing migrates more modules.
 */

export interface SupabaseErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

export interface StaffMasterRow {
  id?: string | number | null;
  staff_id?: string | null;
  staff_name?: string | null;
  zone?: string | null;
  city?: string | null;
  phone?: string | null;
  role?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface PickupDeliveryMasterRow {
  id?: string | number | null;
  employee_id?: string | null;
  employee_name?: string | null;
  zone?: string | null;
  city?: string | null;
  phone?: string | null;
  vehicle_info?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface ProductRow {
  product_id?: string | null;
  item_code?: string | null;
  name?: string | null;
  category?: string | null;
  secondary_category?: string | null;
  base_price?: number | string | null;
  iron_price?: number | string | null;
  wash_price?: number | string | null;
  dry_clean_price?: number | string | null;
  unit?: string | null;
  is_active?: boolean | null;
  display_order?: number | null;
}

export interface OrderItemRow {
  item_id?: string | number | null;
  order_number?: string | null;
  work_id?: string | null;
  product_id?: string | null;
  product_name?: string | null;
  service_type?: string | null;
  rate?: number | string | null;
  quantity?: number | string | null;
  line_amount?: number | string | null;
  care_instructions?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface GarmentCardRow {
  card_id?: string | null;
  unit_index?: number | string | null;
  garment_tag_number?: string | null;
  barcode?: string | null;
  barcode_order_id?: string | null;
  barcode_generated_at?: string | null;
  [key: string]: unknown;
}

export interface GarmentPhotoRow {
  photo_id?: string | number | null;
  card_id?: string | null;
  work_id?: string | null;
  inspection_id?: string | number | null;
  photo_type?: string | null;
  caption?: string | null;
  photo_url?: string | null;
  storage_path?: string | null;
  [key: string]: unknown;
}

export interface CustomerWorkRow {
  work_id?: string | null;
  work_number?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  mobile_number?: string | null;
  alternate_phone?: string | null;
  email?: string | null;
  delivery_address?: string | null;
  work_status?: string | null;
  intake_method?: string | null;
  total_amount?: number | string | null;
  special_instructions?: string | null;
  internal_notes?: string | null;
  items?: unknown;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface CustomerAddressRow {
  id?: string | number | null;
  customer_id?: string | null;
  address?: string | null;
  city?: string | null;
  pincode?: string | null;
  label?: string | null;
  is_default?: boolean | null;
  [key: string]: unknown;
}

export interface ServiceResult<T> {
  data: T;
  error: string | null;
}

export interface MutationResult<T> {
  data: T | null;
  error: string | null;
}

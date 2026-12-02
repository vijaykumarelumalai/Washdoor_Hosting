// src/utils/ordersV2Helpers.ts
// Domain helpers shared by Orders v2 components and the legacy side edit panel.

export const toFiniteNumber = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const getRawOrderItems = (raw) => {
  if (!raw || typeof raw !== 'object') return [];
  if (Array.isArray(raw.items)) return raw.items;
  if (Array.isArray(raw.services_allocated)) return raw.services_allocated;
  if (Array.isArray(raw.services)) return raw.services;
  if (Array.isArray(raw.customer_history?.items)) return raw.customer_history.items;
  return [];
};

export const restoreOrderPricing = (normalized, raw) => {
  if (!normalized) return normalized;
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawItems = getRawOrderItems(source);
  const normalizedItems = Array.isArray(normalized.items) ? normalized.items : [];
  const sourceItems = rawItems.length ? rawItems : normalizedItems;

  const items = normalizedItems.map((item, idx) => {
    const rawItem = sourceItems.find((candidate, candidateIdx) => {
      const sameId = candidate?.id && item?.id && String(candidate.id) === String(item.id);
      const candidateName = String(candidate?.name || candidate?.service || candidate?.serviceType || '').toLowerCase();
      const itemName = String(item?.name || '').toLowerCase();
      return sameId || (candidateName && candidateName === itemName && candidateIdx === idx);
    }) || sourceItems[idx] || item;

    const qty = toFiniteNumber(item.qty ?? rawItem.qty ?? rawItem.quantity, 1);
    const rate = toFiniteNumber(
      item.rate ?? item.price ?? item.unit_price ?? rawItem.rate ?? rawItem.price ?? rawItem.unit_price,
      0
    );

    return {
      ...item,
      ...rawItem,
      id: item.id || rawItem.id || `${item.name || 'item'}_${idx}`,
      itemId: item.itemId || rawItem.itemId || rawItem.product_id || rawItem.item_id || item.name,
      qty,
      rate,
      price: rate,
      serviceType: item.serviceType || rawItem.serviceType || rawItem.service || '',
    };
  });

  const rawTotal = toFiniteNumber(source.total_amount ?? source.totalAmount ?? normalized.total_amount, 0);
  const normalizedSubtotal = toFiniteNumber(normalized.subtotal, 0);
  const sourceSubtotal = toFiniteNumber(
    source.subtotal ?? source.subtotal_amount ?? source.subtotalAmount,
    0
  );
  const savedSubtotal = normalizedSubtotal > 0 ? normalizedSubtotal : (sourceSubtotal > 0 ? sourceSubtotal : (rawTotal ? rawTotal / 1.05 : 0));

  const rawHistory = Array.isArray(source.activity_history) && source.activity_history.length > 0
    ? source.activity_history
    : (Array.isArray(source.audit_logs) && source.audit_logs.length > 0
      ? source.audit_logs
      : (Array.isArray(source.logs) && source.logs.length > 0
        ? source.logs
        : (normalized.activity_history || [])));

  const rawPaymentHistory = Array.isArray(source.payment_history) && source.payment_history.length > 0
    ? source.payment_history
    : (Array.isArray(source.paymentHistory) && source.paymentHistory.length > 0
      ? source.paymentHistory
      : (Array.isArray(source.payments) && source.payments.length > 0
        ? source.payments
        : (normalized.payment_history || [])));

  return {
    ...source,
    ...normalized,
    items,
    subtotal: savedSubtotal,
    discount_amount: toFiniteNumber(
      source.discount_amount ?? source.discountAmount ?? normalized.discount_amount,
      0
    ),
    gst_percentage: toFiniteNumber(source.gst_percentage ?? source.gstPercentage, 5),
    activity_history: rawHistory,
    audit_logs: rawHistory,
    payment_history: rawPaymentHistory,
  };
};

const normKey = (v) => String(v || '').trim().toLowerCase();

export const getServiceFilterKeys = (svc) => !svc
  ? []
  : [...new Set((svc.names || [svc.name]).map(normKey).filter(Boolean))];

export const getOrderServiceFilterValues = (raw) => {
  const vals = String(raw?.service_category || raw?.serviceCategory || '')
    .split(',')
    .map(normKey);
  vals.push(normKey(raw?.service_type || raw?.serviceType));
  [raw?.items, raw?.services_allocated, raw?.services].forEach((items) => {
    if (!Array.isArray(items)) return;
    items.forEach((item) => {
      vals.push(normKey(item?.serviceType || item?.service_type || item?.service || item?.category));
    });
  });
  return [...new Set(vals.filter(Boolean))];
};

export function normalizeOrdersV2Status(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'Order Received';

  if (value === 'other' || value.includes('cancel')) return 'Cancelled';
  if (value === 'ready for delvier' || value === 'ready for delivery' || value.includes('ready') || value.includes('billing')) return 'Ready';
  if (value === 'dfa' || value === 'dfa -card' || value.includes('dfa') || value.includes('deliver') || value.includes('complete')) return 'Delivered';
  if (value === 'order recived' || value.includes('receive') || value.includes('intake') || value === 'new' || value.includes('overdue')) return 'Order Received';
  if (
    value === 'landry in progress' ||
    value === 'laundry in progress' ||
    value.includes('progress') ||
    value.includes('wash') ||
    value.includes('iron') ||
    value.includes('process') ||
    value.includes('emer') ||
    value.includes('urgent') ||
    value === 'not cleared'
  ) return 'In Progress';

  return 'Order Received';
}

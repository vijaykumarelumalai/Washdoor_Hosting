// src/utils/customerMessageTemplates.ts
// Default & custom customer message templates for WhatsApp / SMS updates

export interface CustomerMessageTemplate {
  id: string;
  name: string;
  statusKey: string;
  body: string;
  isDefault?: boolean;
}

const STORAGE_KEY = 'washdoor_customer_msg_templates_v1';

export const DEFAULT_CUSTOMER_TEMPLATES: CustomerMessageTemplate[] = [
  {
    id: 'tpl_order_received',
    name: 'Order Received (Thank You)',
    statusKey: 'Order Received',
    isDefault: true,
    body: 'Thank you, {customer_name}! Your order {order_id} has been received on {date} at {time}. Weight: {weight} kg. Total: {amount}. We will keep you updated!',
  },
  {
    id: 'tpl_in_progress',
    name: 'Order In Progress',
    statusKey: 'In Progress',
    isDefault: true,
    body: 'Hi {customer_name}, your order {order_id} ({weight} kg) is currently in progress as of {date} at {time}. We will notify you once it is ready!',
  },
  {
    id: 'tpl_ready',
    name: 'Order Ready for Pickup / Delivery',
    statusKey: 'Ready',
    isDefault: true,
    body: 'Good news {customer_name}! Your order {order_id} is ready for pickup/delivery on {date} at {time}. Total amount: {amount}.',
  },
  {
    id: 'tpl_delivered',
    name: 'Order Delivered (Date & Time)',
    statusKey: 'Delivered',
    isDefault: true,
    body: 'Hi {customer_name}, your order {order_id} was delivered on {date} at {time}. Thank you for choosing Washdoor!',
  },
];

export function loadCustomerTemplates(): CustomerMessageTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_CUSTOMER_TEMPLATES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_CUSTOMER_TEMPLATES];
    }
    return parsed;
  } catch {
    return [...DEFAULT_CUSTOMER_TEMPLATES];
  }
}

export function saveCustomerTemplates(templates: CustomerMessageTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage errors
  }
}

export function upsertCustomerTemplate(
  template: Omit<CustomerMessageTemplate, 'id'> & { id?: string }
): CustomerMessageTemplate[] {
  const existing = loadCustomerTemplates();
  const id = template.id || `tpl_custom_${Date.now()}`;
  const idx = existing.findIndex((t) => t.id === id);
  const nextRecord: CustomerMessageTemplate = {
    ...template,
    id,
  };
  const updated =
    idx >= 0
      ? existing.map((t, i) => (i === idx ? nextRecord : t))
      : [...existing, nextRecord];
  saveCustomerTemplates(updated);
  return updated;
}

export function formatCustomerTemplateMessage(
  templateBody: string,
  vars: {
    orderId?: string;
    customerName?: string;
    weightKg?: string | number;
    amount?: string;
    date?: string;
    time?: string;
    status?: string;
  }
): string {
  const now = new Date();
  const dateStr =
    vars.date ||
    now.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  const timeStr =
    vars.time ||
    now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

  return templateBody
    .replace(/\{order_id\}/gi, vars.orderId || 'ORDER')
    .replace(/\{customer_name\}/gi, vars.customerName || 'Customer')
    .replace(/\{weight\}/gi, String(vars.weightKg ?? '0'))
    .replace(/\{amount\}/gi, vars.amount || '₹0.00')
    .replace(/\{date\}/gi, dateStr)
    .replace(/\{time\}/gi, timeStr)
    .replace(/\{status\}/gi, vars.status || 'Order Received');
}

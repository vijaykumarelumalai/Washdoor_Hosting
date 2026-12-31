import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CustomerType,
  GarmentSpriteRef,
  OrderStatus,
  OrdersNewScreenId,
  PaymentMethod,
  PaymentStatus,
  PosCartLine,
  PosCustomer,
  PosOrder,
  ServiceRateEntry,
} from '../types/orderTypes';
import { ORDER_STATUSES } from '../types/orderTypes';
import { buildInitialGarments } from '../utils/laundryWorkflow';
import {
  calculateLinesTotal,
  createDefaultRates,
  getServiceTitle,
  normalizeRateBook,
  roundAmount,
  updateOrderInList,
} from '../utils/pricingCalculator';

const STORAGE_PREFIX = 'washdoor_orders_new_v1_';

function useLocalStorageState<T>(
  key: string,
  initialValue: T | (() => T)
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    } catch {
      // Ignore storage read errors in restricted environments
    }
    return typeof initialValue === 'function'
      ? (initialValue as () => T)()
      : initialValue;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch {
      // Ignore storage write errors
    }
  }, [key, value]);

  return [value, setValue];
}

export interface CheckoutPayload {
  payment: PaymentStatus;
  method: PaymentMethod;
  customerType: CustomerType;
  customerOverride?: PosCustomer;
  assignedDriver?: string;
  selectedAddressLabel?: string;
  selectedAddressText?: string;
  pickupDate?: string;
  pickupTime?: string;
  delivery?: string;
  notes?: string;
}

export interface CustomCatalogItem {
  id: string;
  s: number;
  name: string;
  price: number;
  photo: GarmentSpriteRef;
  allServices?: boolean;
}

export interface LoadedOrderMeta {
  id: string;
  person: PosCustomer;
  delivery?: string;
  notes?: string;
  assignedDriver?: string;
  payment: PaymentStatus;
  method: PaymentMethod;
  gstPercent?: number;
}

export interface OrdersNewStore {
  activeScreen: OrdersNewScreenId;
  setActiveScreen: (screen: OrdersNewScreenId) => void;
  selectedService: number;
  selectService: (index: number) => void;
  express: boolean;
  setExpress: (value: boolean) => void;
  editingLine: PosCartLine | null;
  setEditingLine: (line: PosCartLine | null) => void;
  editRevision: number;
  rates: ServiceRateEntry[];
  rateBook: ServiceRateEntry[];
  saveRates: (nextRates: ServiceRateEntry[]) => void;
  resetRates: () => void;
  orders: PosOrder[];
  customers: PosCustomer[];
  customItems: CustomCatalogItem[];
  addCustomCatalogItem: (item: Omit<CustomCatalogItem, 'id'>) => void;
  removeCustomCatalogItem: (id: string) => void;
  cart: PosCartLine[];
  selectedCustomerPhone: string;
  selectedCustomer: PosCustomer;
  orderCustomerType: CustomerType;
  setOrderCustomerType: (type: CustomerType) => void;
  selectedAddressLabel: string;
  selectedAddressText: string;
  setOrderAddress: (label: string, text: string) => void;
  pickupDate: string;
  pickupTime: string;
  setOrderPickupSchedule: (date: string, time: string) => void;
  discount: number;
  subtotal: number;
  appliedDiscount: number;
  totalDue: number;
  addToCart: (line: PosCartLine) => void;
  updateCartLines: (nextCart: PosCartLine[]) => void;
  clearCartAndCustomer: () => void;
  selectCustomerForOrder: (
    customer: PosCustomer,
    customerType?: CustomerType,
    addressLabel?: string,
    addressText?: string,
    pickupDate?: string,
    pickupTime?: string
  ) => void;
  addCustomer: (customer: PosCustomer) => { ok: boolean; error?: string };
  updateCustomer: (originalPhone: string, customer: PosCustomer) => { ok: boolean; error?: string };
  deleteCustomer: (phone: string) => void;
  applyDiscount: (amount: number) => void;
  loadedOrderMeta: LoadedOrderMeta | null;
  editingOrderId: string | null;
  clearLoadedOrderMeta: () => void;
  loadOrderIntoPos: (order: PosOrder) => void;
  placeOrder: (payload: CheckoutPayload) => PosOrder;
  updateOrder: (
    id: string,
    data: Partial<PosOrder>
  ) => void;
  deleteOrder: (id: string) => void;
}

export function useOrdersNewStore(): OrdersNewStore {
  const [activeScreen, setActiveScreen] = useState<OrdersNewScreenId>('new-order');
  const [selectedService, setSelectedService] = useState<number>(0);
  const [express, setExpress] = useState<boolean>(false);
  const [editingLine, setEditingLine] = useState<PosCartLine | null>(null);
  const [editRevision, setEditRevision] = useState<number>(0);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);

  // Temporary frontend-only persisted state (isolated from backend APIs)
  const [orders, setOrders] = useLocalStorageState<PosOrder[]>('orders', []);

  useEffect(() => {
    const seen = new Map<string, number>();
    let hasDuplicates = false;
    for (const o of orders) {
      const phone = o.person?.phone?.trim();
      if (!phone || o.status === 'Cancelled') continue;
      const key = `${phone}::${o.day}`;
      if (seen.has(key)) {
        hasDuplicates = true;
        break;
      }
      seen.set(key, 1);
    }
    if (!hasDuplicates) return;

    const mergedIdxByKey = new Map<string, number>();
    const result: PosOrder[] = [];
    for (const o of orders) {
      const phone = o.person?.phone?.trim();
      if (!phone || o.status === 'Cancelled') {
        result.push(o);
        continue;
      }
      const key = `${phone}::${o.day}`;
      const existingIdx = mergedIdxByKey.get(key);
      if (existingIdx === undefined) {
        mergedIdxByKey.set(key, result.length);
        result.push(o);
      } else {
        const existing = result[existingIdx];
        const existingHist = existing.statusHistory?.length
          ? existing.statusHistory
          : [{ status: existing.status, at: existing.time, note: `New order placed (${existing.customerType || 'Walk-in'})` }];
        const olderHist = o.statusHistory?.length
          ? o.statusHistory
          : [{ status: o.status, at: o.time, note: `New order placed (${o.customerType || 'Walk-in'})` }];
        const mergedHist = [
          ...olderHist,
          ...existingHist.map((h, i) =>
            i === 0 && h.note?.startsWith('New order')
              ? { ...h, note: `Service Updated · ${existing.cart.map((c) => `${c.name} (${c.qty} pcs)`).join(', ')}` }
              : h
          ),
        ];
        result[existingIdx] = { ...existing, statusHistory: mergedHist };
      }
    }
    setOrders(result);
  }, [orders, setOrders]);
  const [customers, setCustomers] = useLocalStorageState<PosCustomer[]>('customers', []);
  const [customItems, setCustomItems] = useLocalStorageState<CustomCatalogItem[]>(
    'custom_items',
    []
  );
  const [rates, setRates] = useLocalStorageState<ServiceRateEntry[]>(
    'rates',
    createDefaultRates
  );
  const [cart, setCart] = useLocalStorageState<PosCartLine[]>('cart', []);
  const [selectedCustomerPhone, setSelectedCustomerPhone] = useLocalStorageState<string>(
    'customer',
    ''
  );
  const [orderCustomerType, setOrderCustomerType] =
    useLocalStorageState<CustomerType>('customer_type', 'Walk-in');
  const [selectedAddressLabel, setSelectedAddressLabel] =
    useLocalStorageState<string>('address_label', '');
  const [selectedAddressText, setSelectedAddressText] =
    useLocalStorageState<string>('address_text', '');
  const [loadedOrderMeta, setLoadedOrderMeta] = useState<LoadedOrderMeta | null>(null);
  const [pickupDate, setPickupDate] =
    useLocalStorageState<string>('pickup_date', '');
  const [pickupTime, setPickupTime] =
    useLocalStorageState<string>('pickup_time', '');
  const [discount, setDiscount] = useLocalStorageState<number>('discount', 0);

  const rateBook = useMemo(() => normalizeRateBook(rates), [rates]);

  const selectedCustomer = useMemo<PosCustomer>(() => {
    const found = customers.find((c) => c.phone === selectedCustomerPhone);
    if (found) return found;
    return {
      name:
        orderCustomerType === 'On-Call'
          ? 'On-Call customer'
          : 'Walk-in customer',
      phone: '',
      customerType: orderCustomerType,
    };
  }, [customers, orderCustomerType, selectedCustomerPhone]);

  const subtotal = useMemo(() => calculateLinesTotal(cart), [cart]);
  const appliedDiscount = useMemo(
    () => Math.min(discount, subtotal),
    [discount, subtotal]
  );
  const totalDue = useMemo(
    () => roundAmount(subtotal - appliedDiscount),
    [subtotal, appliedDiscount]
  );

  const updateCartLines = useCallback(
    (nextCart: PosCartLine[]) => {
      if (editingLine && !nextCart.includes(editingLine)) {
        setEditingLine(null);
      }
      setCart(nextCart);
      setDiscount((prev) => Math.min(prev, calculateLinesTotal(nextCart)));
    },
    [editingLine, setCart, setDiscount]
  );

  const clearCartAndCustomer = useCallback(() => {
    setEditingLine(null);
    setEditRevision((n) => n + 1);
    setEditingOrderId(null);
    setCart([]);
    setDiscount(0);
    setSelectedCustomerPhone('');
    setOrderCustomerType('Walk-in');
    setSelectedAddressLabel('');
    setSelectedAddressText('');
    setPickupDate('');
    setPickupTime('');
    setExpress(false);
  }, [
    setCart,
    setDiscount,
    setOrderCustomerType,
    setPickupDate,
    setPickupTime,
    setSelectedAddressLabel,
    setSelectedAddressText,
    setSelectedCustomerPhone,
  ]);

  const selectService = useCallback((index: number) => {
    setEditingLine(null);
    setSelectedService(index);
    setExpress(false);
  }, []);

  const addToCart = useCallback(
    (line: PosCartLine) => {
      const existingIndex = line.w
        ? editingLine
          ? cart.indexOf(editingLine)
          : -1
        : cart.findIndex(
            (existing) =>
              existing.s === line.s &&
              !existing.w &&
              existing.i === line.i &&
              Boolean(existing.fast) === Boolean(line.fast) &&
              existing.price === line.price &&
              existing.name === line.name
          );

      if (line.w) {
        setEditingLine(null);
        setEditRevision((n) => n + 1);
      }

      if (existingIndex < 0) {
        setCart([...cart, line]);
      } else {
        const nextCart = cart.map((existing, idx) => {
          if (idx !== existingIndex) return existing;
          if (line.w) {
            return { ...line, fast: existing.fast };
          }
          return { ...existing, qty: Math.min(999, existing.qty + 1) };
        });
        updateCartLines(nextCart);
      }
    },
    [cart, editingLine, setCart, updateCartLines]
  );

  const addCustomCatalogItem = useCallback(
    (item: Omit<CustomCatalogItem, 'id'>) => {
      const newItem: CustomCatalogItem = {
        ...item,
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setCustomItems((prev) => [newItem, ...prev]);
    },
    [setCustomItems]
  );

  const removeCustomCatalogItem = useCallback(
    (id: string) => {
      setCustomItems((prev) => prev.filter((item) => item.id !== id));
    },
    [setCustomItems]
  );

  const setOrderAddress = useCallback(
    (label: string, text: string) => {
      setSelectedAddressLabel(label);
      setSelectedAddressText(text);
    },
    [setSelectedAddressLabel, setSelectedAddressText]
  );

  const setOrderPickupSchedule = useCallback(
    (date: string, time: string) => {
      setPickupDate(date);
      setPickupTime(time);
    },
    [setPickupDate, setPickupTime]
  );

  const selectCustomerForOrder = useCallback(
    (
      customer: PosCustomer,
      customerType?: CustomerType,
      addressLabel?: string,
      addressText?: string,
      nextPickupDate?: string,
      nextPickupTime?: string
    ) => {
      const resolvedType =
        customerType ?? customer.customerType ?? (customer.phone ? 'Regular' : 'Walk-in');
      setSelectedCustomerPhone(customer.phone);
      setOrderCustomerType(resolvedType);
      const defaultAddr =
        addressText ??
        ([customer.address, customer.city, customer.pincode].filter(Boolean).join(', ') || '');
      setSelectedAddressLabel(addressLabel ?? (defaultAddr ? 'Primary' : ''));
      setSelectedAddressText(defaultAddr);
      if (resolvedType === 'On-Call') {
        if (nextPickupDate !== undefined) setPickupDate(nextPickupDate);
        if (nextPickupTime !== undefined) setPickupTime(nextPickupTime);
      } else {
        setPickupDate('');
        setPickupTime('');
      }
    },
    [
      setOrderCustomerType,
      setPickupDate,
      setPickupTime,
      setSelectedAddressLabel,
      setSelectedAddressText,
      setSelectedCustomerPhone,
    ]
  );

  const addCustomer = useCallback(
    (customer: PosCustomer): { ok: boolean; error?: string } => {
      if (customers.some((c) => c.phone === customer.phone)) {
        return {
          ok: false,
          error: 'Mobile number already exists. Please select the saved customer.',
        };
      }
      setCustomers([...customers, customer]);
      return { ok: true };
    },
    [customers, setCustomers]
  );

  const updateCustomer = useCallback(
    (originalPhone: string, customer: PosCustomer): { ok: boolean; error?: string } => {
      if (
        customer.phone !== originalPhone &&
        customers.some((c) => c.phone === customer.phone)
      ) {
        return {
          ok: false,
          error: 'Another customer already uses this mobile number.',
        };
      }
      setCustomers((prev) =>
        prev.map((c) => (c.phone === originalPhone ? customer : c))
      );
      if (selectedCustomerPhone === originalPhone) {
        setSelectedCustomerPhone(customer.phone);
      }
      return { ok: true };
    },
    [customers, selectedCustomerPhone, setCustomers, setSelectedCustomerPhone]
  );

  const deleteCustomer = useCallback(
    (phone: string) => {
      setCustomers((prev) => prev.filter((c) => c.phone !== phone));
      if (selectedCustomerPhone === phone) {
        setSelectedCustomerPhone('');
        setOrderCustomerType('Walk-in');
        setSelectedAddressLabel('');
        setSelectedAddressText('');
        setPickupDate('');
        setPickupTime('');
      }
    },
    [selectedCustomerPhone, setCustomers, setSelectedCustomerPhone, setOrderCustomerType,
      setSelectedAddressLabel, setSelectedAddressText, setPickupDate, setPickupTime]
  );

  const applyDiscount = useCallback(
    (amount: number) => {
      setDiscount(roundAmount(Math.max(0, Math.min(amount, subtotal))));
    },
    [setDiscount, subtotal]
  );

  const clearLoadedOrderMeta = useCallback(() => {
    setLoadedOrderMeta(null);
  }, []);

  const loadOrderIntoPos = useCallback(
    (order: PosOrder) => {
      const orderNote = order.notes?.trim() ?? '';
      const hasAnyPieceNote = order.cart.some((c) =>
        (c.pieces ?? []).some((p) => Boolean(p.note?.trim()))
      );
      let seededOrderNote = false;
      const hydratedCart = order.cart.map((c) => {
        const clonedPieces = c.pieces ? c.pieces.map((p) => ({ ...p })) : undefined;
        if (orderNote && !hasAnyPieceNote && !seededOrderNote && !c.w) {
          seededOrderNote = true;
          const basePieces =
            clonedPieces && clonedPieces.length > 0
              ? clonedPieces
              : [{ color: '', stains: [], damages: [], note: '', photos: [], spots: {} }];
          basePieces[0] = { ...basePieces[0], note: orderNote };
          return { ...c, pieces: basePieces };
        }
        return { ...c, ...(clonedPieces ? { pieces: clonedPieces } : {}) };
      });
      setCart(hydratedCart);
      setEditingOrderId(order.id);
      selectCustomerForOrder(
        order.person,
        order.customerType,
        order.selectedAddressLabel,
        order.selectedAddressText,
        order.pickupDate,
        order.pickupTime
      );
      setDiscount(order.off || 0);
      setLoadedOrderMeta({
        id: order.id,
        person: order.person,
        delivery: order.delivery,
        notes: order.notes,
        assignedDriver: order.assignedDriver,
        payment: order.payment,
        method: order.method,
        gstPercent: order.gstPercent,
      });
      setActiveScreen('new-order');
    },
    [selectCustomerForOrder, setActiveScreen, setCart, setDiscount]
  );

  const placeOrder = useCallback(
    (payload: CheckoutPayload): PosOrder => {
      const now = new Date();
      const nowStr = now.toLocaleString('en-IN');
      const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
      const pieceNotes = cart.flatMap((line) =>
        (line.pieces ?? [])
          .map((p, idx) =>
            p.note?.trim()
              ? line.qty > 1
                ? `${line.name} #${idx + 1}: ${p.note.trim()}`
                : p.note.trim()
              : ''
          )
          .filter(Boolean)
      );
      const combinedNotes =
        Array.from(new Set([payload.notes?.trim(), ...pieceNotes].filter(Boolean))).join(' · ') || undefined;

      const serviceCounts = new Map<string, number>();
      let totalPiecesCount = 0;
      cart.forEach((line) => {
        const svc = getServiceTitle(line.s);
        const count = line.w ? Math.max(1, Object.values(line.extra ?? {}).reduce((a, b) => a + b, 0) || 1) : line.qty;
        serviceCounts.set(svc, (serviceCounts.get(svc) ?? 0) + count);
        totalPiecesCount += count;
      });
      const serviceSummary = `${Array.from(serviceCounts.entries())
        .map(([svc, count]) => `${svc} (${count} pcs)`)
        .join(', ')} total = ${totalPiecesCount} pcs`;

      const existingOrder = editingOrderId ? orders.find((o) => o.id === editingOrderId) : undefined;
      if (existingOrder) {
        const prevHistory = existingOrder.statusHistory?.length
          ? existingOrder.statusHistory
          : [{ status: existingOrder.status, at: existingOrder.time, note: `New order placed (${existingOrder.customerType || 'Walk-in'})` }];
        const updatedOrder: PosOrder = {
          ...existingOrder,
          person: payload.customerOverride ?? selectedCustomer,
          customerType: payload.customerType,
          selectedAddressLabel: payload.selectedAddressLabel || selectedAddressLabel || undefined,
          selectedAddressText: payload.selectedAddressText || selectedAddressText || undefined,
          pickupDate:
            payload.customerType === 'On-Call'
              ? payload.pickupDate || pickupDate || undefined
              : undefined,
          pickupTime:
            payload.customerType === 'On-Call'
              ? payload.pickupTime || pickupTime || undefined
              : undefined,
          assignedDriver: payload.assignedDriver?.trim() || existingOrder.assignedDriver || undefined,
          cart: [...cart],
          subtotal,
          off: appliedDiscount,
          due: totalDue,
          payment: payload.payment,
          method: payload.method,
          delivery: payload.delivery || undefined,
          notes: combinedNotes,
          garments: buildInitialGarments(existingOrder.id, cart),
          history: [
            ...(existingOrder.history ?? []),
            `${nowStr}: Service Updated (${serviceSummary})`,
          ],
          statusHistory: [
            ...prevHistory,
            {
              status: existingOrder.status,
              at: nowStr,
              note: `Service Updated · ${serviceSummary}`,
            },
          ],
        };
        setOrders((prev) => prev.map((o) => (o.id === existingOrder.id ? updatedOrder : o)));
        clearCartAndCustomer();
        return updatedOrder;
      }

      const nextSeq =
        orders.reduce((max, o) => {
          const m = /^ORD(\d+)$/.exec(o.id);
          return m ? Math.max(max, Number(m[1])) : max;
        }, 0) + 1;
      const id = `ORD${String(nextSeq).padStart(5, '0')}`;
      const newOrder: PosOrder = {
        id,
        person: payload.customerOverride ?? selectedCustomer,
        customerType: payload.customerType,
        selectedAddressLabel: payload.selectedAddressLabel || selectedAddressLabel || undefined,
        selectedAddressText: payload.selectedAddressText || selectedAddressText || undefined,
        pickupDate:
          payload.customerType === 'On-Call'
            ? payload.pickupDate || pickupDate || undefined
            : undefined,
        pickupTime:
          payload.customerType === 'On-Call'
            ? payload.pickupTime || pickupTime || undefined
            : undefined,
        assignedDriver: payload.assignedDriver?.trim() || undefined,
        cart: [...cart],
        subtotal,
        off: appliedDiscount,
        due: totalDue,
        payment: payload.payment,
        method: payload.method,
        delivery: payload.delivery || undefined,
        notes: combinedNotes,
        status: ORDER_STATUSES[0],
        time: nowStr,
        day: today,
        history: [`${nowStr}: Order created (${ORDER_STATUSES[0]})`],
        garments: buildInitialGarments(id, cart),
        statusHistory: [
          {
            status: ORDER_STATUSES[0],
            at: nowStr,
            note: `New order placed (${payload.customerType || 'Walk-in'})`,
          },
        ],
      };
      setOrders((prev) => [newOrder, ...prev]);
      clearCartAndCustomer();
      return newOrder;
    },
    [
      appliedDiscount,
      cart,
      clearCartAndCustomer,
      editingOrderId,
      orders,
      pickupDate,
      pickupTime,
      selectedAddressLabel,
      selectedAddressText,
      selectedCustomer,
      setOrders,
      subtotal,
      totalDue,
    ]
  );

  const updateOrder = useCallback(
    (id: string, data: Partial<PosOrder>) => {
      setOrders((prev) =>
        updateOrderInList(
          prev,
          id,
          data as Partial<{ status: OrderStatus; payment: PaymentStatus; method: PaymentMethod }>
        ).map((o) => (o.id === id ? { ...o, ...data } : o))
      );
    },
    [setOrders]
  );

  const deleteOrder = useCallback(
    (id: string) => {
      setOrders((prev) => prev.filter((o) => o.id !== id));
    },
    [setOrders]
  );

  const saveRates = useCallback(
    (nextRates: ServiceRateEntry[]) => {
      setRates(nextRates);
    },
    [setRates]
  );

  const resetRates = useCallback(() => {
    setRates(createDefaultRates());
  }, [setRates]);

  return {
    activeScreen,
    setActiveScreen,
    selectedService,
    selectService,
    express,
    setExpress,
    editingLine,
    setEditingLine,
    editRevision,
    rates,
    rateBook,
    saveRates,
    resetRates,
    orders,
    customers,
    customItems,
    addCustomCatalogItem,
    removeCustomCatalogItem,
    cart,
    selectedCustomerPhone,
    selectedCustomer,
    orderCustomerType,
    setOrderCustomerType,
    selectedAddressLabel,
    selectedAddressText,
    setOrderAddress,
    pickupDate,
    pickupTime,
    setOrderPickupSchedule,
    discount,
    subtotal,
    appliedDiscount,
    totalDue,
    addToCart,
    updateCartLines,
    clearCartAndCustomer,
    selectCustomerForOrder,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    applyDiscount,
    loadedOrderMeta,
    editingOrderId,
    clearLoadedOrderMeta,
    loadOrderIntoPos,
    placeOrder,
    updateOrder,
    deleteOrder,
  };
}

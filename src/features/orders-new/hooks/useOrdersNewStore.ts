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

  // Temporary frontend-only persisted state (isolated from backend APIs)
  const [orders, setOrders] = useLocalStorageState<PosOrder[]>('orders', []);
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
        id: `custom-${Date.now()}`,
      };
      setCustomItems((prev) => [newItem, ...prev]);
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

  const placeOrder = useCallback(
    (payload: CheckoutPayload): PosOrder => {
      const now = new Date();
      const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
      const id = `ORD${String(orders.length + 1).padStart(5, '0')}`;
      const newOrder: PosOrder = {
        id,
        person: selectedCustomer,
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
        notes: payload.notes?.trim() || undefined,
        status: ORDER_STATUSES[0],
        time: now.toLocaleString('en-IN'),
        day: today,
        history: [`${now.toLocaleString('en-IN')}: Order created (${ORDER_STATUSES[0]})`],
        garments: buildInitialGarments(id, cart),
        statusHistory: [
          {
            status: ORDER_STATUSES[0],
            at: now.toLocaleString('en-IN'),
            note: 'New order received',
          },
        ],
      };
      setOrders([newOrder, ...orders]);
      clearCartAndCustomer();
      return newOrder;
    },
    [
      appliedDiscount,
      cart,
      clearCartAndCustomer,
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
    placeOrder,
    updateOrder,
    deleteOrder,
  };
}

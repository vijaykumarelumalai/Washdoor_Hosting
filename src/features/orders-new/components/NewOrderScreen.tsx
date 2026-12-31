import Snackbar from '@mui/material/Snackbar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
  alpha,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import BoltIcon from '@mui/icons-material/Bolt';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CheckroomIcon from '@mui/icons-material/Checkroom';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DryCleaningIcon from '@mui/icons-material/DryCleaning';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HomeIcon from '@mui/icons-material/Home';
import IronIcon from '@mui/icons-material/Iron';
import LocalLaundryServiceIcon from '@mui/icons-material/LocalLaundryService';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import PercentIcon from '@mui/icons-material/Percent';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import PhoneInTalkOutlinedIcon from '@mui/icons-material/PhoneInTalkOutlined';
import ScaleIcon from '@mui/icons-material/Scale';
import SearchIcon from '@mui/icons-material/Search';
import ShoppingBasketOutlinedIcon from '@mui/icons-material/ShoppingBasketOutlined';
import SnowshoeingIcon from '@mui/icons-material/Snowshoeing';
import WavesIcon from '@mui/icons-material/Waves';
import { ItemPhoto } from './ItemPhoto';
import { ItemInspectorDrawer, type ItemInspectorResult } from './ItemInspectorDrawer';
import { QuantityStepper } from './QuantityStepper';
import { WeightLoadEditor } from './WeightLoadEditor';
import {
  AddCustomerDialog,
  CheckoutDialog,
  ChooseCustomerDialog,
  ClearOrderDialog,
  CustomItemDialog,
  DiscountDialog,
  OnCallPickupDialog,
  OrderDetailsDialog,
} from './OrdersNewDialogs';
import { LaundryProcessDialog } from './LaundryProcessDialog';
import ServiceTypeSelect from '@/components/ServiceTypeSelect';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PieceRateMap, PosCartLine, PosCustomer } from '../types/orderTypes';
import {
  calculateLineCost,
  FOLDPOS_ITEMS,
  FOLDPOS_SERVICES,
  formatMoney,
  getCartTotalCount,
  getServiceTitle,
  getServiceUnitLabel,
  isWeightBasedService,
} from '../utils/pricingCalculator';



const SERVICE_ICONS = [
  IronIcon,
  WavesIcon,
  LocalLaundryServiceIcon,
  ScaleIcon,
  CheckroomIcon,
  DryCleaningIcon,
  SnowshoeingIcon,
  HomeIcon,
];

const SERVICE_COLORS: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: '#e6f0ff', fg: '#1a56db' },
  { bg: '#ddf7f5', fg: '#07988e' },
  { bg: '#f0eaff', fg: '#8252e2' },
  { bg: '#ffeedc', fg: '#e58027' },
  { bg: '#ffe9f1', fg: '#da5281' },
  { bg: '#e4f6ff', fg: '#098ac8' },
  { bg: '#ffefdf', fg: '#c77024' },
  { bg: '#e1f6e9', fg: '#19965f' },
];

const CATEGORY_FILTERS: ReadonlyArray<{ id: string; label: string; keywords: readonly string[] }> = [
  { id: 'All', label: 'All', keywords: [] },
  {
    id: 'Men',
    label: 'Men',
    keywords: ['shirt', 't-shirt', 'polo', 'kurta', 'pant', 'jeans', 'trouser', 'track', 'cargo', 'shorts', 'suit', 'blazer', 'jacket', 'coat', 'waistcoat', 'sherwani', 'sweater', 'hoodie', 'sweatshirt', 'dhoti', 'lungi', 'pyjama', 'vest', 'tie', 'bermuda', 'boxer', 'underwear', 'formal'],
  },
  {
    id: 'Women',
    label: 'Women',
    keywords: ['saree', 'petticoat', 'blouse', 'kurti', 'salwar', 'kameez', 'chudi', 'churidar', 'leggings', 'palazzo', 'dupatta', 'stole', 'shawl', 'lehenga', 'gown', 'dress', 'skirt', 'top', 'nighty', 'jumpsuit', 'cardigan', 'burqa', 'bra'],
  },
  {
    id: 'Kids',
    label: 'Kids',
    keywords: ['kids', 'school', 'uniform', 'frock', 'baby', 'soft toy'],
  },
  {
    id: 'Shoes',
    label: 'Shoes',
    keywords: ['shoe', 'shoes', 'sneaker', 'boot', 'sandal', 'slipper'],
  },
  {
    id: 'Household',
    label: 'Household',
    keywords: ['bedsheet', 'bed cover', 'blanket', 'quilt', 'duvet', 'mattress', 'pillow', 'cushion', 'sofa', 'chair', 'table cloth', 'curtain', 'towel', 'napkin', 'mat', 'carpet'],
  },
];

export interface NewOrderScreenProps {
  store: OrdersNewStore;
  currencySymbol: string;
  editingOrder?: any | null;
  onSaveEditedOrder?: (updatedOrder: any) => void;
  onCloseEdit?: () => void;
  showToast?: (msg: string) => void;
}

export const NewOrderScreen: React.FC<NewOrderScreenProps> = ({
  store,
  currencySymbol,
  editingOrder = null,
  onSaveEditedOrder,
  onCloseEdit,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [orderPanelTab, setOrderPanelTab] = useState<'Items' | 'Details' | 'Payment'>('Items');
  const [orderType, setOrderType] = useState<'Store pickup' | 'Home delivery'>('Store pickup');
  const [deliveryDate, setDeliveryDate] = useState<string>('');
  const [deliverySlot, setDeliverySlot] = useState<string>('');
  const [deliveryPartner, setDeliveryPartner] = useState<string>('Own Rider');
  const [deliveryCharges, setDeliveryCharges] = useState<number>(0);
  const [deliveryInstructions, setDeliveryInstructions] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [deliverTogether, setDeliverTogether] = useState<boolean>(true);
  const [urgentOrder, setUrgentOrder] = useState<boolean>(false);
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [extraTreatments, setExtraTreatments] = useState<number>(0);
  const [gstPercent, setGstPercent] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Card'>('Cash');
  const [isMarkedPaid, setIsMarkedPaid] = useState<boolean>(false);
  const [openCards, setOpenCards] = useState<Record<'customer' | 'delivery' | 'options' | 'bill' | 'payment', boolean>>({
    customer: true,
    delivery: true,
    options: true,
    bill: true,
    payment: true,
  });
  const toggleCard = (key: keyof typeof openCards) =>
    setOpenCards((prev) => ({ ...prev, [key]: !prev[key] }));
  const [quickCustomerName, setQuickCustomerName] = useState<string>(store.selectedCustomer.name);
  const [quickCustomerPhone, setQuickCustomerPhone] = useState<string>(store.selectedCustomerPhone);
  const [editingCustomer, setEditingCustomer] = useState<PosCustomer | null>(null);
  const [customerNotice, setCustomerNotice] = useState<string>('');
  const [liveStatus, setLiveStatus] = useState<string>('Order Received');
  const [laundryProcessOpen, setLaundryProcessOpen] = useState<boolean>(false);
  const [processUpdates, setProcessUpdates] = useState<Record<string, any>>({});

  useEffect(() => {
    setQuickCustomerName(store.selectedCustomer?.name || '');
    setQuickCustomerPhone(store.selectedCustomerPhone || '');
  }, [store.selectedCustomer?.name, store.selectedCustomerPhone]);

  // Hydrate existing order items & info when editingOrder is passed from POSModule
  useEffect(() => {
    if (!editingOrder) return;
    const rawStatus = String(editingOrder.order_status || editingOrder.status || 'Order Received');
    setLiveStatus(rawStatus);
    setProcessUpdates({});

    const rawItems = editingOrder.customer_history?.items || editingOrder.items || [];
    const hydratedCart: PosCartLine[] = (Array.isArray(rawItems) ? rawItems : []).map((it: any, idx: number) => {
      const qty = Number(it.qty || it.quantity || it.count || 1) || 1;
      const price = Number(it.price || it.unit_price || it.rate || 15) || 0;
      const svcLabel = it.serviceType || it.service || editingOrder.service_category || 'Laundry';
      const itemName = it.name || it.item_name || `Item ${idx + 1}`;
      const matchedItemIdx = FOLDPOS_ITEMS.findIndex(
        (f) => String(f || '').toLowerCase() === String(itemName || '').toLowerCase()
      );
      return {
        name: itemName,
        price,
        qty,
        s: typeof it.s === 'number' ? it.s : 0,
        i: matchedItemIdx >= 0 ? matchedItemIdx : (typeof it.i === 'number' ? it.i : 0),
        serviceType: svcLabel,
        detail: `${svcLabel} · ${formatMoney(price, currencySymbol)} each`,
      } as PosCartLine & { serviceType?: string };
    });

    store.updateCartLines(hydratedCart);
    const custName = editingOrder.customer_name || editingOrder.customer?.customer_name || 'Walk-in customer';
    const rawPhone = String(editingOrder.mobile_number || editingOrder.customer?.mobile_number || '');
    const normalizedPhone = rawPhone.replace(/\D/g, '').slice(-10);
    const custAddr = editingOrder.address || editingOrder.delivery_address || editingOrder.customer?.address || '';
    const isOnCall = String(editingOrder.order_type || '').toLowerCase().includes('call');
    const resolvedCustomerType = isOnCall ? 'On-Call' : 'Walk-in';
    store.selectCustomerForOrder(
      {
        name: custName,
        phone: normalizedPhone,
        address: custAddr,
        customerType: resolvedCustomerType,
      },
      resolvedCustomerType,
      'Delivery',
      custAddr
    );
    setQuickCustomerName(custName);
    setQuickCustomerPhone(normalizedPhone);
    setOrderNotes(editingOrder.comments || editingOrder.notes || editingOrder.order_notes || '');
  }, [editingOrder]);
  useEffect(() => {
    const meta = store.loadedOrderMeta;
    if (!meta) return;
    setQuickCustomerName(meta.person.name);
    setQuickCustomerPhone(meta.person.phone);
    setOrderType(meta.delivery?.toLowerCase().includes('home delivery') ? 'Home delivery' : 'Store pickup');
    if (meta.assignedDriver) setDeliveryPartner(meta.assignedDriver);
    const hasPieceNote = store.cart.some((c) => (c.pieces ?? []).some((p) => Boolean(p.note?.trim())));
    if (meta.notes && !hasPieceNote) setOrderNotes(meta.notes);
    setPaymentMethod(meta.method);
    setIsMarkedPaid(meta.payment === 'Paid');
    if (meta.gstPercent !== undefined) setGstPercent(meta.gstPercent);
    setOrderPanelTab('Items');
    store.clearLoadedOrderMeta();
  }, [store]);
  const [inspectorTarget, setInspectorTarget] = useState<{
    mode: 'add' | 'edit';
    cartIndex?: number;
    line: PosCartLine;
  } | null>(null);
  const [activeDialog, setActiveDialog] = useState<
    | ''
    | 'clear'
    | 'custom'
    | 'choose-customer'
    | 'add-customer'
    | 'oncall-pickup'
    | 'discount'
    | 'checkout'
    | 'order-created'
  >('');
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const billSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentRateEntry = store.rateBook[store.selectedService];
  const pieceRates: PieceRateMap = useMemo(() => {
    if (currentRateEntry && !Array.isArray(currentRateEntry)) {
      return currentRateEntry;
    }
    return {};
  }, [currentRateEntry]);

  const filteredItemIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const orderedQty = new Map<number, number>();
    store.orders.forEach((order) =>
      order.cart.forEach((c) => {
        if (c.i !== undefined && c.s === store.selectedService) {
          orderedQty.set(c.i, (orderedQty.get(c.i) ?? 0) + c.qty);
        }
      })
    );
    const activeCat = CATEGORY_FILTERS.find((c) => c.id === selectedCategory);
    return Object.keys(pieceRates)
      .map((k) => Number(k))
      .filter((itemIdx) => {
        const label = FOLDPOS_ITEMS[itemIdx] ?? '';
        const extraSearch = itemIdx === 1 ? 'pants trousers' : '';
        const haystack = `${label} ${extraSearch}`.toLowerCase();
        if (q) return haystack.includes(q);
        if (activeCat && activeCat.keywords.length > 0) {
          return activeCat.keywords.some((kw) => haystack.includes(kw));
        }
        return true;
      })
      .sort((a, b) => (orderedQty.get(b) ?? 0) - (orderedQty.get(a) ?? 0));
  }, [pieceRates, searchQuery, selectedCategory, store.orders, store.selectedService]);

  const filteredCustomItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.customItems.filter(
      (ci) =>
        ci.photo.sheet !== 'ext1' &&
        ci.photo.sheet !== 'ext2' &&
        (ci.allServices || ci.s === store.selectedService) &&
        (!q || ci.name.toLowerCase().includes(q))
    );
  }, [searchQuery, store.customItems, store.selectedService]);

  const activeEditingLoad =
    store.editingLine &&
    store.editingLine.s === store.selectedService &&
    store.cart.includes(store.editingLine)
      ? store.editingLine
      : null;

  const createdOrder = useMemo(
    () => store.orders.find((o) => o.id === createdOrderId) ?? null,
    [createdOrderId, store.orders]
  );

  const totalItemsCount = getCartTotalCount(store.cart);
  const effectiveExtra = store.subtotal > 0 ? extraTreatments : 0;
  const effectiveDeliveryCharge = store.subtotal > 0 && orderType === 'Home delivery' ? deliveryCharges : 0;
  const gstAmount = Math.round(((Math.max(0, store.subtotal - store.appliedDiscount) + effectiveExtra + effectiveDeliveryCharge) * gstPercent) / 100);
  const grandTotal = Math.max(0, store.subtotal - store.appliedDiscount) + effectiveExtra + effectiveDeliveryCharge + gstAmount;
  const quickDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; }),
    []
  );
  const toIsoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const [undoInfo, setUndoInfo] = useState<{ id: number; name: string; cart: PosCartLine[] } | null>(null);

  const addWithUndo = (line: PosCartLine): void => {
    setUndoInfo({ id: Date.now(), name: line.name, cart: store.cart.map((c) => ({ ...c })) });
    store.addToCart(line);
  };


  const handleSelectService = (idx: number): void => {
    store.selectService(idx);
    setSearchQuery('');
    setSelectedCategory('All');
  };

  const handleQuantityChange = (lineIndex: number, nextQty: number): void => {
    const nextCart = store.cart
      .map((line, idx) => (idx === lineIndex ? { ...line, qty: nextQty } : line))
      .filter((line) => line.qty > 0);
    store.updateCartLines(nextCart);
  };

  return (
    <Box sx={{ pb: { xs: 8, lg: 0 } }}>
      {/* Live Status Actions & Laundry Process Bar */}
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 1.5, sm: 2 },
          mb: 2,
          borderRadius: 2.5,
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          alignItems: { xs: 'stretch', lg: 'center' },
          justifyContent: 'space-between',
          gap: 1.5,
          bgcolor: '#f8fafc',
          borderColor: '#e2e8f0',
          height: 'auto',
          overflow: 'visible',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1,
            minWidth: 0,
            flex: 1,
          }}
        >
          <Typography
            variant="caption"
            sx={{
              fontWeight: 800,
              color: '#334155',
              textTransform: 'uppercase',
              width: { xs: '100%', sm: 'auto' },
              mr: { sm: 0.5 },
            }}
          >
            {editingOrder
              ? `Edit Order — ${editingOrder.order_number || editingOrder.order_id || 'ORDER'}`
              : 'Live Status Actions:'}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
            {['Order Received', 'In Progress', 'Ready', 'Delivered', 'Cancelled'].map((st) => {
              const isActive = liveStatus.toLowerCase() === st.toLowerCase();
              return (
                <Button
                  key={st}
                  size="small"
                  variant={isActive ? 'contained' : 'outlined'}
                  onClick={() => {
                    setLiveStatus(st);
                    if (editingOrder && onSaveEditedOrder) {
                      onSaveEditedOrder({
                        ...editingOrder,
                        ...processUpdates,
                        status: st,
                        order_status: st,
                      });
                    }
                    showToast?.(`⚡ Status updated to ${st}`);
                  }}
                  sx={{
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    borderRadius: '999px',
                    py: 0.45,
                    px: 1.5,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {st}
                </Button>
              );
            })}
          </Box>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            alignItems: 'center',
            justifyContent: { xs: 'stretch', lg: 'flex-end' },
            flexShrink: 0,
          }}
        >
          <Button
            size="small"
            variant="contained"
            onClick={() => setLaundryProcessOpen(true)}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: '999px',
              px: 2,
              py: 0.65,
              whiteSpace: 'nowrap',
              flex: { xs: '1 1 auto', sm: '0 0 auto' },
              bgcolor: '#4f46e5',
              '&:hover': { bgcolor: '#4338ca' },
            }}
          >
            🏭 Laundry Process (6 Tabs)
          </Button>
          {onCloseEdit && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={onCloseEdit}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                borderRadius: '999px',
                px: 2,
                py: 0.65,
                whiteSpace: 'nowrap',
                flex: { xs: '0 0 auto', sm: '0 0 auto' },
              }}
            >
              Close Form
            </Button>
          )}
        </Box>
      </Paper>

      <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1e293b', mb: 1, px: 0.5 }}>
        Main service
      </Typography>

      <Paper variant="outlined" sx={{ p: 1, mb: 2, borderRadius: 2.5 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', lg: 'repeat(8, minmax(0, 1fr))' },
            gap: 1,
            '@keyframes serviceIn': { from: { opacity: 0, translate: '0 -18px' }, to: { opacity: 1, translate: '0 0' } },
          }}
        >
          {FOLDPOS_SERVICES.map((serviceName, idx) => {
            const IconComponent = SERVICE_ICONS[idx] ?? LocalLaundryServiceIcon;
            const isSelected = store.selectedService === idx;
            return (
              <Box
                key={serviceName}
                sx={{
                  animation: 'serviceIn 0.35s ease both',
                  animationDelay: `${idx * 90}ms`,
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                }}
              >
                <Paper
                  variant="outlined"
                  onClick={() => handleSelectService(idx)}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectService(idx);
                    }
                  }}
                  sx={{
                    px: 1.25,
                    py: 0.85,
                    height: '100%',
                    cursor: 'pointer',
                    borderRadius: '22px 6px 22px 6px',
                    borderColor: isSelected ? '#1a56db' : 'divider',
                    borderWidth: isSelected ? 2 : 1,
                    bgcolor: isSelected ? '#e0edff' : 'background.paper',
                    color: isSelected ? '#1a56db' : 'text.primary',
                    transition: 'border-color 0.2s ease, background-color 0.2s ease, transform 0.15s ease, box-shadow 0.15s ease',
                    '&:hover': {
                      borderColor: '#60a5fa',
                      transform: 'scale(1.04)',
                    },
                    '&:focus-visible': {
                      borderColor: '#1a56db',
                      outline: '2px solid #1976d2',
                      outlineOffset: 2,
                    },
                    '&[aria-pressed="true"]': {
                      borderColor: '#1a56db',
                      boxShadow: 2,
                      transform: 'scale(1.04)',
                    },
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: isSelected
                          ? '#1a56db'
                          : SERVICE_COLORS[idx]?.bg ?? 'action.hover',
                        color: isSelected
                          ? '#ffffff'
                          : SERVICE_COLORS[idx]?.fg ?? 'primary.main',
                        flexShrink: 0,
                      }}
                    >
                      <IconComponent sx={{ fontSize: 18 }} />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" noWrap title={serviceName} sx={{ fontWeight: 700, lineHeight: 1.2, fontSize: '0.8rem', color: isSelected ? '#1a56db' : '#1e293b' }}>
                        {serviceName}
                      </Typography>
                      <Typography variant="caption" noWrap sx={{ display: 'block', lineHeight: 1.1, fontSize: '0.7rem', color: isSelected ? '#1e40af' : 'text.secondary' }}>
                        {getServiceUnitLabel(idx)}
                      </Typography>
                    </Box>
                  </Stack>
                </Paper>
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1e293b', mb: 1, px: 0.5 }}>
        {isWeightBasedService(store.selectedService)
          ? 'Rate & load details'
          : 'Sub-services'}
      </Typography>

      <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', flexDirection: 'column' }}>
          {isWeightBasedService(store.selectedService) ? (
            <WeightLoadEditor
              key={`${store.selectedService}-${store.editRevision}-${store.cart.indexOf(activeEditingLoad as PosCartLine)}`}
              serviceIndex={store.selectedService}
              rateBook={store.rateBook}
              editingLine={activeEditingLoad}
              currencySymbol={currencySymbol}
              onAddLoad={(line) => store.addToCart(line)}
              onCancelEdit={() => store.setEditingLine(null)}
              onAddCustomItem={() => setActiveDialog('custom')}
            />
          ) : (
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 1.5, sm: 2.25 },
                borderRadius: 2.5,
                height: { xs: 'auto', lg: 'calc(100vh - 150px)' },
                minHeight: { xs: 'auto', lg: 540 },
                maxHeight: { xs: 'none', lg: 760 },
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1.5, flexShrink: 0 }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {FOLDPOS_SERVICES[store.selectedService]}
                  </Typography>
                  <Chip
                    label={filteredItemIndices.length + filteredCustomItems.length}
                    size="small"
                  />
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => setActiveDialog('custom')}
                    sx={{
                      ml: 0.5,
                      px: 1.75,
                      py: 0.45,
                      borderRadius: '999px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      textTransform: 'none',
                      flexShrink: 0,
                      background: 'linear-gradient(90deg, #1d4ed8, #0ea5e9)',
                    }}
                  >
                    Custom item
                  </Button>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip
                    icon={<BoltIcon />}
                    label={`Express${store.express ? ' +50%' : ''}`}
                    clickable
                    color={store.express ? 'warning' : 'default'}
                    variant={store.express ? 'filled' : 'outlined'}
                    onClick={() => store.setExpress(!store.express)}
                  />
                  <TextField
                    inputRef={searchInputRef}
                    size="small"
                    placeholder="Search items... (Ctrl+K)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon fontSize="small" />
                          </InputAdornment>
                        ),
                        endAdornment: searchQuery ? (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              aria-label="Clear search"
                              onClick={() => setSearchQuery('')}
                            >
                              <CloseIcon fontSize="small" />
                            </IconButton>
                          </InputAdornment>
                        ) : null,
                      },
                    }}
                  />
                </Stack>
              </Stack>

              {/* Category Filter Pills */}
              <Box
                sx={{
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  gap: 0.5,
                  mb: 1.5,
                  p: 0.5,
                  bgcolor: '#f1f5f9',
                  borderRadius: 99,
                }}
              >
                {CATEGORY_FILTERS.map((cat) => {
                  const active = selectedCategory === cat.id && !searchQuery.trim();
                  return (
                    <Button
                      key={cat.id}
                      size="small"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setSearchQuery('');
                      }}
                      sx={{
                        borderRadius: 99,
                        px: 2,
                        py: 0.45,
                        minWidth: 0,
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        textTransform: 'none',
                        color: active ? '#ffffff' : '#475569',
                        background: active ? 'linear-gradient(90deg, #1d4ed8, #0ea5e9)' : 'transparent',
                        boxShadow: active ? '0 4px 10px rgba(29,78,216,0.28)' : 'none',
                        '&:hover': {
                          bgcolor: active ? undefined : '#dbeafe',
                        },
                      }}
                    >
                      {cat.label}
                    </Button>
                  );
                })}
              </Box>

              <Box
                className="orders-new-scroll"
                sx={{
                  flex: 1,
                  minHeight: { xs: 280, lg: 0 },
                  maxHeight: { xs: 440, lg: 'none' },
                  overflowY: 'auto',
                  alignContent: 'start',
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'repeat(auto-fill, minmax(105px, 1fr))',
                    sm: 'repeat(auto-fill, minmax(126px, 1fr))',
                  },
                  gap: 1,
                  p: 0.75,
                  scrollbarWidth: 'thin',
                }}
              >
                {filteredItemIndices.map((itemIdx) => {
                  const basePrice = pieceRates[itemIdx] ?? 0;
                  const line: PosCartLine = {
                    s: store.selectedService,
                    i: itemIdx,
                    name: FOLDPOS_ITEMS[itemIdx] ?? `Item ${itemIdx}`,
                    price: basePrice,
                    qty: 1,
                    fast: store.express,
                    photo: { sheet: 'base', index: itemIdx },
                  };
                  const cartIndex = store.cart.findIndex(
                    (c) =>
                      c.i === itemIdx &&
                      c.s === store.selectedService &&
                      Boolean(c.fast) === store.express &&
                      c.price === basePrice
                  );
                  const existingQty = cartIndex >= 0 ? store.cart[cartIndex].qty : undefined;

                  return (
                    <Paper
                      key={itemIdx}
                      variant="outlined"
                      onClick={() => setInspectorTarget({ mode: 'add', line })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectorTarget({ mode: 'add', line });
                        }
                      }}
                      sx={{
                        p: 1,
                        cursor: 'pointer',
                        borderRadius: 2.5,
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderColor: existingQty ? 'primary.main' : 'divider',
                        borderWidth: existingQty ? 2 : 1,
                        bgcolor: existingQty ? '#eef4ff' : 'background.paper',
                        transition: 'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                        '&:hover': {
                          borderColor: 'primary.main',
                          boxShadow: 2,
                          transform: 'scale(1.03)',
                          zIndex: 2,
                        },
                      }}
                    >
                      {existingQty && (
                        <Chip
                          label={existingQty}
                          size="small"
                          color="primary"
                          sx={{
                            position: 'absolute',
                            top: 5,
                            right: 5,
                            height: 20,
                            minWidth: 20,
                            fontSize: '0.7rem',
                            zIndex: 1,
                            fontWeight: 700,
                          }}
                        />
                      )}
                      <Box sx={{ width: '100%', height: 74, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', mb: 0.5 }}>
                        <ItemPhoto itemIndex={itemIdx} height={72} />
                      </Box>
                      <Typography variant="caption" noWrap title={line.name} sx={{ fontWeight: 700, fontSize: '0.8rem', textAlign: 'center', width: '100%', lineHeight: 1.2 }}>
                        {line.name}
                      </Typography>
                      <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600, fontSize: '0.72rem', mb: 0.5 }}>
                        {formatMoney(calculateLineCost(line), currencySymbol)} {store.selectedService === 6 ? '/ pair' : '/ pc'}
                      </Typography>
                      <Box onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <QuantityStepper
                          value={existingQty ?? 0}
                          onChange={(nextQty) => {
                            if (existingQty) handleQuantityChange(cartIndex, nextQty);
                            else if (nextQty > 0) addWithUndo(line);
                          }}
                        />
                      </Box>
                    </Paper>
                  );
                })}

                {filteredCustomItems.map((customItem) => {
                  const line: PosCartLine = {
                    s: store.selectedService,
                    name: customItem.name,
                    price: customItem.price,
                    qty: 1,
                    fast: store.express,
                    photo: customItem.photo,
                  };
                  const cartIndex = store.cart.findIndex(
                    (c) =>
                      !c.w &&
                      c.s === store.selectedService &&
                      c.name === customItem.name &&
                      Boolean(c.fast) === store.express &&
                      c.price === customItem.price
                  );
                  const existingQty = cartIndex >= 0 ? store.cart[cartIndex].qty : undefined;

                  return (
                    <Paper
                      key={customItem.id}
                      variant="outlined"
                      onClick={() => setInspectorTarget({ mode: 'add', line })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectorTarget({ mode: 'add', line });
                        }
                      }}
                      sx={{
                        p: 1,
                        cursor: 'pointer',
                        borderRadius: 2.5,
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderColor: existingQty ? 'primary.main' : 'divider',
                        borderWidth: existingQty ? 2 : 1,
                        bgcolor: existingQty ? '#eef4ff' : 'background.paper',
                        transition: 'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                        '&:hover': {
                          borderColor: 'primary.main',
                          boxShadow: 2,
                          transform: 'scale(1.03)',
                          zIndex: 2,
                          '& .custom-remove-btn': { opacity: 1 },
                        },
                        '&:focus-within .custom-remove-btn': { opacity: 1 },
                      }}
                    >
                      <IconButton
                        className="custom-remove-btn"
                        size="small"
                        aria-label={`Remove ${customItem.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          store.removeCustomCatalogItem(customItem.id);
                        }}
                        sx={{
                          position: 'absolute',
                          top: 4,
                          left: 4,
                          zIndex: 1,
                          width: 22,
                          height: 22,
                          opacity: 0,
                          transition: 'opacity 0.15s ease',
                          bgcolor: 'rgba(255,255,255,0.92)',
                          border: '1px solid #e2e8f0',
                          color: 'error.main',
                          '&:hover': { bgcolor: '#fee2e2', opacity: 1 },
                          '@media (hover: none)': { opacity: 1 },
                        }}
                      >
                        <CloseIcon sx={{ fontSize: 13 }} />
                      </IconButton>
                      {existingQty && (
                        <Chip
                          label={existingQty}
                          size="small"
                          color="primary"
                          sx={{
                            position: 'absolute',
                            top: 5,
                            right: 5,
                            height: 20,
                            minWidth: 20,
                            fontSize: '0.7rem',
                            zIndex: 1,
                            fontWeight: 700,
                          }}
                        />
                      )}
                      <Box sx={{ width: '100%', height: 74, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', mb: 0.5 }}>
                        <ItemPhoto
                          sheet={customItem.photo.sheet}
                          itemIndex={customItem.photo.index}
                          customImageUrl={customItem.photo.customImageUrl}
                          height={72}
                        />
                      </Box>
                      <Typography variant="caption" noWrap title={customItem.name} sx={{ fontWeight: 700, fontSize: '0.8rem', textAlign: 'center', width: '100%', lineHeight: 1.2 }}>
                        {customItem.name}
                      </Typography>
                      <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600, fontSize: '0.72rem', mb: 0.5 }}>
                        {formatMoney(calculateLineCost(line), currencySymbol)} / pc
                      </Typography>
                      <Box onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <QuantityStepper
                          value={existingQty ?? 0}
                          onChange={(nextQty) => {
                            if (existingQty) handleQuantityChange(cartIndex, nextQty);
                            else if (nextQty > 0) addWithUndo(line);
                          }}
                        />
                      </Box>
                    </Paper>
                  );
                })}
              </Box>

              {filteredItemIndices.length === 0 && filteredCustomItems.length === 0 && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ py: 3, textAlign: 'center' }}
                >
                  No matching items. Try another service or add a custom item.
                </Typography>
              )}
            </Paper>
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }} ref={billSectionRef} sx={{ display: 'flex', flexDirection: 'column' }}>
          <Paper
            variant="outlined"
            sx={{
              p: { xs: 1.5, sm: 2.25 },
              borderRadius: 2.5,
              position: { lg: 'sticky' },
              top: { lg: 16 },
              height: { xs: 'auto', lg: 'calc(100vh - 150px)' },
              minHeight: { xs: 360, lg: 540 },
              maxHeight: { xs: 'none', lg: 760 },
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5, flexShrink: 0 }}
            >
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Current order
                </Typography>
                <Badge badgeContent={totalItemsCount} color="primary" showZero={false}>
                  <Box sx={{ width: 8 }} />
                </Badge>
              </Stack>
              {(store.cart.length > 0 || store.selectedCustomerPhone !== '') && (
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<DeleteOutlinedIcon />}
                  onClick={() => setActiveDialog('clear')}
                >
                  Clear
                </Button>
              )}
            </Stack>

            {/* Items | Details | Payment Tabs */}
            <Box sx={{ display: 'flex', borderBottom: '1px solid #e2e8f0', mb: 1.5, flexShrink: 0 }}>
              {(['Items', 'Details' /* , 'Payment' */] as const).map((t) => {
                const active = orderPanelTab === t;
                return (
                  <Button
                    key={t}
                    onClick={() => setOrderPanelTab(t)}
                    sx={{
                      flex: 1,
                      borderRadius: 0,
                      textTransform: 'none',
                      fontWeight: active ? 700 : 600,
                      color: active ? '#1a56db' : '#64748b',
                      borderBottom: active ? '2px solid #1a56db' : '2px solid transparent',
                      py: 0.75,
                    }}
                  >
                    {t}
                  </Button>
                );
              })}
            </Box>

            {orderPanelTab === 'Details' && (
              <Box className="orders-new-scroll" sx={{ flex: 1, minHeight: 80, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, pr: 0.5, mb: 1.5 }}>
                {/* <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Customer</Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Button size="small" onClick={() => setActiveDialog('choose-customer')} sx={{ textTransform: 'none', fontWeight: 700, p: 0, minWidth: 0 }}>
                        {store.selectedCustomerPhone ? 'Change' : 'Choose'}
                      </Button>
                      <Button size="small" onClick={() => setActiveDialog('add-customer')} sx={{ textTransform: 'none', fontWeight: 700, p: 0, minWidth: 0 }}>
                        + Full details
                      </Button>
                      <IconButton size="small" aria-label="Toggle Customer" onClick={() => toggleCard('customer')} sx={{ p: 0.25 }}>
                        {openCards.customer ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                      </IconButton>
                    </Stack>
                  </Stack>
                  {openCards.customer && (
                    <>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                      Name
                    </Typography>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="Enter customer name"
                      value={quickCustomerName}
                      onFocus={(e) => {
                        if (e.target.value === 'Walk-in customer') setQuickCustomerName('');
                      }}
                      onChange={(e) => {
                        setQuickCustomerName(e.target.value);
                        setCustomerNotice('');
                      }}
                    />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                      Mobile number
                    </Typography>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="10-digit mobile"
                      value={quickCustomerPhone}
                      onChange={(e) => {
                        setQuickCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                        setCustomerNotice('');
                      }}
                    />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                      Customer type
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.75 }}>
                      {(['Walk-in', 'On-Call', 'Regular'] as const).map((t) => {
                        const active = store.orderCustomerType === t;
                        return (
                          <Button
                            key={t}
                            size="small"
                            variant={active ? 'contained' : 'outlined'}
                            onClick={() => store.setOrderCustomerType(t)}
                            sx={{ py: 0.5, textTransform: 'none', fontWeight: 700, borderRadius: 2, fontSize: '0.78rem' }}
                          >
                            {t}
                          </Button>
                        );
                      })}
                    </Box>
                  </Box>
                  {store.orderCustomerType === 'On-Call' && (
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Pickup date
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          type="date"
                          value={store.pickupDate}
                          onChange={(e) => store.setOrderPickupSchedule(e.target.value, store.pickupTime)}
                        />
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Pickup time
                        </Typography>
                        <TextField
                          select
                          size="small"
                          fullWidth
                          value={store.pickupTime}
                          onChange={(e) => store.setOrderPickupSchedule(store.pickupDate, e.target.value)}
                          slotProps={{
                            select: {
                              displayEmpty: true,
                              renderValue: (val: unknown) => (val ? String(val) : 'Select time'),
                            },
                          }}
                        >
                          <MenuItem value="">Select time</MenuItem>
                          {['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00', '18:00-20:00'].map((slot) => (
                            <MenuItem key={slot} value={slot}>{slot}</MenuItem>
                          ))}
                        </TextField>
                      </Box>
                    </Box>
                  )}
                  {quickCustomerPhone.length === 10 &&
                    quickCustomerName.trim().length > 0 &&
                    quickCustomerName.trim() !== 'Walk-in customer' &&
                    !store.customers.some((c) => c.phone === quickCustomerPhone) && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                          const newCust = {
                            name: quickCustomerName.trim(),
                            phone: quickCustomerPhone,
                            customerType: store.orderCustomerType,
                            address: store.selectedAddressText || undefined,
                          };
                          const res = store.addCustomer(newCust);
                          if (res.ok) {
                            store.selectCustomerForOrder(
                              newCust,
                              store.orderCustomerType,
                              store.selectedAddressLabel || undefined,
                              store.selectedAddressText || undefined,
                              store.pickupDate || undefined,
                              store.pickupTime || undefined
                            );
                            setCustomerNotice('Customer saved!');
                          } else if (res.error) {
                            setCustomerNotice(res.error);
                          }
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
                      >
                        + Save "{quickCustomerName.trim()}" as customer
                      </Button>
                    )}
                  {customerNotice && (
                    <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>
                      {customerNotice}
                    </Typography>
                  )}
                    </>
                  )}
                </Paper> */}

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Delivery</Typography>
                    <IconButton size="small" aria-label="Toggle Delivery" onClick={() => toggleCard('delivery')} sx={{ p: 0.25 }}>
                      {openCards.delivery ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                    </IconButton>
                  </Stack>
                  {openCards.delivery && (
                    <>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, width: '100%' }}>
                    {(['Store pickup', 'Home delivery'] as const).map((t) => {
                      const active = orderType === t;
                      return (
                        <Button
                          key={t}
                          size="small"
                          fullWidth
                          variant={active ? 'contained' : 'outlined'}
                          startIcon={t === 'Home delivery' ? <LocationOnOutlinedIcon fontSize="small" /> : undefined}
                          onClick={() => setOrderType(t)}
                          sx={{ py: 0.75, textTransform: 'none', fontWeight: 700, borderRadius: 2, fontSize: '0.8rem' }}
                        >
                          {t}
                        </Button>
                      );
                    })}
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.75, width: '100%' }}>
                    {quickDays.map((d, i) => {
                      const iso = toIsoDate(d);
                      const on = deliveryDate === iso;
                      return (
                        <Button
                          key={iso}
                          size="small"
                          fullWidth
                          onClick={() => setDeliveryDate(iso)}
                          sx={{
                            minWidth: 0,
                            flexDirection: 'column',
                            py: 0.65,
                            px: 0.25,
                            borderRadius: 2,
                            textTransform: 'none',
                            bgcolor: on ? '#1a56db' : '#f1f5f9',
                            color: on ? '#fff' : '#334155',
                            '&:hover': { bgcolor: on ? '#1d4ed8' : '#e2e8f0' },
                          }}
                        >
                          <Typography variant="caption" sx={{ fontSize: '0.62rem', lineHeight: 1.1 }}>
                            {i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' })}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 800, fontSize: '0.82rem', lineHeight: 1.2 }}>
                            {d.getDate()}
                          </Typography>
                        </Button>
                      );
                    })}
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25, width: '100%' }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Delivery date
                      </Typography>
                      <TextField
                        size="small"
                        fullWidth
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                      />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Time slot
                      </Typography>
                      <TextField
                        select
                        size="small"
                        fullWidth
                        displayEmpty
                        value={deliverySlot}
                        onChange={(e) => setDeliverySlot(e.target.value)}
                        slotProps={{
                          select: {
                            displayEmpty: true,
                            renderValue: (val: unknown) => (val ? String(val) : 'Select slot'),
                          },
                        }}
                      >
                        <MenuItem value="">Select slot</MenuItem>
                        {['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00', '18:00-20:00'].map((slot) => (
                          <MenuItem key={slot} value={slot}>{slot}</MenuItem>
                        ))}
                      </TextField>
                    </Box>
                  </Box>
                  {orderType === 'Home delivery' && (
                    <>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery address
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          placeholder="Enter delivery address"
                          value={store.selectedAddressText}
                          onChange={(e) => store.setOrderAddress('Delivery', e.target.value)}
                          slotProps={{
                            input: {
                              endAdornment: (
                                <InputAdornment position="end" sx={{ mr: 0.25 }}>
                                  <LocationOnOutlinedIcon fontSize="small" color="action" />
                                </InputAdornment>
                              ),
                            },
                          }}
                        />
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery partner
                        </Typography>
                        <TextField
                          select
                          size="small"
                          fullWidth
                          value={deliveryPartner}
                          onChange={(e) => setDeliveryPartner(e.target.value)}
                        >
                          {['Own Rider', 'Porter', 'Dunzo', 'Rapido', 'Pickup & Drop Partner'].map((p) => (
                            <MenuItem key={p} value={p}>{p}</MenuItem>
                          ))}
                        </TextField>
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery charges
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          type="number"
                          value={deliveryCharges || ''}
                          placeholder="0"
                          onChange={(e) => setDeliveryCharges(Math.max(0, Number(e.target.value) || 0))}
                          slotProps={{
                            input: {
                              startAdornment: (
                                <InputAdornment position="start">{currencySymbol}</InputAdornment>
                              ),
                            },
                          }}
                        />
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery instructions
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          placeholder="e.g., Leave at door, call before arrival"
                          value={deliveryInstructions}
                          onChange={(e) => setDeliveryInstructions(e.target.value)}
                        />
                      </Box>
                    </>
                  )}
                    </>
                  )}
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Order options</Typography>
                    <IconButton size="small" aria-label="Toggle Order options" onClick={() => toggleCard('options')} sx={{ p: 0.25 }}>
                      {openCards.options ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                    </IconButton>
                  </Stack>
                  {openCards.options && (
                    <>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Discount
                        </Typography>
                        <TextField
                          select
                          size="small"
                          fullWidth
                          value={discountPercent}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            setDiscountPercent(pct);
                            store.applyDiscount(Math.round((store.subtotal * pct) / 100));
                          }}
                        >
                          {[0, 5, 10, 15, 20].map((pct) => (
                            <MenuItem key={pct} value={pct}>{pct ? `${pct}% off` : 'No discount'}</MenuItem>
                          ))}
                        </TextField>
                      </Box>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>Deliver items together</Typography>
                        <Switch size="small" checked={deliverTogether} onChange={(e) => setDeliverTogether(e.target.checked)} />
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>Urgent order</Typography>
                        <Switch size="small" checked={urgentOrder} onChange={(e) => setUrgentOrder(e.target.checked)} />
                      </Stack>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Order notes
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          rows={2}
                          placeholder="Add any special order notes"
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                        />
                      </Box>
                    </>
                  )}
                </Paper>
              </Box>
            )}

            {/* {orderPanelTab === 'Payment' && (
              <Box className="orders-new-scroll" sx={{ flex: 1, minHeight: 80, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5, pr: 0.5, mb: 1.5 }}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Bill summary</Typography>
                    <IconButton size="small" aria-label="Toggle Bill summary" onClick={() => toggleCard('bill')} sx={{ p: 0.25 }}>
                      {openCards.bill ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                    </IconButton>
                  </Stack>
                  {openCards.bill && (
                    <>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Subtotal</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(store.subtotal, currencySymbol)}</Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Discount</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>- {formatMoney(store.appliedDiscount, currencySymbol)}</Typography>
                  </Stack>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">Extra treatments</Typography>
                    <TextField
                      size="small"
                      type="number"
                      placeholder="0"
                      value={extraTreatments || ''}
                      onChange={(e) => setExtraTreatments(Math.max(0, Number(e.target.value) || 0))}
                      sx={{ width: 96 }}
                    />
                  </Stack>
                  {effectiveDeliveryCharge > 0 && (
                    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                      <Typography variant="body2" color="text.secondary">Delivery charges</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>+ {formatMoney(effectiveDeliveryCharge, currencySymbol)}</Typography>
                    </Stack>
                  )}
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" color="text.secondary">GST</Typography>
                    <TextField
                      select
                      size="small"
                      value={gstPercent}
                      onChange={(e) => setGstPercent(Number(e.target.value))}
                      sx={{ width: 90 }}
                    >
                      {[0, 5, 18].map((n) => (
                        <MenuItem key={n} value={n}>{n}%</MenuItem>
                      ))}
                    </TextField>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>+ {formatMoney(gstAmount, currencySymbol)}</Typography>
                  </Stack>
                  <Divider sx={{ borderStyle: 'dashed' }} />
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>Total</Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{formatMoney(grandTotal, currencySymbol)}</Typography>
                  </Stack>
                    </>
                  )}
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      {isMarkedPaid && grandTotal > 0 ? 'Payment received' : 'Amount due'}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="h6" sx={{ fontWeight: 800, color: isMarkedPaid && grandTotal > 0 ? 'success.main' : 'text.primary' }}>
                        {formatMoney(grandTotal, currencySymbol)}
                      </Typography>
                      <IconButton size="small" aria-label="Toggle Payment" onClick={() => toggleCard('payment')} sx={{ p: 0.25 }}>
                        {openCards.payment ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                      </IconButton>
                    </Stack>
                  </Stack>
                  {openCards.payment && (
                    <>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary' }}>
                    PAYMENT METHOD
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
                    {(['Cash', 'UPI', 'Card'] as const).map((m) => (
                      <Button
                        key={m}
                        size="small"
                        variant={paymentMethod === m ? 'contained' : 'outlined'}
                        disabled={isMarkedPaid && paymentMethod !== m}
                        onClick={() => setPaymentMethod(m)}
                        sx={{ py: 1, textTransform: 'none', fontWeight: 700 }}
                      >
                        {m}
                      </Button>
                    ))}
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                    <Button
                      variant="outlined"
                      color={isMarkedPaid ? 'inherit' : 'success'}
                      disabled={grandTotal === 0}
                      onClick={() => setIsMarkedPaid((prev) => !prev)}
                      sx={{ py: 1, textTransform: 'none', fontWeight: 700 }}
                    >
                      {isMarkedPaid ? 'Undo paid' : 'Mark as paid'}
                    </Button>
                    <Button
                      variant="contained"
                      endIcon={<ArrowForwardIcon />}
                      disabled={store.cart.length === 0 || Boolean(activeEditingLoad)}
                      onClick={() => {
                        const typedName = quickCustomerName.trim();
                        const typedPhone = quickCustomerPhone.trim();
                        let resolvedCustomer = store.selectedCustomer;
                        if (typedName || typedPhone) {
                          resolvedCustomer = {
                            ...store.selectedCustomer,
                            name: typedName || store.selectedCustomer.name,
                            phone: typedPhone || store.selectedCustomer.phone,
                          };
                          if (
                            typedPhone.length === 10 &&
                            typedName &&
                            typedName !== 'Walk-in customer' &&
                            !store.customers.some((c) => c.phone === typedPhone)
                          ) {
                            store.addCustomer({
                              name: typedName,
                              phone: typedPhone,
                              customerType: store.orderCustomerType,
                              address: store.selectedAddressText || undefined,
                            });
                          }
                        }
                        store.placeOrder({
                          payment: isMarkedPaid && grandTotal > 0 ? 'Paid' : 'Unpaid',
                          method: paymentMethod,
                          customerType: store.orderCustomerType,
                          customerOverride: resolvedCustomer,
                          assignedDriver: orderType === 'Home delivery' ? deliveryPartner : undefined,
                          selectedAddressLabel: store.selectedAddressLabel || undefined,
                          selectedAddressText: store.selectedAddressText || undefined,
                          pickupDate: deliveryDate || store.pickupDate || undefined,
                          pickupTime: deliverySlot || store.pickupTime || undefined,
                          delivery:
                            [
                              orderType,
                              deliveryDate,
                              deliverySlot,
                              orderType === 'Home delivery' ? deliveryPartner : '',
                              effectiveDeliveryCharge > 0 ? `Charge ${formatMoney(effectiveDeliveryCharge, currencySymbol)}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || undefined,
                          notes: [orderNotes.trim(), deliveryInstructions.trim()].filter(Boolean).join(' · ') || undefined,
                        });
                        setOrderPanelTab('Items');
                        setIsMarkedPaid(false);
                        setExtraTreatments(0);
                        setDeliveryCharges(0);
                        setDeliveryInstructions('');
                        setGstPercent(0);
                        setDiscountPercent(0);
                        setOrderNotes('');
                        store.setActiveScreen('orders-pos');
                      }}
                      sx={{ py: 1, textTransform: 'none', fontWeight: 700 }}
                    >
                      {activeEditingLoad ? 'Finish load' : store.editingOrderId ? `Update Order (${store.editingOrderId})` : 'Checkout'}
                    </Button>
                  </Box>
                    </>
                  )}
                </Paper>
              </Box>
            )} */}

            {orderPanelTab === 'Items' && (
              <>
            {/* Customer selector card commented out (orders & customer creation already handled elsewhere)
            <Paper
              elevation={0}
              onClick={() => setActiveDialog('choose-customer')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveDialog('choose-customer');
                }
              }}
              sx={{
                p: 1.5,
                mb: store.orderCustomerType === 'On-Call' ? 1.25 : 2,
                flexShrink: 0,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                borderRadius: 2,
                bgcolor: '#f0f7ff',
                border: '1px solid #d6e8ff',
                '&:hover': { borderColor: '#1976D2' },
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                <PersonOutlinedIcon sx={{ color: '#1976D2' }} />
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                      {store.selectedCustomer.name}
                    </Typography>
                    <Chip
                      label={store.orderCustomerType}
                      size="small"
                      variant="outlined"
                      sx={{ height: 18, fontSize: '0.65rem', bgcolor: '#ffffff' }}
                    />
                  </Stack>
                  {(store.selectedCustomerPhone || store.selectedAddressText) && (
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                      {[
                        store.selectedCustomerPhone,
                        store.selectedAddressText
                          ? `${store.selectedAddressLabel ? `${store.selectedAddressLabel}: ` : ''}${store.selectedAddressText}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' | ')}
                    </Typography>
                  )}
                </Box>
              </Stack>
              <Box component="span" sx={{ px: 2, py: 0.75, borderRadius: '999px', bgcolor: '#1d4ed8', color: '#ffffff', fontSize: '0.875rem', fontWeight: 800, flexShrink: 0 }}>
                {store.selectedCustomerPhone ? 'Change' : '+ Add'}
              </Box>
            </Paper>
            */}

            {/*
            {store.orderCustomerType === 'On-Call' && (
              <Paper
                elevation={0}
                onClick={() => setActiveDialog('oncall-pickup')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveDialog('oncall-pickup');
                  }
                }}
                sx={{
                  px: 1.5,
                  py: 1,
                  mb: 2,
                  flexShrink: 0,
                  cursor: 'pointer',
                  borderRadius: 2,
                  bgcolor: '#eef6ff',
                  border: '1px solid #90caf9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                  '&:hover': { borderColor: '#1976D2' },
                }}
              >
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  <PhoneInTalkOutlinedIcon sx={{ fontSize: 16, color: '#1976D2' }} />
                  <Typography variant="caption" sx={{ fontWeight: 700, color: '#1976D2' }}>
                    On-Call Customer
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <CalendarTodayOutlinedIcon sx={{ fontSize: 14, color: '#1976D2' }} />
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#1976D2' }}>
                      Pickup: {store.pickupDate || 'Set date'}
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <AccessTimeIcon sx={{ fontSize: 14, color: '#1976D2' }} />
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#1976D2' }}>
                      {store.pickupTime || 'Set time'}
                    </Typography>
                  </Stack>
                </Stack>
              </Paper>
            )}
            */}

            <Box
              className="orders-new-scroll"
              sx={{
                flex: 1,
                minHeight: 80,
                overflowY: 'auto',
                pr: 0.75,
                mb: 1.5,
              }}
            >
              {store.cart.length === 0 ? (
                <Box sx={{ py: 2, textAlign: 'center', color: 'text.secondary' }}>
                  <ShoppingBasketOutlinedIcon sx={{ fontSize: 40, opacity: 0.5, mb: 1 }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Your order is empty
                  </Typography>
                  <Typography variant="caption">
                    Select items to add them here
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={1.25}>
                  {store.cart.map((line, idx) => {
                    const resolvedPhoto =
                      line.photo ??
                      (line.i !== undefined
                        ? { sheet: 'base' as const, index: line.i }
                        : { sheet: 'base' as const, index: 15 });

                    return (
                      <Paper
                        key={idx}
                        variant="outlined"
                        onClick={() => {
                          if (!line.w) {
                            setInspectorTarget({ mode: 'edit', cartIndex: idx, line });
                          }
                        }}
                        sx={{
                          p: 1.25,
                          borderRadius: 2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.25,
                          cursor: line.w ? 'default' : 'pointer',
                          '&:hover': line.w ? undefined : { borderColor: 'primary.main', bgcolor: '#f8fafc' },
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1.25}
                          sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}
                        >
                          <Box
                            sx={{
                              width: 46,
                              height: 46,
                              borderRadius: 1.5,
                              overflow: 'hidden',
                              flexShrink: 0,
                              bgcolor: '#f1f5f9',
                            }}
                          >
                            <ItemPhoto
                              sheet={resolvedPhoto.sheet}
                              itemIndex={resolvedPhoto.index}
                              customImageUrl={line.photo?.customImageUrl}
                              height={46}
                            />
                          </Box>
                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                              {line.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                              {line.detail ??
                                `${getServiceTitle(line.s)} · ${formatMoney(line.price, currencySymbol)} each`}
                              {line.fast ? ' · Express +50%' : ''}
                            </Typography>
                            <Typography variant="caption" color="primary.main" sx={{ fontWeight: 700 }}>
                              {formatMoney(calculateLineCost(line), currencySymbol)}
                            </Typography>
                            {/* Old POS Service Type Dropdown + "+ Add Service" Button */}
                            <Box
                              sx={{ mt: 0.75, maxWidth: 230 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ServiceTypeSelect
                                value={(line as any).serviceType || getServiceTitle(line.s) || 'Laundry'}
                                onChange={(nextSvc: string) => {
                                  const nextCart = store.cart.map((c, cIdx) =>
                                    cIdx === idx
                                      ? {
                                          ...c,
                                          serviceType: nextSvc,
                                          detail: `${nextSvc} · ${formatMoney(c.price, currencySymbol)} each`,
                                        }
                                      : c
                                  );
                                  store.updateCartLines(nextCart);
                                }}
                                showLabel={false}
                                compact
                                showAddService
                              />
                            </Box>
                          </Box>
                        </Stack>

                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                          {line.w ? (
                            <Button
                              size="small"
                              onClick={() => {
                                store.selectService(line.s);
                                store.setEditingLine(line);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                            >
                              Edit
                            </Button>
                          ) : (
                            <QuantityStepper
                              value={line.qty}
                              onChange={(nextQty) => handleQuantityChange(idx, nextQty)}
                            />
                          )}
                          <IconButton
                            size="small"
                            aria-label="Remove item"
                            onClick={() =>
                              store.updateCartLines(store.cart.filter((_, i) => i !== idx))
                            }
                          >
                            <DeleteOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      </Paper>
                    );
                  })}
                </Stack>
              )}
            </Box>
              </>
            )}

            {(orderPanelTab === 'Items' || orderPanelTab === 'Details') && (
              <Box sx={{ flexShrink: 0, pt: 1 }}>
                <Button
                  fullWidth
                  variant="contained"
                  endIcon={<ArrowForwardIcon />}
                  disabled={(!editingOrder && store.cart.length === 0) || Boolean(activeEditingLoad)}
                  onClick={() => {
                    if (editingOrder && onSaveEditedOrder) {
                      const updatedItems = store.cart.map((line) => ({
                        name: line.name,
                        qty: line.qty,
                        price: line.price,
                        serviceType: (line as any).serviceType || getServiceTitle(line.s) || 'Laundry',
                        service: (line as any).serviceType || getServiceTitle(line.s) || 'Laundry',
                      }));
                      const totalCount = updatedItems.reduce((acc, it) => acc + (Number(it.qty) || 1), 0);
                      const computedSubtotal = store.cart.reduce((acc, l) => acc + calculateLineCost(l), 0);
                      const gstRateNum = Number(editingOrder.gst_rate ?? 5);
                      const computedTotal = Number((computedSubtotal * (1 + gstRateNum / 100)).toFixed(2));
                      onSaveEditedOrder({
                        ...editingOrder,
                        ...processUpdates,
                        status: liveStatus,
                        order_status: liveStatus,
                        customer_name: quickCustomerName.trim() || editingOrder.customer_name,
                        mobile_number: quickCustomerPhone.trim() || editingOrder.mobile_number,
                        address: store.selectedAddressText || editingOrder.address,
                        items: updatedItems,
                        customer_history: {
                          ...(editingOrder.customer_history || {}),
                          items: updatedItems,
                        },
                        item_count: totalCount,
                        subtotal: computedSubtotal,
                        total_amount: updatedItems.length > 0 ? computedTotal : editingOrder.total_amount,
                        comments: orderNotes || editingOrder.comments,
                      });
                      return;
                    }

                    const typedName = quickCustomerName.trim();
                    const typedPhone = quickCustomerPhone.trim();
                    let resolvedCustomer = store.selectedCustomer;
                    if (typedName || typedPhone) {
                      resolvedCustomer = {
                        ...store.selectedCustomer,
                        name: typedName || store.selectedCustomer.name,
                        phone: typedPhone || store.selectedCustomer.phone,
                      };
                      if (
                        typedPhone.length === 10 &&
                        typedName &&
                        typedName !== 'Walk-in customer' &&
                        !store.customers.some((c) => c.phone === typedPhone)
                      ) {
                        store.addCustomer({
                          name: typedName,
                          phone: typedPhone,
                          customerType: store.orderCustomerType,
                          address: store.selectedAddressText || undefined,
                        });
                      }
                    }
                    store.placeOrder({
                      payment: isMarkedPaid && grandTotal > 0 ? 'Paid' : 'Unpaid',
                      method: paymentMethod,
                      customerType: store.orderCustomerType,
                      customerOverride: resolvedCustomer,
                      assignedDriver: orderType === 'Home delivery' ? deliveryPartner : undefined,
                      selectedAddressLabel: store.selectedAddressLabel || undefined,
                      selectedAddressText: store.selectedAddressText || undefined,
                      pickupDate: deliveryDate || store.pickupDate || undefined,
                      pickupTime: deliverySlot || store.pickupTime || undefined,
                      delivery:
                        [
                          orderType,
                          deliveryDate,
                          deliverySlot,
                          orderType === 'Home delivery' ? deliveryPartner : '',
                          effectiveDeliveryCharge > 0 ? `Charge ${formatMoney(effectiveDeliveryCharge, currencySymbol)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || undefined,
                      notes: [orderNotes.trim(), deliveryInstructions.trim()].filter(Boolean).join(' · ') || undefined,
                    });
                    setOrderPanelTab('Items');
                    setIsMarkedPaid(false);
                    setExtraTreatments(0);
                    setDeliveryCharges(0);
                    setDeliveryInstructions('');
                    setGstPercent(0);
                    setDiscountPercent(0);
                    setOrderNotes('');
                    store.setActiveScreen('orders-pos');
                  }}
                  sx={{ py: 1.1, borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
                >
                  {activeEditingLoad
                    ? 'Finish load'
                    : editingOrder
                    ? `Update Order (${editingOrder.order_number || editingOrder.order_id || 'ORDER'})`
                    : store.editingOrderId
                    ? `Update Order (${store.editingOrderId})`
                    : 'Checkout'}
                </Button>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {store.cart.length > 0 && (
        <Box
          sx={{
            display: { xs: 'block', lg: 'none' },
            position: 'fixed',
            bottom: 14,
            left: 14,
            right: 14,
            zIndex: 1100,
          }}
        >
          <Button
            variant="contained"
            fullWidth
            size="large"
            endIcon={<ArrowForwardIcon />}
            onClick={() =>
              billSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
            }
            sx={{ boxShadow: 4, borderRadius: 2.5, py: 1.25 }}
          >
            View order ({totalItemsCount}) · {formatMoney(store.totalDue, currencySymbol)}
          </Button>
        </Box>
      )}

      <Snackbar
        key={undoInfo?.id}
        open={undoInfo !== null}
        autoHideDuration={3000}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        onClose={(_, reason) => { if (reason !== 'clickaway') setUndoInfo(null); }}
        message={undoInfo ? `${undoInfo.name} added` : ''}
        action={
          <Button
            color="inherit"
            size="small"
            onClick={() => {
              if (undoInfo) store.updateCartLines(undoInfo.cart);
              setUndoInfo(null);
            }}
          >
            Undo
          </Button>
        }
      />

      <ClearOrderDialog
        open={activeDialog === 'clear'}
        onClose={() => setActiveDialog('')}
        onConfirm={store.clearCartAndCustomer}
      />
      <CustomItemDialog
        open={activeDialog === 'custom'}
        serviceIndex={store.selectedService}
        currencySymbol={currencySymbol}
        onClose={() => setActiveDialog('')}
        onAdd={(name, price, photo, allServices) => {
          store.addCustomCatalogItem({
            s: store.selectedService,
            name,
            price,
            photo,
            allServices,
          });
          store.addToCart({
            s: store.selectedService,
            name,
            price,
            qty: 1,
            fast: false,
            photo,
          });
        }}
        onAddMany={(items) => {
          items.forEach((item) => {
            store.addCustomCatalogItem({
              s: store.selectedService,
              name: item.name,
              price: item.price,
              photo: item.photo,
              allServices: item.allServices,
            });
            store.addToCart({
              s: store.selectedService,
              name: item.name,
              price: item.price,
              qty: 1,
              fast: false,
              photo: item.photo,
            });
          });
        }}
      />
      {/* ChooseCustomerDialog commented out (customer creation already handled elsewhere)
      <ChooseCustomerDialog
        open={activeDialog === 'choose-customer'}
        customers={store.customers}
        initialPickupDate={store.pickupDate}
        initialPickupTime={store.pickupTime}
        onClose={() => setActiveDialog('')}
        onSelectCustomer={store.selectCustomerForOrder}
        onOpenAddCustomer={() => {
          setEditingCustomer(null);
          setActiveDialog('add-customer');
        }}
        onQuickAddCustomer={store.addCustomer}
        onEditCustomer={(customer) => {
          setEditingCustomer(customer);
          setActiveDialog('add-customer');
        }}
      />
      */}
      <OnCallPickupDialog
        open={activeDialog === 'oncall-pickup'}
        pickupDate={store.pickupDate}
        pickupTime={store.pickupTime}
        onClose={() => setActiveDialog('')}
        onSave={store.setOrderPickupSchedule}
      />
      <AddCustomerDialog
        open={activeDialog === 'add-customer'}
        initialCustomer={
          editingCustomer
            ? editingCustomer
            : (quickCustomerName.trim() && quickCustomerName.trim() !== 'Walk-in customer') || quickCustomerPhone.trim()
              ? {
                  name: quickCustomerName.trim(),
                  phone: quickCustomerPhone.trim(),
                  customerType: store.orderCustomerType,
                }
              : null
        }
        onClose={() => {
          setEditingCustomer(null);
          setActiveDialog('');
        }}
        onSave={(customer) => {
          const res = editingCustomer
            ? store.updateCustomer(editingCustomer.phone, customer)
            : store.addCustomer(customer);
          if (res.ok) {
            store.selectCustomerForOrder(customer);
            setEditingCustomer(null);
          }
          return res;
        }}
      />
      <DiscountDialog
        open={activeDialog === 'discount'}
        subtotal={store.subtotal}
        currentDiscount={store.appliedDiscount}
        currencySymbol={currencySymbol}
        onClose={() => setActiveDialog('')}
        onApply={store.applyDiscount}
      />
      <CheckoutDialog
        open={activeDialog === 'checkout'}
        customer={store.selectedCustomer}
        customerType={store.orderCustomerType}
        selectedAddressLabel={store.selectedAddressLabel}
        selectedAddressText={store.selectedAddressText}
        pickupDate={store.pickupDate}
        pickupTime={store.pickupTime}
        subtotal={store.subtotal}
        discount={store.appliedDiscount}
        totalDue={store.totalDue}
        currencySymbol={currencySymbol}
        onClose={() => setActiveDialog('')}
        onPlaceOrder={(payload) => {
          const created = store.placeOrder(payload);
          setCreatedOrderId(created.id);
          setActiveDialog('order-created');
        }}
      />
      <OrderDetailsDialog
        open={activeDialog === 'order-created'}
        title="Order created"
        order={createdOrder}
        currencySymbol={currencySymbol}
        showViewOrdersButton
        onClose={() => setActiveDialog('')}
        onUpdateOrder={store.updateOrder}
        onViewOrders={() => store.setActiveScreen('orders-pos')}
      />

      <LaundryProcessDialog
        open={laundryProcessOpen}
        order={
          editingOrder
            ? { ...editingOrder, ...processUpdates, status: liveStatus, order_status: liveStatus }
            : {
                order_number: 'NEW-ORDER',
                customer_name: quickCustomerName,
                status: liveStatus,
                total_amount: grandTotal,
              }
        }
        currencySymbol={currencySymbol}
        onClose={() => setLaundryProcessOpen(false)}
        onApplyChanges={(updates) => {
          setProcessUpdates((prev) => ({ ...prev, ...updates }));
          if (updates.status) setLiveStatus(updates.status);
          if (updates.notes !== undefined) setOrderNotes(updates.notes);
          if (editingOrder && onSaveEditedOrder) {
            onSaveEditedOrder({
              ...editingOrder,
              ...processUpdates,
              ...updates,
            });
          }
        }}
        showToast={showToast}
      />

      {inspectorTarget && (
        <ItemInspectorDrawer
          key={`${inspectorTarget.mode}-${inspectorTarget.cartIndex ?? 'new'}-${inspectorTarget.line.name}`}
          open
          name={inspectorTarget.line.name}
          service={`${getServiceTitle(inspectorTarget.line.s)}${inspectorTarget.line.fast ? ' (Express +50%)' : ''}`}
          startPrice={inspectorTarget.line.price}
          currencySymbol={currencySymbol}
          photo={
            <ItemPhoto
              sheet={inspectorTarget.line.photo?.sheet ?? 'base'}
              itemIndex={inspectorTarget.line.photo?.index ?? inspectorTarget.line.i ?? 15}
              customImageUrl={inspectorTarget.line.photo?.customImageUrl}
              height={52}
            />
          }
          initial={
            inspectorTarget.mode === 'edit'
              ? {
                  price: inspectorTarget.line.price,
                  qty: inspectorTarget.line.qty,
                  addons: inspectorTarget.line.addons ?? [],
                  tracking: inspectorTarget.line.tracking ?? 'Pieces',
                  tag: inspectorTarget.line.tag ?? 'Piece tags',
                  pieces: inspectorTarget.line.pieces ?? [],
                }
              : undefined
          }
          onClose={() => setInspectorTarget(null)}
          onDone={(result: ItemInspectorResult) => {
            const detailParts = [
              getServiceTitle(inspectorTarget.line.s),
              result.tracking !== 'No tracking' ? result.tracking : '',
              result.tag !== 'No tags' ? result.tag : '',
              result.addons.length > 0 ? `+${result.addons.join(', ')}` : '',
            ].filter(Boolean);
            const updatedLine: PosCartLine = {
              ...inspectorTarget.line,
              price: result.price,
              qty: result.qty,
              addons: result.addons,
              tracking: result.tracking,
              tag: result.tag,
              pieces: result.pieces,
              detail: detailParts.join(' · '),
            };
            if (inspectorTarget.mode === 'edit' && inspectorTarget.cartIndex !== undefined) {
              const nextCart = store.cart.map((c, idx) =>
                idx === inspectorTarget.cartIndex ? updatedLine : c
              );
              store.updateCartLines(nextCart);
            } else {
              addWithUndo(updatedLine);
            }
            setInspectorTarget(null);
          }}
        />
      )}
    </Box>
  );
};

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
  Paper,
  Stack,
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
import HomeIcon from '@mui/icons-material/Home';
import IronIcon from '@mui/icons-material/Iron';
import LocalLaundryServiceIcon from '@mui/icons-material/LocalLaundryService';
import PercentIcon from '@mui/icons-material/Percent';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import PhoneInTalkOutlinedIcon from '@mui/icons-material/PhoneInTalkOutlined';
import ScaleIcon from '@mui/icons-material/Scale';
import SearchIcon from '@mui/icons-material/Search';
import ShoppingBasketOutlinedIcon from '@mui/icons-material/ShoppingBasketOutlined';
import SnowshoeingIcon from '@mui/icons-material/Snowshoeing';
import WavesIcon from '@mui/icons-material/Waves';
import { ItemPhoto } from './ItemPhoto';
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
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PieceRateMap, PosCartLine } from '../types/orderTypes';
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

export interface NewOrderScreenProps {
  store: OrdersNewStore;
  currencySymbol: string;
}

export const NewOrderScreen: React.FC<NewOrderScreenProps> = ({
  store,
  currencySymbol,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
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
    return Object.keys(pieceRates)
      .map((k) => Number(k))
      .filter((itemIdx) => {
        if (!q) return true;
        const label = FOLDPOS_ITEMS[itemIdx] ?? '';
        const extraSearch = itemIdx === 1 ? 'pants trousers' : '';
        return `${label} ${extraSearch}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (orderedQty.get(b) ?? 0) - (orderedQty.get(a) ?? 0));
  }, [pieceRates, searchQuery, store.orders, store.selectedService]);

  const filteredCustomItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.customItems.filter(
      (ci) =>
        ci.s === store.selectedService &&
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

  const [undoInfo, setUndoInfo] = useState<{ id: number; name: string; cart: PosCartLine[] } | null>(null);

  const addWithUndo = (line: PosCartLine): void => {
    setUndoInfo({ id: Date.now(), name: line.name, cart: store.cart.map((c) => ({ ...c })) });
    store.addToCart(line);
  };


  const handleSelectService = (idx: number): void => {
    store.selectService(idx);
    setSearchQuery('');
  };

  const handleQuantityChange = (lineIndex: number, nextQty: number): void => {
    const nextCart = store.cart
      .map((line, idx) => (idx === lineIndex ? { ...line, qty: nextQty } : line))
      .filter((line) => line.qty > 0);
    store.updateCartLines(nextCart);
  };

  return (
    <Box sx={{ pb: { xs: 8, lg: 0 } }}>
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
                    borderRadius: '999px',
                    borderColor: isSelected ? 'primary.main' : 'divider',
                    borderWidth: isSelected ? 2 : 1,
                    bgcolor: isSelected ? 'primary.main' : 'background.paper',
                    color: isSelected ? 'primary.contrastText' : 'text.primary',
                    transition: 'border-color 0.2s ease, background-color 0.2s ease, transform 0.15s ease, box-shadow 0.15s ease',
                    '&:hover': {
                      borderColor: 'primary.light',
                      transform: 'scale(1.04)',
                    },
                    '&:focus-visible': {
                      borderColor: 'primary.main',
                      outline: '2px solid #1976d2',
                      outlineOffset: 2,
                    },
                    '&[aria-pressed="true"]': {
                      borderColor: 'primary.main',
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
                          ? 'rgba(255,255,255,0.22)'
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
                      <Typography variant="body2" noWrap title={serviceName} sx={{ fontWeight: 700, lineHeight: 1.2, fontSize: '0.8rem', color: isSelected ? '#ffffff' : '#1e293b' }}>
                        {serviceName}
                      </Typography>
                      <Typography variant="caption" noWrap sx={{ display: 'block', lineHeight: 1.1, fontSize: '0.7rem', color: isSelected ? 'rgba(255,255,255,0.85)' : 'text.secondary' }}>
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

      <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1e293b', mb: 1, px: 0.5 }}>
            {isWeightBasedService(store.selectedService)
              ? 'Rate & load details'
              : 'Sub-services'}
          </Typography>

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
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}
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
                    sx={{ ml: 0.5, px: 1.75, py: 0.45, borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700, textTransform: 'none', flexShrink: 0 }}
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

              <Grid container spacing={1.5} sx={{ maxHeight: 'calc(100vh - 240px)', minHeight: 450, overflowY: 'auto', alignContent: 'flex-start', p: 1, scrollbarWidth: 'thin' }}>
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
                    <Grid size={{ xs: 6, sm: 4, md: 3 }} key={customItem.id}>
                      <Paper
                        variant="outlined"
                        onClick={() => addWithUndo(line)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            addWithUndo(line);
                          }
                        }}
                        sx={{
                          overflow: 'hidden',
                          cursor: 'pointer',
                          borderRadius: 2.5,
                          position: 'relative',
                          borderColor: existingQty ? 'primary.main' : 'divider',
                          borderWidth: existingQty ? 2 : 1,
                          bgcolor: existingQty ? '#eef4ff' : 'background.paper',
                          transition:
                            'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                          '&:hover': {
                            borderColor: 'primary.main',
                            boxShadow: 2,
                            transform: 'scale(1.08)',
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
                              top: 8,
                              right: 8,
                              zIndex: 1,
                              fontWeight: 700,
                            }}
                          />
                        )}
                        <ItemPhoto
                          sheet={customItem.photo.sheet}
                          itemIndex={customItem.photo.index}
                          height={132}
                        />
                        <Stack
                          direction="row"
                          sx={{ justifyContent: 'space-between', alignItems: 'center', p: 1.5 }}
                        >
                          <Box sx={{ minWidth: 0, pr: 1 }}>
                            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
                              {customItem.name}
                            </Typography>
                            <Typography variant="body2" color="primary.main" sx={{ fontWeight: 600 }}>
                              {formatMoney(calculateLineCost(line), currencySymbol)}{' '}
                              <Typography
                                component="span"
                                variant="caption"
                                color="text.secondary"
                              >
                                / pc
                              </Typography>
                            </Typography>
                          </Box>
                          <Box onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} sx={{ flexShrink: 0 }}><QuantityStepper value={existingQty ?? 0} onChange={(nextQty) => { if (existingQty) handleQuantityChange(cartIndex, nextQty); else if (nextQty > 0) addWithUndo(line); }} /></Box>
                        </Stack>
                      </Paper>
                    </Grid>
                  );
                })}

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
                    <Grid size={{ xs: 6, sm: 4, md: 3 }} key={itemIdx}>
                      <Paper
                        variant="outlined"
                        onClick={() => addWithUndo(line)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            addWithUndo(line);
                          }
                        }}
                        sx={{
                          overflow: 'hidden',
                          cursor: 'pointer',
                          borderRadius: 2.5,
                          position: 'relative',
                          borderColor: existingQty ? 'primary.main' : 'divider',
                          borderWidth: existingQty ? 2 : 1,
                          bgcolor: existingQty ? '#eef4ff' : 'background.paper',
                          transition:
                            'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                          '&:hover': {
                            borderColor: 'primary.main',
                            boxShadow: 2,
                            transform: 'scale(1.08)',
                            zIndex: 2,
                          },
                          '&:active': {
                            transform: 'translateY(0)',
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
                              top: 8,
                              right: 8,
                              zIndex: 1,
                              fontWeight: 700,
                            }}
                          />
                        )}
                        <ItemPhoto itemIndex={itemIdx} height={132} />
                        <Stack
                          direction="row"
                          sx={{ justifyContent: 'space-between', alignItems: 'center', p: 1.5 }}
                        >
                          <Box sx={{ minWidth: 0, pr: 1 }}>
                            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
                              {line.name}
                            </Typography>
                            <Typography variant="body2" color="primary.main" sx={{ fontWeight: 600 }}>
                              {formatMoney(calculateLineCost(line), currencySymbol)}{' '}
                              <Typography
                                component="span"
                                variant="caption"
                                color="text.secondary"
                              >
                                {store.selectedService === 6 ? '/ pair' : '/ pc'}
                              </Typography>
                            </Typography>
                          </Box>
                          <Box onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} sx={{ flexShrink: 0 }}><QuantityStepper value={existingQty ?? 0} onChange={(nextQty) => { if (existingQty) handleQuantityChange(cartIndex, nextQty); else if (nextQty > 0) addWithUndo(line); }} /></Box>
                        </Stack>
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>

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

        <Grid size={{ xs: 12, lg: 4 }} ref={billSectionRef} sx={{ alignSelf: { lg: 'stretch' } }}>
          <Paper
            variant="outlined"
            sx={{
              p: 2.25,
              borderRadius: 2.5,
              position: { lg: 'sticky' },
              top: { lg: 16 },
              height: { lg: 'calc(100vh - 120px)' },
              minHeight: { lg: 540 },
              display: 'flex',
              flexDirection: 'column',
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
                        sx={{
                          p: 1.25,
                          borderRadius: 2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.25,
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
                              height={46}
                            />
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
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
                          </Box>
                        </Stack>

                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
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

            <Box sx={{ flexShrink: 0 }}>
              <Divider sx={{ mb: 1.5 }} />

              <Stack spacing={1} sx={{ mb: 2 }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                  <Typography variant="body2" color="text.secondary">
                    Subtotal
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {formatMoney(store.subtotal, currencySymbol)}
                  </Typography>
                </Stack>
                <Stack
                  direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}
                >
                  <Button
                    size="small"
                    startIcon={<PercentIcon fontSize="small" />}
                    disabled={store.subtotal === 0}
                    onClick={() => setActiveDialog('discount')}
                    sx={{ p: 0, minWidth: 0, textTransform: 'none' }}
                  >
                    {store.appliedDiscount > 0 ? 'Edit discount' : 'Add discount'}
                  </Button>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {store.appliedDiscount > 0 ? '−' : ''}
                    {formatMoney(store.appliedDiscount, currencySymbol)}
                  </Typography>
                </Stack>
                <Divider />
                <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Total
                  </Typography>
                  <Typography variant="subtitle1" color="primary.main" sx={{ fontWeight: 800 }}>
                    {formatMoney(store.totalDue, currencySymbol)}
                  </Typography>
                </Stack>
              </Stack>

              <Button
                variant="contained"
                fullWidth
                size="large"
                endIcon={<ArrowForwardIcon />}
                sx={{ textTransform: 'none' }}
                disabled={store.cart.length === 0 || Boolean(activeEditingLoad)}
                onClick={() => setActiveDialog('checkout')}
              >
                {activeEditingLoad ? 'Finish editing load' : 'Checkout'}
              </Button>
            </Box>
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
        onAdd={(name, price, photo) => {
          store.addCustomCatalogItem({
            s: store.selectedService,
            name,
            price,
            photo,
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
      />
      <ChooseCustomerDialog
        open={activeDialog === 'choose-customer'}
        customers={store.customers}
        initialPickupDate={store.pickupDate}
        initialPickupTime={store.pickupTime}
        onClose={() => setActiveDialog('')}
        onSelectCustomer={store.selectCustomerForOrder}
        onOpenAddCustomer={() => setActiveDialog('add-customer')}
      />
      <OnCallPickupDialog
        open={activeDialog === 'oncall-pickup'}
        pickupDate={store.pickupDate}
        pickupTime={store.pickupTime}
        onClose={() => setActiveDialog('')}
        onSave={store.setOrderPickupSchedule}
      />
      <AddCustomerDialog
        open={activeDialog === 'add-customer'}
        onClose={() => setActiveDialog('')}
        onSave={(customer) => {
          const res = store.addCustomer(customer);
          if (res.ok) {
            store.selectCustomerForOrder(customer);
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
    </Box>
  );
};

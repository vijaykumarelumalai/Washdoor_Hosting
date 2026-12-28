import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import BoltIcon from '@mui/icons-material/Bolt';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CheckIcon from '@mui/icons-material/Check';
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
  customItemSignal?: number;
}

export const NewOrderScreen: React.FC<NewOrderScreenProps> = ({
  store,
  currencySymbol,
  customItemSignal = 0,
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
    if (customItemSignal > 0) {
      setActiveDialog('custom');
    }
  }, [customItemSignal]);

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
    return Object.keys(pieceRates)
      .map((k) => Number(k))
      .filter((itemIdx) => {
        if (!q) return true;
        const label = FOLDPOS_ITEMS[itemIdx] ?? '';
        const extraSearch = itemIdx === 1 ? 'pants trousers' : '';
        return `${label} ${extraSearch}`.toLowerCase().includes(q);
      });
  }, [pieceRates, searchQuery]);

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
      <Paper
        variant="outlined"
        sx={{
          p: 1,
          mb: 2.5,
          borderRadius: 3,
          bgcolor: 'background.paper',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: 'repeat(4, minmax(0, 1fr))',
              lg: `repeat(${FOLDPOS_SERVICES.length}, minmax(0, 1fr))`,
            },
            gap: 1,
          }}
        >
          {FOLDPOS_SERVICES.map((serviceName, idx) => {
            const IconComponent = SERVICE_ICONS[idx] ?? LocalLaundryServiceIcon;
            const isSelected = store.selectedService === idx;
            return (
              <Box
                key={serviceName}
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
                  py: 0.75,
                  cursor: 'pointer',
                  borderRadius: '999px',
                  border: '1px solid',
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  bgcolor: isSelected ? 'primary.main' : 'background.paper',
                  color: isSelected ? 'primary.contrastText' : 'text.primary',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                  minWidth: 0,
                  transition: 'border-color 0.15s ease, background-color 0.15s ease',
                  '&:hover': {
                    borderColor: isSelected ? 'primary.main' : 'primary.light',
                  },
                }}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  sx={{ minWidth: 0, flex: 1 }}
                >
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: isSelected
                        ? 'rgba(255, 255, 255, 0.22)'
                        : SERVICE_COLORS[idx]?.bg ?? 'action.hover',
                      color: isSelected
                        ? '#ffffff'
                        : SERVICE_COLORS[idx]?.fg ?? 'primary.main',
                      flexShrink: 0,
                    }}
                  >
                    <IconComponent sx={{ fontSize: 17 }} />
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      noWrap
                      sx={{ fontSize: '0.76rem', lineHeight: 1.2 }}
                    >
                      {serviceName}
                    </Typography>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        display: 'block',
                        fontSize: '0.66rem',
                        lineHeight: 1.2,
                        color: isSelected ? 'rgba(255, 255, 255, 0.85)' : 'text.secondary',
                      }}
                    >
                      {getServiceUnitLabel(idx)}
                    </Typography>
                  </Box>
                </Stack>
                {isSelected && (
                  <Box
                    sx={{
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      bgcolor: '#ffffff',
                      color: 'primary.main',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <CheckIcon sx={{ fontSize: 11 }} />
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Grid container spacing={2.5} alignItems="stretch">
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', flexDirection: 'column' }}>
          <Typography
            variant="overline"
            color="text.secondary"
            sx={{ display: 'block', mb: 1, fontWeight: 700, letterSpacing: 1 }}
          >
            02 ·{' '}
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
            />
          ) : (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2,
                height: { xs: 'auto', lg: 'calc(100vh - 235px)' },
                minHeight: { lg: 400 },
                maxHeight: { xs: 'none', lg: 680 },
                display: 'flex',
                flexDirection: 'column',
                overflow: { xs: 'visible', lg: 'hidden' },
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ sm: 'center' }}
                spacing={1.5}
                sx={{ mb: 2, flexShrink: 0 }}
              >
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="h6" fontWeight={700}>
                    {FOLDPOS_SERVICES[store.selectedService]}
                  </Typography>
                  <Chip
                    label={filteredItemIndices.length + filteredCustomItems.length}
                    size="small"
                  />
                </Stack>
                <Stack direction="row" spacing={1} alignItems="center">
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

              <Box
                sx={{
                  flex: { xs: 'none', lg: 1 },
                  minHeight: 0,
                  overflowY: { xs: 'visible', lg: 'auto' },
                  pr: { xs: 0, lg: 0.75 },
                  scrollbarWidth: 'thin',
                  '&::-webkit-scrollbar': { width: 6 },
                  '&::-webkit-scrollbar-thumb': {
                    bgcolor: 'divider',
                    borderRadius: 3,
                  },
                }}
              >
              <Grid container spacing={1.5}>
                {filteredCustomItems.map((customItem) => {
                  const line: PosCartLine = {
                    s: store.selectedService,
                    name: customItem.name,
                    price: customItem.price,
                    qty: 1,
                    fast: store.express,
                    photo: customItem.photo,
                  };
                  const existingLineIndex = store.cart.findIndex(
                    (c) =>
                      !c.w &&
                      c.s === store.selectedService &&
                      c.name === customItem.name &&
                      Boolean(c.fast) === store.express &&
                      c.price === customItem.price
                  );
                  const existingQty =
                    existingLineIndex >= 0 ? store.cart[existingLineIndex]?.qty ?? 0 : 0;

                  return (
                    <Grid size={{ xs: 6, sm: 4, md: 3 }} key={customItem.id}>
                      <Paper
                        variant="outlined"
                        onClick={() => store.addToCart(line)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            store.addToCart(line);
                          }
                        }}
                        sx={{
                          overflow: 'hidden',
                          cursor: 'pointer',
                          borderRadius: 2.5,
                          position: 'relative',
                          transition:
                            'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                          '&:hover': {
                            borderColor: 'primary.main',
                            boxShadow: 2,
                            transform: 'translateY(-2px)',
                          },
                        }}
                      >
                        {existingQty > 0 && (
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
                          justifyContent="space-between"
                          alignItems="center"
                          sx={{ p: 1.5 }}
                        >
                          <Box sx={{ minWidth: 0, pr: 1 }}>
                            <Typography variant="subtitle2" fontWeight={700} noWrap>
                              {customItem.name}
                            </Typography>
                            <Typography variant="body2" color="primary.main" fontWeight={600}>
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
                          {existingQty > 0 ? (
                            <Box
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              sx={{ flexShrink: 0 }}
                            >
                              <QuantityStepper
                                value={existingQty}
                                onChange={(nextQty) =>
                                  handleQuantityChange(existingLineIndex, nextQty)
                                }
                              />
                            </Box>
                          ) : (
                            <Box
                              sx={{
                                width: 30,
                                height: 30,
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                bgcolor: '#eef4ff',
                                color: 'primary.main',
                                flexShrink: 0,
                              }}
                            >
                              <AddIcon fontSize="small" />
                            </Box>
                          )}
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
                  const existingLineIndex = store.cart.findIndex(
                    (c) =>
                      c.i === itemIdx &&
                      c.s === store.selectedService &&
                      Boolean(c.fast) === store.express &&
                      c.price === basePrice
                  );
                  const existingQty =
                    existingLineIndex >= 0 ? store.cart[existingLineIndex]?.qty ?? 0 : 0;

                  return (
                    <Grid size={{ xs: 6, sm: 4, md: 3 }} key={itemIdx}>
                      <Paper
                        variant="outlined"
                        onClick={() => store.addToCart(line)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            store.addToCart(line);
                          }
                        }}
                        sx={{
                          overflow: 'hidden',
                          cursor: 'pointer',
                          borderRadius: 2.5,
                          position: 'relative',
                          transition:
                            'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
                          '&:hover': {
                            borderColor: 'primary.main',
                            boxShadow: 2,
                            transform: 'translateY(-2px)',
                          },
                          '&:active': {
                            transform: 'translateY(0)',
                          },
                        }}
                      >
                        {existingQty > 0 && (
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
                          justifyContent="space-between"
                          alignItems="center"
                          sx={{ p: 1.5 }}
                        >
                          <Box sx={{ minWidth: 0, pr: 1 }}>
                            <Typography variant="subtitle2" fontWeight={700} noWrap>
                              {line.name}
                            </Typography>
                            <Typography variant="body2" color="primary.main" fontWeight={600}>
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
                          {existingQty > 0 ? (
                            <Box
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              sx={{ flexShrink: 0 }}
                            >
                              <QuantityStepper
                                value={existingQty}
                                onChange={(nextQty) =>
                                  handleQuantityChange(existingLineIndex, nextQty)
                                }
                              />
                            </Box>
                          ) : (
                            <Box
                              sx={{
                                width: 30,
                                height: 30,
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                bgcolor: '#eef4ff',
                                color: 'primary.main',
                                flexShrink: 0,
                              }}
                            >
                              <AddIcon fontSize="small" />
                            </Box>
                          )}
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
              </Box>
            </Paper>
          )}
        </Grid>

        <Grid
          size={{ xs: 12, lg: 4 }}
          ref={billSectionRef}
          sx={{ display: 'flex', flexDirection: 'column' }}
        >
          <Typography
            variant="overline"
            color="text.secondary"
            sx={{
              display: { xs: 'none', lg: 'block' },
              mb: 1,
              fontWeight: 700,
              letterSpacing: 1,
            }}
          >
            03 · Order summary
          </Typography>
          <Paper
            variant="outlined"
            sx={{
              p: 2.25,
              borderRadius: 2.5,
              height: { xs: 'auto', lg: 'calc(100vh - 235px)' },
              minHeight: { lg: 400 },
              maxHeight: { xs: 'none', lg: 680 },
              display: 'flex',
              flexDirection: 'column',
              overflow: { xs: 'visible', lg: 'hidden' },
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 1,
                mb: 1.5,
                flexShrink: 0,
              }}
            >
              <Typography variant="subtitle1" fontWeight={700} sx={{ fontSize: '0.95rem' }}>
                Current order
              </Typography>
              {(store.cart.length > 0 || store.selectedCustomerPhone !== '') && (
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<DeleteOutlinedIcon fontSize="small" />}
                  onClick={() => setActiveDialog('clear')}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Clear
                </Button>
              )}
            </Box>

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
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                <PersonOutlinedIcon sx={{ color: '#1976D2' }} />
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Typography variant="body2" fontWeight={700} noWrap>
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
                    <Typography variant="caption" color="text.secondary" noWrap display="block">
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
              <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
                {totalItemsCount > 0 && (
                  <Chip
                    label={totalItemsCount}
                    size="small"
                    color="primary"
                    sx={{
                      height: 20,
                      minWidth: 20,
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      '& .MuiChip-label': { px: 0.75 },
                    }}
                  />
                )}
                <Typography
                  variant="caption"
                  fontWeight={700}
                  sx={{ color: '#1976D2' }}
                >
                  {store.selectedCustomerPhone ? 'Change' : '+ Add'}
                </Typography>
              </Stack>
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
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <PhoneInTalkOutlinedIcon sx={{ fontSize: 16, color: '#1976D2' }} />
                  <Typography variant="caption" fontWeight={700} sx={{ color: '#1976D2' }}>
                    On-Call Customer
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <CalendarTodayOutlinedIcon sx={{ fontSize: 14, color: '#1976D2' }} />
                    <Typography variant="caption" fontWeight={600} sx={{ color: '#1976D2' }}>
                      Pickup: {store.pickupDate || 'Set date'}
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <AccessTimeIcon sx={{ fontSize: 14, color: '#1976D2' }} />
                    <Typography variant="caption" fontWeight={600} sx={{ color: '#1976D2' }}>
                      {store.pickupTime || 'Set time'}
                    </Typography>
                  </Stack>
                </Stack>
              </Paper>
            )}

            <Box
              className="orders-new-scroll"
              sx={{
                flex: { xs: 'none', lg: 1 },
                minHeight: { xs: 120, lg: 0 },
                overflowY: { xs: 'visible', lg: 'auto' },
                pr: { xs: 0, lg: 0.75 },
                mb: 1.5,
                scrollbarWidth: 'thin',
                '&::-webkit-scrollbar': { width: 6 },
                '&::-webkit-scrollbar-thumb': {
                  bgcolor: 'divider',
                  borderRadius: 3,
                },
              }}
            >
              {store.cart.length === 0 ? (
                <Box sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
                  <ShoppingBasketOutlinedIcon sx={{ fontSize: 40, opacity: 0.5, mb: 1 }} />
                  <Typography variant="subtitle2" fontWeight={700}>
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
                          alignItems="center"
                          sx={{ minWidth: 0, flex: 1 }}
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
                            <Typography variant="body2" fontWeight={700} noWrap>
                              {line.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap display="block">
                              {line.detail ??
                                `${getServiceTitle(line.s)} · ${formatMoney(line.price, currencySymbol)} each`}
                              {line.fast ? ' · Express +50%' : ''}
                            </Typography>
                            <Typography variant="caption" fontWeight={700} color="primary.main">
                              {formatMoney(calculateLineCost(line), currencySymbol)}
                            </Typography>
                          </Box>
                        </Stack>

                        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexShrink: 0 }}>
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

            <Box sx={{ flexShrink: 0, pt: 0.5 }}>
              <Divider sx={{ mb: 1.5 }} />

              <Stack spacing={1} sx={{ mb: 2, px: 0.25 }}>
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '100%',
                    gap: 2,
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Subtotal
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {formatMoney(store.subtotal, currencySymbol)}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '100%',
                    gap: 2,
                  }}
                >
                  <Button
                    size="small"
                    startIcon={<PercentIcon sx={{ fontSize: 14 }} />}
                    disabled={store.subtotal === 0}
                    onClick={() => setActiveDialog('discount')}
                    sx={{ p: 0, minWidth: 0, textTransform: 'none', fontSize: '0.8rem' }}
                  >
                    {store.appliedDiscount > 0 ? 'Edit discount' : 'Add discount'}
                  </Button>
                  <Typography variant="body2" fontWeight={600}>
                    {store.appliedDiscount > 0 ? '−' : ''}
                    {formatMoney(store.appliedDiscount, currencySymbol)}
                  </Typography>
                </Box>
                <Divider sx={{ my: 0.5 }} />
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '100%',
                    gap: 2,
                    py: 0.25,
                  }}
                >
                  <Typography variant="subtitle1" fontWeight={700}>
                    Total
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={800} color="primary.main">
                    {formatMoney(store.totalDue, currencySymbol)}
                  </Typography>
                </Box>
              </Stack>

              <Button
                variant="contained"
                fullWidth
                size="large"
                endIcon={<ArrowForwardIcon />}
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

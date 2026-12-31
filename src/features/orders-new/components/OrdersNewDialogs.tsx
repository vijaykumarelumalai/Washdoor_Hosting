import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CheckIcon from '@mui/icons-material/Check';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckroomIcon from '@mui/icons-material/Checkroom';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import PaymentOutlinedIcon from '@mui/icons-material/PaymentOutlined';
import PersonIcon from '@mui/icons-material/Person';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PhoneInTalkOutlinedIcon from '@mui/icons-material/PhoneInTalkOutlined';
import PrintIcon from '@mui/icons-material/Print';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ScaleIcon from '@mui/icons-material/Scale';
import SearchIcon from '@mui/icons-material/Search';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { CustomerFormDialog } from './CustomerFormDialog';
import { CUSTOM_GARMENT_GALLERY, ItemPhoto } from './ItemPhoto';
import { OrderLaundryWorkspace } from './OrderLaundryWorkspace';
import type {
  CustomerType,
  GarmentSpriteRef,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PieceRateMap,
  PosCustomer,
  PosOrder,
  ServiceRateEntry,
  WeightRateTuple,
} from '../types/orderTypes';
import { ORDER_STATUSES } from '../types/orderTypes';
import type { CheckoutPayload } from '../hooks/useOrdersNewStore';
import {
  calculateLineCost,
  calculateLinesTotal,
  createDefaultRates,
  formatMoney,
  getServiceTitle,
  isWeightBasedService,
  quoteLoad,
  roundAmount,
} from '../utils/pricingCalculator';

interface DialogFrameProps {
  open: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: 'xs' | 'sm' | 'md';
  children: React.ReactNode;
}

const DialogFrame: React.FC<DialogFrameProps> = ({
  open,
  title,
  onClose,
  maxWidth = 'xs',
  children,
}) => (
  <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
    <DialogTitle
      className="no-print"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        pb: 1,
      }}
    >
      <Typography variant="h6" component="span" fontWeight={700}>
        {title}
      </Typography>
      <IconButton size="small" aria-label="Close" onClick={onClose}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </DialogTitle>
    {children}
  </Dialog>
);

export const AddCustomerDialog = CustomerFormDialog;

export interface ClearOrderDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ClearOrderDialog: React.FC<ClearOrderDialogProps> = ({
  open,
  onClose,
  onConfirm,
}) => (
  <DialogFrame open={open} title="Clear order?" onClose={onClose}>
    <DialogContent>
      <Typography variant="body2" color="text.secondary">
        This will remove all items, discount, and the selected customer from the current order.
      </Typography>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose}>Cancel</Button>
      <Button
        variant="contained"
        color="error"
        onClick={() => {
          onConfirm();
          onClose();
        }}
      >
        Remove all items and customer
      </Button>
    </DialogActions>
  </DialogFrame>
);

export interface CustomItemDialogProps {
  open: boolean;
  serviceIndex: number;
  currencySymbol: string;
  onClose: () => void;
  onAdd: (name: string, price: number, photo: GarmentSpriteRef, allServices?: boolean) => void;
  onAddMany?: (items: Array<{ name: string; price: number; photo: GarmentSpriteRef; allServices: boolean }>) => void;
}

export const CustomItemDialog: React.FC<CustomItemDialogProps> = ({
  open,
  serviceIndex,
  currencySymbol,
  onClose,
  onAdd,
  onAddMany,
}) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [imageFilter, setImageFilter] = useState('');
  const [uploadedItems, setUploadedItems] = useState<
    Array<{ id: string; label: string; photo: GarmentSpriteRef }>
  >([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(['base-0']);
  const [showInAllTabs, setShowInAllTabs] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setPrice('');
      setImageFilter('');
      setUploadedItems([]);
      setSelectedIds(['base-0']);
      setShowInAllTabs(true);
      setError('');
    }
  }, [open]);

  const allGalleryItems = useMemo(() => {
    const q = imageFilter.trim().toLowerCase();
    const combined = [
      ...uploadedItems,
      ...CUSTOM_GARMENT_GALLERY.map((g) => ({
        id: g.id,
        label: g.label,
        photo: { sheet: g.sheet, index: g.index, label: g.label } as GarmentSpriteRef,
      })),
    ];
    if (!q) return combined;
    return combined.filter((g) => g.label.toLowerCase().includes(q));
  }, [imageFilter, uploadedItems]);

  const handleUploadImages = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    files.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const cleanLabel = file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || 'Custom Garment';
        const id = `upload-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        const newItem = {
          id,
          label: cleanLabel,
          photo: {
            sheet: 'base' as const,
            index: 0,
            label: cleanLabel,
            customImageUrl: dataUrl,
          },
        };
        setUploadedItems((prev) => [newItem, ...prev]);
        setSelectedIds((prev) => [...prev.filter((x) => x !== 'base-0' || prev.length > 1), id]);
        if (files.length === 1 && !name.trim()) {
          setName(cleanLabel);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleToggleSelect = (item: { id: string; label: string; photo: GarmentSpriteRef }): void => {
    setSelectedIds((prev) => {
      const exists = prev.includes(item.id);
      if (exists) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== item.id);
      }
      const next = [...prev, item.id];
      if (next.length === 1 && !name.trim()) {
        setName(item.label);
      }
      return next;
    });
  };

  const [addedNotice, setAddedNotice] = useState('');

  const submitCustomItems = (closeAfter: boolean): boolean => {
    setError('');
    setAddedNotice('');
    const numPrice = price.trim() === '' ? 0 : Number(price);
    if (!Number.isFinite(numPrice) || numPrice < 0 || numPrice > 999999) {
      setError('Price must be 0 or greater.');
      return false;
    }
    const pool = [
      ...uploadedItems,
      ...CUSTOM_GARMENT_GALLERY.map((g) => ({
        id: g.id,
        label: g.label,
        photo: { sheet: g.sheet, index: g.index, label: g.label } as GarmentSpriteRef,
      })),
    ];
    const chosen = selectedIds
      .map((id) => pool.find((p) => p.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (chosen.length === 0) {
      setError('Select at least one garment image.');
      return false;
    }

    const trimmed = name.trim();
    if (chosen.length === 1) {
      const finalName = trimmed || chosen[0].label;
      if (!finalName || finalName.length > 48) {
        setError('Enter an item name (1–48 characters).');
        return false;
      }
      if (onAddMany) {
        onAddMany([{ name: finalName, price: roundAmount(numPrice), photo: chosen[0].photo, allServices: showInAllTabs }]);
      } else {
        onAdd(finalName, roundAmount(numPrice), chosen[0].photo, showInAllTabs);
      }
      if (closeAfter) {
        onClose();
      } else {
        setName('');
        setPrice('');
        setAddedNotice(`Added "${finalName}" to order.`);
      }
      return true;
    }

    const itemsToAdd = chosen.map((item) => ({
      name: trimmed ? `${trimmed} - ${item.label}`.slice(0, 48) : item.label.slice(0, 48),
      price: roundAmount(numPrice),
      photo: item.photo,
      allServices: showInAllTabs,
    }));
    if (onAddMany) {
      onAddMany(itemsToAdd);
    } else {
      itemsToAdd.forEach((it) => onAdd(it.name, it.price, it.photo, it.allServices));
    }
    if (closeAfter) {
      onClose();
    } else {
      setName('');
      setPrice('');
      setAddedNotice(`Added ${itemsToAdd.length} items to order.`);
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCustomItems(true);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      slotProps={{
        paper: {
          sx: { borderRadius: 3, overflow: 'hidden', bgcolor: '#ffffff' },
        },
      }}
    >
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle
          sx={{
            px: 2.5,
            py: 1.75,
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 2,
                bgcolor: '#eff6ff',
                color: '#1d4ed8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <CheckroomIcon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                Add Custom Item
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {getServiceTitle(serviceIndex)} · Add custom pieces with garment images (multi-select supported)
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" aria-label="Close" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ px: 2.5, py: 2 }}>
          <Stack spacing={1.75}>
            {error && <Alert severity="error">{error}</Alert>}
            {addedNotice && <Alert severity="success">{addedNotice}</Alert>}
            <Grid container spacing={1.25} sx={{ alignItems: 'flex-end' }}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#334155', display: 'block', mb: 0.5 }}>
                  {selectedIds.length > 1 ? 'Name prefix (optional)' : 'Item name *'}
                </Typography>
                <TextField
                  required={selectedIds.length <= 1}
                  fullWidth
                  size="small"
                  placeholder={selectedIds.length > 1 ? `${selectedIds.length} items selected (uses garment names)` : 'e.g., Silk Saree, Blazer'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 48 } }}
                />
              </Grid>
              <Grid size={{ xs: 8, sm: 5 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: '#334155' }}>
                    Price per piece ({currencySymbol})
                  </Typography>
                  <Chip
                    size="small"
                    label="Optional"
                    sx={{ height: 18, fontSize: '0.65rem', fontWeight: 600, bgcolor: '#f1f5f9', color: '#64748b' }}
                  />
                </Stack>
                <TextField
                  type="number"
                  fullWidth
                  size="small"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  slotProps={{ htmlInput: { min: 0, max: 999999, step: 0.01 } }}
                />
              </Grid>
              <Grid size={{ xs: 4, sm: 2 }}>
                <Button
                  type="button"
                  fullWidth
                  variant="contained"
                  onClick={() => submitCustomItems(false)}
                  sx={{
                    height: 40,
                    textTransform: 'none',
                    fontWeight: 700,
                    borderRadius: 1.75,
                    bgcolor: '#1a56db',
                    whiteSpace: 'nowrap',
                  }}
                >
                  + Add
                </Button>
              </Grid>
            </Grid>

            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.75 }}>
                <Typography variant="caption" fontWeight={800} sx={{ color: '#0f172a' }}>
                  Select Garment Image ({allGalleryItems.length})
                </Typography>
                <Chip
                  size="small"
                  label={`${selectedIds.length} selected`}
                  sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8' }}
                />
              </Stack>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ mb: 1.25, alignItems: { xs: 'stretch', sm: 'center' } }}
              >
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Filter images..."
                  value={imageFilter}
                  onChange={(e) => setImageFilter(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <SearchIcon
                          fontSize="small"
                          color="action"
                          sx={{ mr: 0.75, flexShrink: 0 }}
                        />
                      ),
                    },
                  }}
                  sx={{
                    flex: 1,
                    '& .MuiOutlinedInput-root': {
                      height: 36,
                      borderRadius: 1.75,
                      bgcolor: '#ffffff',
                    },
                    '&&& input.MuiInputBase-input': {
                      border: 'none !important',
                      background: 'transparent !important',
                      boxShadow: 'none !important',
                      height: '36px !important',
                      minHeight: '36px !important',
                      px: '0 !important',
                      fontSize: '0.84rem !important',
                    },
                  }}
                />
                <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    startIcon={<AddPhotoAlternateOutlinedIcon fontSize="small" />}
                    sx={{ borderRadius: 1.75, textTransform: 'none', fontWeight: 700, py: 0.65, px: 1.5, borderColor: '#cbd5e1', color: '#334155' }}
                  >
                    Upload image
                    <input hidden type="file" accept="image/*" multiple onChange={handleUploadImages} />
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      const visibleIds = allGalleryItems.map((i) => i.id);
                      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
                      setSelectedIds(allSelected ? [visibleIds[0] ?? 'base-0'] : Array.from(new Set([...selectedIds, ...visibleIds])));
                    }}
                    sx={{ borderRadius: 1.75, textTransform: 'none', fontWeight: 700, py: 0.65, px: 1.5, borderColor: '#cbd5e1', color: '#334155' }}
                  >
                    {allGalleryItems.length > 0 && allGalleryItems.every((i) => selectedIds.includes(i.id)) ? 'Clear' : 'Select all'}
                  </Button>
                </Stack>
              </Stack>

              <Paper
                variant="outlined"
                className="orders-new-scroll"
                sx={{
                  p: 1.5,
                  height: 240,
                  overflowY: 'scroll',
                  borderRadius: 2,
                  bgcolor: 'background.default',
                }}
              >
                <Grid container spacing={1.25}>
                  {allGalleryItems.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <Grid size={{ xs: 4, sm: 3 }} key={item.id}>
                        <Paper
                          variant="outlined"
                          onClick={() => handleToggleSelect(item)}
                          sx={{
                            position: 'relative',
                            cursor: 'pointer',
                            overflow: 'hidden',
                            borderRadius: 1.5,
                            borderColor: isSelected ? 'primary.main' : 'divider',
                            borderWidth: isSelected ? 2 : 1,
                            bgcolor: isSelected ? '#eef4ff' : 'background.paper',
                          }}
                        >
                          <Checkbox
                            size="small"
                            checked={isSelected}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSelect(item);
                            }}
                            slotProps={{ input: { 'aria-label': `Select ${item.label}` } }}
                            sx={{
                              position: 'absolute',
                              top: 2,
                              right: 2,
                              p: 0.25,
                              bgcolor: 'rgba(255,255,255,0.88)',
                              borderRadius: 1,
                              zIndex: 1,
                              '&:hover': { bgcolor: '#ffffff' },
                            }}
                          />
                          <ItemPhoto
                            sheet={item.photo.sheet}
                            itemIndex={item.photo.index}
                            customImageUrl={item.photo.customImageUrl}
                            height={64}
                          />
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{
                              display: 'block',
                              px: 0.75,
                              py: 0.5,
                              textAlign: 'center',
                              fontWeight: isSelected ? 700 : 500,
                              color: isSelected ? 'primary.main' : 'text.primary',
                            }}
                          >
                            {item.label}
                          </Typography>
                        </Paper>
                      </Grid>
                    );
                  })}
                </Grid>
              </Paper>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{
            px: 2.5,
            py: 1.5,
            borderTop: '1px solid #e2e8f0',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={showInAllTabs}
                onChange={(e) => setShowInAllTabs(e.target.checked)}
              />
            }
            label={
              <Typography variant="caption" sx={{ fontWeight: 600 }}>
                Show added item(s) across all service &amp; category tabs
              </Typography>
            }
          />
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              onClick={onClose}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1.75, borderColor: '#cbd5e1', color: '#334155' }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1.75, bgcolor: '#1a56db', gap: 1 }}
            >
              <span>Add to order</span>
              <Box
                component="span"
                sx={{
                  px: 0.85,
                  py: 0.1,
                  borderRadius: 99,
                  bgcolor: 'rgba(255,255,255,0.22)',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  lineHeight: 1.4,
                }}
              >
                {selectedIds.length}
              </Box>
            </Button>
          </Stack>
        </DialogActions>
      </Box>
    </Dialog>
  );
};

export interface ChooseCustomerDialogProps {
  open: boolean;
  customers: PosCustomer[];
  initialPickupDate?: string;
  initialPickupTime?: string;
  onClose: () => void;
  onSelectCustomer: (
    customer: PosCustomer,
    customerType?: CustomerType,
    addressLabel?: string,
    addressText?: string,
    pickupDate?: string,
    pickupTime?: string
  ) => void;
  onOpenAddCustomer: () => void;
  onQuickAddCustomer?: (customer: PosCustomer) => { ok: boolean; error?: string };
  onEditCustomer?: (customer: PosCustomer) => void;
}

export const ChooseCustomerDialog: React.FC<ChooseCustomerDialogProps> = ({
  open,
  customers,
  initialPickupDate = '',
  initialPickupTime = '',
  onClose,
  onSelectCustomer,
  onOpenAddCustomer,
  onQuickAddCustomer,
  onEditCustomer,
}) => {
  const [query, setQuery] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickAddress, setQuickAddress] = useState('');
  const [quickError, setQuickError] = useState('');
  const [pickingAddressFor, setPickingAddressFor] = useState<PosCustomer | null>(null);
  const [onCallStep, setOnCallStep] = useState(false);
  const [pickupDate, setPickupDate] = useState(initialPickupDate);
  const [pickupTime, setPickupTime] = useState(initialPickupTime);
  const [onCallError, setOnCallError] = useState('');

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setQuickName('');
      setQuickPhone('');
      setQuickAddress('');
      setQuickError('');
      setPickingAddressFor(null);
      setOnCallStep(false);
      setPickupDate(initialPickupDate || today);
      setPickupTime(initialPickupTime || '10:30');
      setOnCallError('');
    }
  }, [initialPickupDate, initialPickupTime, open, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      `${c.name} ${c.phone} ${c.address ?? ''}`.toLowerCase().includes(q)
    );
  }, [customers, query]);

  const handleCustomerClick = (customer: PosCustomer): void => {
    if (customer.additionalAddresses && customer.additionalAddresses.length > 0) {
      setPickingAddressFor(customer);
      return;
    }
    onSelectCustomer(customer, customer.customerType ?? 'Regular');
    onClose();
  };

  const handleConfirmOnCall = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!pickupDate || !pickupTime) {
      setOnCallError('Pickup Date and Pickup Time are mandatory for On-Call orders.');
      return;
    }
    onSelectCustomer(
      { name: 'On-Call customer', phone: '', customerType: 'On-Call' },
      'On-Call',
      undefined,
      undefined,
      pickupDate,
      pickupTime
    );
    onClose();
  };

  return (
    <DialogFrame open={open} title="Choose customer" onClose={onClose} maxWidth="sm">
      <DialogContent>
        {onCallStep ? (
          <Box component="form" onSubmit={handleConfirmOnCall}>
            <Stack spacing={2}>
              <Alert severity="info">
                Enter mandatory pickup schedule for this On-Call customer order.
              </Alert>
              {onCallError && <Alert severity="error">{onCallError}</Alert>}
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Pickup Date"
                    type="date"
                    required
                    fullWidth
                    size="small"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    slotProps={{
                      inputLabel: { shrink: true },
                      htmlInput: { min: today },
                    }}
                    sx={{ '& .MuiOutlinedInput-root': { height: 40 } }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Pickup Time"
                    type="time"
                    required
                    fullWidth
                    size="small"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ '& .MuiOutlinedInput-root': { height: 40 } }}
                  />
                </Grid>
              </Grid>
              <Stack direction="row" justifyContent="space-between" sx={{ pt: 1 }}>
                <Button onClick={() => setOnCallStep(false)}>Back</Button>
                <Button type="submit" variant="contained" sx={{ bgcolor: '#1976D2' }}>
                  Confirm On-Call Pickup
                </Button>
              </Stack>
            </Stack>
          </Box>
        ) : pickingAddressFor ? (
          <Stack spacing={1.5}>
            <Typography variant="subtitle2" fontWeight={700}>
              Select delivery / pickup address for {pickingAddressFor.name}
            </Typography>
            <List dense>
              {pickingAddressFor.address && (
                <ListItemButton
                  onClick={() => {
                    const addr = [
                      pickingAddressFor.address,
                      pickingAddressFor.city,
                      pickingAddressFor.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ');
                    onSelectCustomer(
                      pickingAddressFor,
                      pickingAddressFor.customerType ?? 'Regular',
                      'Primary',
                      addr
                    );
                    onClose();
                  }}
                >
                  <ListItemText
                    primary="Primary Address"
                    secondary={[
                      pickingAddressFor.address,
                      pickingAddressFor.city,
                      pickingAddressFor.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  />
                </ListItemButton>
              )}
              {(pickingAddressFor.additionalAddresses ?? []).map((addr) => {
                const full = [addr.addressLine, addr.city, addr.pincode]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <ListItemButton
                    key={addr.id}
                    onClick={() => {
                      onSelectCustomer(
                        pickingAddressFor,
                        pickingAddressFor.customerType ?? 'Regular',
                        addr.label,
                        full
                      );
                      onClose();
                    }}
                  >
                    <ListItemText primary={`${addr.label} Address`} secondary={full} />
                  </ListItemButton>
                );
              })}
            </List>
            <Button size="small" onClick={() => setPickingAddressFor(null)}>
              Back to customers
            </Button>
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <Button
              variant="contained"
              startIcon={<PersonAddIcon />}
              fullWidth
              onClick={() => {
                onClose();
                onOpenAddCustomer();
              }}
            >
              Add customer
            </Button>
            {onQuickAddCustomer && (
              <Box
                component="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmedName = quickName.trim();
                  const trimmedPhone = quickPhone.trim();
                  if (!trimmedName) {
                    setQuickError('Enter customer name.');
                    return;
                  }
                  if (trimmedPhone.length !== 10) {
                    setQuickError('Enter a valid 10-digit phone number.');
                    return;
                  }
                  const newCust: PosCustomer = {
                    name: trimmedName,
                    phone: trimmedPhone,
                    customerType: 'Regular',
                    address: quickAddress.trim() || undefined,
                  };
                  const res = onQuickAddCustomer(newCust);
                  if (!res.ok) {
                    setQuickError(res.error || 'Could not add customer.');
                    return;
                  }
                  onSelectCustomer(newCust, 'Regular');
                  onClose();
                }}
                sx={{ p: 1, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}
              >
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'center' }}>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="Customer name"
                    value={quickName}
                    onChange={(e) => {
                      setQuickName(e.target.value);
                      setQuickError('');
                    }}
                  />
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="10-digit phone"
                    value={quickPhone}
                    onChange={(e) => {
                      setQuickPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      setQuickError('');
                    }}
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    size="small"
                    sx={{ px: 2.5, py: 0.85, textTransform: 'none', fontWeight: 700, flexShrink: 0 }}
                  >
                    Add
                  </Button>
                </Stack>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Address (optional)"
                  value={quickAddress}
                  onChange={(e) => setQuickAddress(e.target.value)}
                  sx={{ mt: 1 }}
                />
                {quickError && (
                  <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5, fontWeight: 600 }}>
                    {quickError}
                  </Typography>
                )}
              </Box>
            )}
            <Grid container spacing={1}>
              <Grid size={{ xs: 6 }}>
                <Button
                  variant="outlined"
                  startIcon={<StorefrontOutlinedIcon />}
                  fullWidth
                  onClick={() => {
                    onSelectCustomer(
                      { name: 'Walk-in customer', phone: '', customerType: 'Walk-in' },
                      'Walk-in'
                    );
                    onClose();
                  }}
                >
                  Walk-in customer
                </Button>
              </Grid>
              <Grid size={{ xs: 6 }}>
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<PhoneInTalkOutlinedIcon />}
                  fullWidth
                  onClick={() => setOnCallStep(true)}
                >
                  On-Call customer
                </Button>
              </Grid>
            </Grid>
            <TextField
              size="small"
              fullWidth
              placeholder="Search name, phone or address"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <List
              dense
              className="orders-new-scroll"
              sx={{ maxHeight: 240, overflowY: 'auto' }}
            >
              {filtered.map((customer) => (
                <ListItemButton
                  key={customer.phone}
                  onClick={() => handleCustomerClick(customer)}
                >
                  <ListItemText
                    primary={`${customer.name} · ${customer.phone}`}
                    secondary={
                      [customer.address, customer.city].filter(Boolean).join(', ') ||
                      customer.customerType ||
                      'Regular'
                    }
                  />
                  {customer.additionalAddresses &&
                    customer.additionalAddresses.length > 0 && (
                      <Chip
                        label={`${customer.additionalAddresses.length + (customer.address ? 1 : 0)} addrs`}
                        size="small"
                        variant="outlined"
                        sx={{ mr: 0.75 }}
                      />
                    )}
                  {onEditCustomer && (
                    <IconButton
                      size="small"
                      aria-label={`Edit ${customer.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditCustomer(customer);
                      }}
                      sx={{ color: 'primary.main', ml: 0.5 }}
                    >
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                  )}
                </ListItemButton>
              ))}
              {filtered.length === 0 && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ py: 1, textAlign: 'center' }}
                >
                  No matching saved customers
                </Typography>
              )}
            </List>
          </Stack>
        )}
      </DialogContent>
    </DialogFrame>
  );
};

export interface DiscountDialogProps {
  open: boolean;
  subtotal: number;
  currentDiscount: number;
  currencySymbol: string;
  onClose: () => void;
  onApply: (amount: number) => void;
}

export const DiscountDialog: React.FC<DiscountDialogProps> = ({
  open,
  subtotal,
  currentDiscount,
  currencySymbol,
  onClose,
  onApply,
}) => {
  const [amount, setAmount] = useState(String(currentDiscount));
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setAmount(String(currentDiscount));
      setError('');
    }
  }, [currentDiscount, open]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num < 0 || num > subtotal) {
      setError(
        `Discount must be between 0 and ${formatMoney(subtotal, currencySymbol)}.`
      );
      return;
    }
    onApply(roundAmount(num));
    onClose();
  };

  return (
    <DialogFrame open={open} title="Discount" onClose={onClose}>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label={`Amount off (${currencySymbol})`}
              type="number"
              required
              fullWidth
              size="small"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              slotProps={{ htmlInput: { min: 0, max: subtotal, step: 0.01 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Apply discount
          </Button>
        </DialogActions>
      </Box>
    </DialogFrame>
  );
};

export interface OnCallPickupDialogProps {
  open: boolean;
  pickupDate: string;
  pickupTime: string;
  onClose: () => void;
  onSave: (pickupDate: string, pickupTime: string) => void;
}

export const OnCallPickupDialog: React.FC<OnCallPickupDialogProps> = ({
  open,
  pickupDate: initialDate,
  pickupTime: initialTime,
  onClose,
  onSave,
}) => {
  const [pickupDate, setPickupDate] = useState(initialDate);
  const [pickupTime, setPickupTime] = useState(initialTime);
  const [error, setError] = useState('');

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }, []);

  useEffect(() => {
    if (open) {
      setPickupDate(initialDate || today);
      setPickupTime(initialTime || '10:30');
      setError('');
    }
  }, [initialDate, initialTime, open, today]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!pickupDate || !pickupTime) {
      setError('Both Pickup Date and Pickup Time are required.');
      return;
    }
    onSave(pickupDate, pickupTime);
    onClose();
  };

  return (
    <DialogFrame open={open} title="On-Call Pickup Schedule" onClose={onClose} maxWidth="xs">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Pickup Date"
              type="date"
              required
              fullWidth
              size="small"
              value={pickupDate}
              onChange={(e) => setPickupDate(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: today },
              }}
              sx={{ '& .MuiOutlinedInput-root': { height: 40 } }}
            />
            <TextField
              label="Pickup Time"
              type="time"
              required
              fullWidth
              size="small"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ '& .MuiOutlinedInput-root': { height: 40 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" sx={{ bgcolor: '#1976D2' }}>
            Save Schedule
          </Button>
        </DialogActions>
      </Box>
    </DialogFrame>
  );
};

export interface CheckoutDialogProps {
  open: boolean;
  customer: PosCustomer;
  customerType: CustomerType;
  selectedAddressLabel: string;
  selectedAddressText: string;
  pickupDate: string;
  pickupTime: string;
  subtotal: number;
  discount: number;
  totalDue: number;
  currencySymbol: string;
  onClose: () => void;
  onPlaceOrder: (payload: CheckoutPayload) => void;
}

export const CheckoutDialog: React.FC<CheckoutDialogProps> = ({
  open,
  customer,
  customerType: initialCustomerType,
  selectedAddressLabel,
  selectedAddressText,
  pickupDate: initialPickupDate,
  pickupTime: initialPickupTime,
  subtotal,
  discount,
  totalDue,
  currencySymbol,
  onClose,
  onPlaceOrder,
}) => {
  const [payment, setPayment] = useState<PaymentStatus>('Unpaid');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [customerType, setCustomerType] = useState<CustomerType>(initialCustomerType);
  const [pickupDate, setPickupDate] = useState(initialPickupDate);
  const [pickupTime, setPickupTime] = useState(initialPickupTime);
  const [assignedDriver, setAssignedDriver] = useState('');
  const [delivery, setDelivery] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }, []);

  useEffect(() => {
    if (open) {
      setPayment('Unpaid');
      setMethod('Cash');
      setCustomerType(initialCustomerType);
      setPickupDate(initialPickupDate || today);
      setPickupTime(initialPickupTime || '10:30');
      setAssignedDriver('');
      setDelivery('');
      setNotes('');
      setError('');
    }
  }, [initialCustomerType, initialPickupDate, initialPickupTime, open, today]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (customerType === 'On-Call' && (!pickupDate || !pickupTime)) {
      setError('Pickup Date and Pickup Time are mandatory for On-Call orders.');
      return;
    }
    onPlaceOrder({
      payment,
      method,
      customerType,
      pickupDate: customerType === 'On-Call' ? pickupDate : undefined,
      pickupTime: customerType === 'On-Call' ? pickupTime : undefined,
      assignedDriver: assignedDriver.trim() || undefined,
      selectedAddressLabel: selectedAddressLabel || undefined,
      selectedAddressText: selectedAddressText || undefined,
      delivery: delivery || undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <DialogFrame open={open} title="Checkout" onClose={onClose} maxWidth="md">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 7 }}>
                <Stack spacing={2}>
                  <Box sx={{ p: 1.5, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                      <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{customer.name}</Typography>
                        <Typography variant="body2" color="text.secondary">{customer.phone}</Typography>
                      </Box>
                      <Chip label={customerType} size="small" color="primary" variant="outlined" />
                    </Stack>
                    {selectedAddressText && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {selectedAddressLabel ? `${selectedAddressLabel}: ` : ''}
                        {selectedAddressText}
                      </Typography>
                    )}
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 700 }}>Customer Type</Typography>
                    <Stack direction="row" spacing={1}>
                      {(['Walk-in', 'On-Call', 'Regular'] as CustomerType[]).map((option) => (
                        <Button key={option} fullWidth aria-pressed={customerType === option} variant={customerType === option ? 'contained' : 'outlined'} onClick={() => setCustomerType(option)} sx={{ borderRadius: '999px', fontWeight: 700, textTransform: 'none' }}>
                          {option}
                        </Button>
                      ))}
                    </Stack>
                  </Box>

                  {customerType === 'On-Call' && (
                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Pickup Date" type="date" required fullWidth size="small" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today } }} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField label="Pickup Time" type="time" required fullWidth size="small" value={pickupTime} onChange={(e) => setPickupTime(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                      </Grid>
                    </Grid>
                  )}

                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField label="Assigned Driver (optional)" placeholder="e.g. Ramesh" fullWidth size="small" value={assignedDriver} onChange={(e) => setAssignedDriver(e.target.value)} />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField label="Due date (optional)" type="date" fullWidth size="small" value={delivery} onChange={(e) => setDelivery(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today } }} />
                    </Grid>
                  </Grid>

                  <TextField label="Order notes" fullWidth size="small" multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} helperText={`${notes.length}/200`} slotProps={{ htmlInput: { maxLength: 200 } }} />
                </Stack>
              </Grid>

              <Grid size={{ xs: 12, md: 5 }}>
                <Box sx={{ p: 2, borderRadius: 3, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Stack spacing={2}>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">Total to pay</Typography>
                      <Typography variant="h4" color="primary.main" sx={{ fontWeight: 800 }}>{formatMoney(totalDue, currencySymbol)}</Typography>
                    </Box>
                    <Divider />
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                      <Typography variant="body2" color="text.secondary">Subtotal</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(subtotal, currencySymbol)}</Typography>
                    </Stack>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                      <Typography variant="body2" color="text.secondary">Discount</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{discount > 0 ? '\u2212' : ''}{formatMoney(discount, currencySymbol)}</Typography>
                    </Stack>
                    <Divider />
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 700 }}>Payment</Typography>
                      <Stack direction="row" spacing={1}>
                        {(['Unpaid', 'Paid'] as PaymentStatus[]).map((option) => (
                          <Button key={option} fullWidth aria-pressed={payment === option} variant={payment === option ? 'contained' : 'outlined'} onClick={() => setPayment(option)} sx={{ borderRadius: '999px', fontWeight: 700, textTransform: 'none' }}>
                            {option}
                          </Button>
                        ))}
                      </Stack>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 700 }}>Method</Typography>
                      <Stack direction="row" spacing={1}>
                        {(['Cash', 'UPI', 'Card'] as PaymentMethod[]).map((option) => (
                          <Button key={option} fullWidth aria-pressed={method === option} variant={method === option ? 'contained' : 'outlined'} onClick={() => setMethod(option)} sx={{ borderRadius: '999px', fontWeight: 700, textTransform: 'none' }}>
                            {option}
                          </Button>
                        ))}
                      </Stack>
                    </Box>
                  </Stack>
                </Box>
              </Grid>
            </Grid>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" size="large" sx={{ flex: 1, py: 1.5, borderRadius: '999px', fontSize: '1rem', fontWeight: 800, textTransform: 'none' }}>
            Place order {'\u00B7'} {formatMoney(totalDue, currencySymbol)}
          </Button>
        </DialogActions>
      </Box>
    </DialogFrame>
  );
};

export interface OrderDetailsDialogProps {
  open: boolean;
  title: string;
  order: PosOrder | null;
  currencySymbol: string;
  showViewOrdersButton?: boolean;
  onClose: () => void;
  onUpdateOrder: (
    id: string,
    data: Partial<PosOrder>
  ) => void;
  onViewOrders?: () => void;
  onEdit?: () => void;
}

export const OrderDetailsDialog: React.FC<OrderDetailsDialogProps> = ({
  open,
  title,
  order,
  currencySymbol,
  showViewOrdersButton = false,
  onClose,
  onUpdateOrder,
  onViewOrders,
  onEdit,
}) => {
  const [driverInput, setDriverInput] = useState('');
  const [showMore, setShowMore] = useState(false);
  useEffect(() => {
    setShowMore(false);
  }, [order?.id, open]);

  useEffect(() => {
    setDriverInput(order?.assignedDriver ?? '');
  }, [order?.assignedDriver, order?.id]);

  if (!order) return null;

  const statusIdx = ORDER_STATUSES.indexOf(order.status);
  const canAdvance = statusIdx >= 0 && statusIdx < 3;
  const nextStatus = canAdvance ? ORDER_STATUSES[statusIdx + 1] : null;

  const handlePrintReceipt = (): void => {
    document.body.classList.add('orders-new-printing');
    const cleanup = (): void => {
      document.body.classList.remove('orders-new-printing');
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const customerTypeLabel = order.customerType ?? order.person.customerType ?? 'Walk-in';
  const addressText = order.selectedAddressText || order.person.address;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xl"
      slotProps={{
        paper: {
          sx: {
            maxWidth: showMore ? 1120 : 600,
            borderRadius: 2.5,
            overflow: 'hidden',
            maxHeight: '94vh',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}
    >
      <DialogTitle
        className="no-print"
        sx={{
          bgcolor: '#1565C0',
          color: '#ffffff !important',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'nowrap',
          gap: 1.5,
          px: 2.5,
          py: 1.25,
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ color: '#ffffff', minWidth: 0, flexShrink: 1 }}
        >
          <ReceiptLongIcon fontSize="small" sx={{ color: '#ffffff', flexShrink: 0 }} />
          <Typography
            variant="h6"
            component="span"
            fontWeight={700}
            noWrap
            sx={{ color: '#ffffff !important', lineHeight: 1.2 }}
          >
            {title}
          </Typography>
        </Stack>
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ flexShrink: 0, flexWrap: 'nowrap' }}
        >
          <Chip
            icon={<CheckCircleIcon sx={{ fontSize: '15px !important', color: '#16a34a !important' }} />}
            label={customerTypeLabel}
            size="small"
            sx={{
              height: 26,
              bgcolor: '#dcfce7',
              color: '#166534',
              fontWeight: 700,
              borderRadius: 99,
              px: 0.5,
              whiteSpace: 'nowrap',
            }}
          />
          <Chip
            label={order.status}
            size="small"
            color={
              order.status === 'Cancelled'
                ? 'error'
                : order.status === 'Collected / Delivered'
                  ? 'success'
                  : 'default'
            }
            sx={{
              height: 26,
              fontWeight: 700,
              borderRadius: 99,
              px: 0.5,
              whiteSpace: 'nowrap',
              ...(order.status !== 'Cancelled' && order.status !== 'Collected / Delivered'
                ? { bgcolor: '#ffffff', color: '#1565C0' }
                : {}),
            }}
          />
          {showViewOrdersButton && onViewOrders && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                onClose();
                onViewOrders();
              }}
              sx={{
                height: 26,
                color: '#ffffff',
                borderColor: 'rgba(255,255,255,0.5)',
                textTransform: 'none',
                fontWeight: 700,
              }}
            >
              View Orders
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={<PrintIcon sx={{ fontSize: 15 }} />}
            onClick={handlePrintReceipt}
            sx={{
              height: 26,
              color: '#ffffff',
              borderColor: 'rgba(255,255,255,0.5)',
              textTransform: 'none',
              fontWeight: 700,
            }}
          >
            Print Receipt
          </Button>
          <IconButton
            size="small"
            aria-label="Close"
            onClick={onClose}
            sx={{ color: '#ffffff', ml: 0.25, '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.14)' } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent
        sx={{
          pt: '16px !important',
          pb: 2,
          px: 2.5,
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflowY: showMore ? 'hidden' : 'auto',
        }}
      >
        {showMore ? (
          <OrderLaundryWorkspace
          order={order}
          currencySymbol={currencySymbol}
          onSaveOrder={onUpdateOrder}
          onCancel={onClose}
        />
        ) : (
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>{order.id}</Typography>
              <Typography variant="body2" color="text.secondary">{order.time}</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{order.person.name} {order.person.phone}</Typography>
              {addressText && <Typography variant="body2" color="text.secondary">{addressText}</Typography>}
            </Box>
            <Divider />
            {order.cart.map((line, i) => (
              <Stack key={i} direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                <Typography variant="body2">{line.name} ({line.detail ?? getServiceTitle(line.s)})</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>x {line.qty}</Typography>
              </Stack>
            ))}
            <Divider />
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Typography variant="h6" color="primary.main" sx={{ fontWeight: 800 }}>Total {formatMoney(order.due, currencySymbol)}</Typography>
              <Chip size="small" color={order.payment === 'Paid' ? 'success' : 'error'} label={`${order.payment} - ${order.method}`} sx={{ fontWeight: 700 }} />
            </Stack>
            <Typography variant="body2">Driver: {order.assignedDriver || 'Unassigned'}</Typography>
            {order.notes && <Typography variant="body2" color="text.secondary">Notes: {order.notes}</Typography>}
            <Stack direction="row" className="no-print" sx={{ justifyContent: 'flex-end', gap: 1 }}>
              {onEdit && <Button variant="contained" onClick={onEdit}>Edit</Button>}
              <Button variant="outlined" onClick={() => setShowMore(true)}>More details</Button>
            </Stack>
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
};

const SERVICE_ZONE_OPTIONS = [
  'Zone A · Central',
  'Zone B · North',
  'Zone C · South',
  'Zone D · Outskirts',
] as const;

export interface EditOrderDialogProps {
  open: boolean;
  order: PosOrder | null;
  rateBook?: ServiceRateEntry[];
  onClose: () => void;
  onSave: (id: string, data: Partial<PosOrder>) => void;
}

export const EditOrderDialog: React.FC<EditOrderDialogProps> = ({
  open,
  order,
  rateBook,
  onClose,
  onSave,
}) => {
  const [status, setStatus] = useState<OrderStatus>('Orders Received');
  const [payment, setPayment] = useState<PaymentStatus>('Unpaid');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [customerType, setCustomerType] = useState<CustomerType>('Walk-in');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [assignedDriver, setAssignedDriver] = useState('');
  const [delivery, setDelivery] = useState('');
  const [weightKgInput, setWeightKgInput] = useState('');
  const [serviceZone, setServiceZone] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!order || !open) return;
    setStatus(order.status);
    setPayment(order.payment);
    setMethod(order.method);
    setCustomerType(order.customerType ?? 'Walk-in');
    setPickupDate(order.pickupDate ?? '');
    setPickupTime(order.pickupTime ?? '');
    setAssignedDriver(order.assignedDriver ?? '');
    setDelivery(order.delivery ?? '');
    const cartWeightSum = order.cart.reduce((sum, line) => {
      const w = Number(line.w);
      return Number.isFinite(w) && w > 0 ? sum + w : sum;
    }, 0);
    const initialWeight =
      order.weightKg !== undefined && order.weightKg > 0
        ? order.weightKg
        : cartWeightSum > 0
          ? roundAmount(cartWeightSum)
          : undefined;
    setWeightKgInput(initialWeight !== undefined ? String(initialWeight) : '');
    setServiceZone(order.serviceZone ?? order.person.serviceZone ?? '');
    setNotes(order.notes ?? '');
  }, [open, order]);

  if (!order) return null;

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const parsedWeight = Number(weightKgInput);
    const hasValidWeight =
      weightKgInput.trim() !== '' &&
      Number.isFinite(parsedWeight) &&
      parsedWeight > 0;
    const nextWeightKg = hasValidWeight ? roundAmount(parsedWeight) : undefined;
    const nextZone = serviceZone.trim() || undefined;

    const payload: Partial<PosOrder> = {
      status,
      payment,
      method,
      customerType,
      pickupDate: customerType === 'On-Call' ? pickupDate : undefined,
      pickupTime: customerType === 'On-Call' ? pickupTime : undefined,
      assignedDriver: assignedDriver.trim(),
      delivery,
      serviceZone: nextZone,
      person: {
        ...order.person,
        serviceZone: nextZone,
      },
      weightKg: nextWeightKg,
      notes: notes.trim(),
    };

    if (nextWeightKg !== undefined) {
      const weightLineIndices = order.cart
        .map((line, idx) => (Boolean(line.w) || isWeightBasedService(line.s) ? idx : -1))
        .filter((idx) => idx >= 0);

      if (weightLineIndices.length > 0) {
        const rates = rateBook ?? createDefaultRates();
        const steamEntry = rates[0];
        const steamIronRates: PieceRateMap =
          steamEntry && !Array.isArray(steamEntry) ? steamEntry : {};
        const currentTotalWeight = weightLineIndices.reduce((sum, idx) => {
          const w = Number(order.cart[idx]?.w);
          return Number.isFinite(w) && w > 0 ? sum + w : sum;
        }, 0);

        const nextCart = order.cart.map((line, idx) => {
          if (!weightLineIndices.includes(idx)) return line;
          const lineWeight =
            weightLineIndices.length === 1 || currentTotalWeight <= 0
              ? idx === weightLineIndices[0]
                ? nextWeightKg
                : Number(line.w) || 0
              : roundAmount(((Number(line.w) || 0) / currentTotalWeight) * nextWeightKg);

          if (lineWeight <= 0) return line;
          const entry = rates[line.s];
          const weightRates: WeightRateTuple = Array.isArray(entry)
            ? [entry[0], entry[1], entry[2], entry[3] ?? entry[0]]
            : [120, 3, 80, 120];
          const quote = quoteLoad(
            lineWeight,
            weightRates,
            line.mix ?? true,
            line.extra ?? {},
            line.s === 3,
            steamIronRates
          );
          return {
            ...line,
            w: String(lineWeight),
            price: quote.price,
          };
        });

        const nextSubtotal = calculateLinesTotal(nextCart);
        const appliedOff = Math.min(order.off, nextSubtotal);
        payload.cart = nextCart;
        payload.subtotal = nextSubtotal;
        payload.off = appliedOff;
        payload.due = roundAmount(Math.max(0, nextSubtotal - appliedOff));
      }
    }

    onSave(order.id, payload);
    onClose();
  };

  const editFieldSx = {
    '& .MuiOutlinedInput-root': {
      height: 40,
      borderRadius: 1.5,
      bgcolor: '#ffffff',
    },
    '&&& input.MuiInputBase-input': {
      border: 'none !important',
      background: 'transparent !important',
      boxShadow: 'none !important',
      height: '40px !important',
      minHeight: '40px !important',
      py: '0 !important',
    },
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            maxWidth: 620,
            borderRadius: 2.5,
            overflow: 'hidden',
            maxHeight: '94vh',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          bgcolor: '#2563EB',
          color: '#ffffff !important',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2.5,
          py: 1.5,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ color: '#ffffff', minWidth: 0 }}>
          <EditOutlinedIcon fontSize="small" sx={{ color: '#ffffff', flexShrink: 0 }} />
          <Typography
            variant="h6"
            component="span"
            fontWeight={700}
            noWrap
            sx={{ color: '#ffffff !important', lineHeight: 1.2 }}
          >
            Edit Order · {order.id}
          </Typography>
          <Chip
            size="small"
            label="Order ID"
            sx={{
              height: 20,
              fontSize: '0.66rem',
              fontWeight: 700,
              bgcolor: 'rgba(255,255,255,0.2)',
              color: '#ffffff',
            }}
          />
        </Stack>
        <IconButton
          size="small"
          aria-label="Close"
          onClick={onClose}
          sx={{ color: '#ffffff', bgcolor: 'rgba(255,255,255,0.14)', '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.24)' } }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      >
        <DialogContent
          sx={{
            p: '20px !important',
            flex: 1,
            minHeight: 0,
            overflowY: 'scroll',
            scrollbarWidth: 'thin',
            scrollbarColor: '#94a3b8 #f1f5f9',
            '&::-webkit-scrollbar': { width: 8 },
            '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9', borderRadius: 4 },
            '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 4 },
            '&::-webkit-scrollbar-thumb:hover': { bgcolor: '#64748b' },
          }}
        >
          <Stack spacing={2}>
            <Paper
              variant="outlined"
              sx={{
                p: 1.75,
                borderRadius: 2,
                bgcolor: '#F8FAFC',
                borderColor: '#E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Stack direction="row" spacing={1.25} alignItems="center">
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    bgcolor: '#DBEAFE',
                    color: '#1D4ED8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.9rem',
                    flexShrink: 0,
                  }}
                >
                  {(order.person.name || 'W').charAt(0).toUpperCase()}
                </Box>
                <Box>
                  <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1.25, color: '#0F172A' }}>
                    {order.person.name}
                  </Typography>
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 0.25, flexWrap: 'wrap' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                      <PhoneInTalkOutlinedIcon sx={{ fontSize: 13 }} />
                      {order.person.phone || 'No mobile'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                      <CalendarTodayOutlinedIcon sx={{ fontSize: 12 }} />
                      {order.time}
                    </Typography>
                  </Stack>
                </Box>
              </Stack>
              <Chip
                icon={<Inventory2OutlinedIcon sx={{ fontSize: '14px !important', color: '#1D4ED8 !important' }} />}
                label={`${order.cart.length} Item${order.cart.length === 1 ? '' : 's'}`}
                size="small"
                sx={{ fontWeight: 700, bgcolor: '#DBEAFE', color: '#1D4ED8', border: 'none' }}
              />
            </Paper>

            <Box>
              <Typography
                variant="subtitle2"
                fontWeight={700}
                sx={{ display: 'block', mb: 1.25, color: '#0F172A', fontSize: '0.84rem' }}
              >
                Order &amp; Customer Details
              </Typography>
              <Grid container columnSpacing={2} rowSpacing={1.75}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Order Status
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as OrderStatus)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <Box
                            component="span"
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              bgcolor: status === 'Cancelled' ? '#ef4444' : status === 'Collected / Delivered' ? '#16a34a' : '#22c55e',
                              mr: 1,
                              flexShrink: 0,
                            }}
                          />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  >
                    {ORDER_STATUSES.map((s) => (
                      <MenuItem key={s} value={s}>
                        {s}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Customer Type
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={customerType}
                    onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <PersonIcon fontSize="small" color="action" sx={{ mr: 0.75, flexShrink: 0 }} />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  >
                    <MenuItem value="Walk-in">Walk-in</MenuItem>
                    <MenuItem value="On-Call">On-Call</MenuItem>
                    <MenuItem value="Regular">Regular</MenuItem>
                  </TextField>
                </Grid>
                {customerType === 'On-Call' && (
                  <>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                        Pickup Date
                      </Typography>
                      <TextField
                        type="date"
                        required
                        fullWidth
                        size="small"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        sx={editFieldSx}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                        Pickup Time
                      </Typography>
                      <TextField
                        type="time"
                        required
                        fullWidth
                        size="small"
                        value={pickupTime}
                        onChange={(e) => setPickupTime(e.target.value)}
                        sx={editFieldSx}
                      />
                    </Grid>
                  </>
                )}
              </Grid>
            </Box>

            <Box>
              <Typography
                variant="subtitle2"
                fontWeight={700}
                sx={{ display: 'block', mb: 1.25, color: '#0F172A', fontSize: '0.84rem' }}
              >
                Payment &amp; Logistics
              </Typography>
              <Grid container columnSpacing={2} rowSpacing={1.75}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Payment Status
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={payment}
                    onChange={(e) => setPayment(e.target.value as PaymentStatus)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <Box
                            component="span"
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              bgcolor: payment === 'Paid' ? '#16a34a' : '#ef4444',
                              mr: 1,
                              flexShrink: 0,
                            }}
                          />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  >
                    <MenuItem value="Unpaid">Unpaid</MenuItem>
                    <MenuItem value="Paid">Paid</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Payment Method
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <PaymentOutlinedIcon fontSize="small" color="action" sx={{ mr: 0.75, flexShrink: 0 }} />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  >
                    <MenuItem value="Cash">Cash</MenuItem>
                    <MenuItem value="UPI">UPI</MenuItem>
                    <MenuItem value="Card">Card</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Assigned Driver
                  </Typography>
                  <TextField
                    placeholder="Assign driver..."
                    fullWidth
                    size="small"
                    value={assignedDriver}
                    onChange={(e) => setAssignedDriver(e.target.value)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <LocalShippingOutlinedIcon
                            fontSize="small"
                            color="action"
                            sx={{ mr: 0.75, flexShrink: 0 }}
                          />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Due Date
                  </Typography>
                  <TextField
                    type="date"
                    fullWidth
                    size="small"
                    value={delivery}
                    onChange={(e) => setDelivery(e.target.value)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <CalendarTodayOutlinedIcon fontSize="small" color="action" sx={{ mr: 0.75, flexShrink: 0 }} />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Weight (kg)
                  </Typography>
                  <TextField
                    type="number"
                    placeholder="e.g. 5.5 kg"
                    fullWidth
                    size="small"
                    value={weightKgInput}
                    onChange={(e) => setWeightKgInput(e.target.value)}
                    slotProps={{
                      htmlInput: { min: 0, step: 0.1 },
                      input: {
                        startAdornment: (
                          <ScaleIcon
                            fontSize="small"
                            color="action"
                            sx={{ mr: 0.75, flexShrink: 0 }}
                          />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography sx={{ fontWeight: 600, color: '#334155', fontSize: '0.8rem', mb: '6px' }}>
                    Service Zone
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={serviceZone}
                    onChange={(e) => setServiceZone(e.target.value)}
                    slotProps={{
                      select: {
                        displayEmpty: true,
                        renderValue: (val: unknown) => (val ? String(val) : 'Service Zone'),
                      },
                      input: {
                        startAdornment: (
                          <LocationOnOutlinedIcon
                            fontSize="small"
                            color="action"
                            sx={{ mr: 0.75, flexShrink: 0 }}
                          />
                        ),
                      },
                    }}
                    sx={editFieldSx}
                  >
                    <MenuItem value="">Select service zone</MenuItem>
                    {SERVICE_ZONE_OPTIONS.map((zone) => (
                      <MenuItem key={zone} value={zone}>
                        {zone}
                      </MenuItem>
                    ))}
                    {serviceZone &&
                      !SERVICE_ZONE_OPTIONS.includes(
                        serviceZone as (typeof SERVICE_ZONE_OPTIONS)[number]
                      ) && <MenuItem value={serviceZone}>{serviceZone}</MenuItem>}
                  </TextField>
                </Grid>
              </Grid>
            </Box>

            <Box>
              <Typography
                variant="subtitle2"
                fontWeight={700}
                sx={{ display: 'block', mb: '6px', color: '#0F172A', fontSize: '0.84rem' }}
              >
                Order Notes
              </Typography>
              <TextField
                placeholder="Add special instructions or notes about this order..."
                fullWidth
                size="small"
                multiline
                minRows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, 500))}
                slotProps={{ htmlInput: { maxLength: 500 } }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 1.5,
                    bgcolor: '#ffffff',
                  },
                  '&&& textarea.MuiInputBase-input': {
                    border: 'none !important',
                    background: 'transparent !important',
                    boxShadow: 'none !important',
                    minHeight: '44px !important',
                    padding: '0 !important',
                  },
                }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'right', mt: 0.4 }}>
                {notes.length} / 500
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{
            px: 2.5,
            py: 1.5,
            bgcolor: '#f8fafc',
            borderTop: '1px solid',
            borderColor: 'divider',
            gap: 1,
          }}
        >
          <Button
            variant="outlined"
            size="small"
            onClick={onClose}
            sx={{ height: 36, px: 2, fontWeight: 600, color: '#475569', borderColor: '#cbd5e1', textTransform: 'none', borderRadius: 1.75 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            size="small"
            startIcon={<CheckIcon fontSize="small" />}
            sx={{ height: 36, px: 2.25, fontWeight: 700, bgcolor: '#2563EB', textTransform: 'none', borderRadius: 1.75 }}
          >
            Save Changes
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};

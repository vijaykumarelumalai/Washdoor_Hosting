import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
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
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import CheckIcon from '@mui/icons-material/Check';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckroomIcon from '@mui/icons-material/Checkroom';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import PaymentOutlinedIcon from '@mui/icons-material/PaymentOutlined';
import PersonIcon from '@mui/icons-material/Person';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PhoneInTalkOutlinedIcon from '@mui/icons-material/PhoneInTalkOutlined';
import PrintIcon from '@mui/icons-material/Print';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SearchIcon from '@mui/icons-material/Search';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { CustomerFormDialog } from './CustomerFormDialog';
import { CUSTOM_GARMENT_GALLERY, ItemPhoto } from './ItemPhoto';
import type {
  CustomerType,
  GarmentSpriteRef,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PosCustomer,
  PosOrder,
} from '../types/orderTypes';
import { ORDER_STATUSES } from '../types/orderTypes';
import type { CheckoutPayload } from '../hooks/useOrdersNewStore';
import {
  calculateLineCost,
  formatMoney,
  getServiceTitle,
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
  onAdd: (name: string, price: number, photo: GarmentSpriteRef) => void;
}

export const CustomItemDialog: React.FC<CustomItemDialogProps> = ({
  open,
  serviceIndex,
  currencySymbol,
  onClose,
  onAdd,
}) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [imageFilter, setImageFilter] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<GarmentSpriteRef>({
    sheet: 'base',
    index: 0,
    label: 'Shirt',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setPrice('');
      setImageFilter('');
      setSelectedPhoto({ sheet: 'base', index: 0, label: 'Shirt' });
      setError('');
    }
  }, [open]);

  const filteredGallery = useMemo(() => {
    const q = imageFilter.trim().toLowerCase();
    if (!q) return CUSTOM_GARMENT_GALLERY;
    return CUSTOM_GARMENT_GALLERY.filter((g) => g.label.toLowerCase().includes(q));
  }, [imageFilter]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmed = name.trim();
    const numPrice = Number(price);
    if (!trimmed || trimmed.length > 48) {
      setError('Enter an item name (1–48 characters).');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 0.01 || numPrice > 999999) {
      setError('Enter a valid price between 0.01 and 999,999.');
      return;
    }
    onAdd(trimmed, roundAmount(numPrice), selectedPhoto);
    onClose();
  };

  return (
    <DialogFrame open={open} title="Custom item" onClose={onClose} maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              {getServiceTitle(serviceIndex)} · custom piece with garment image
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 7 }}>
                <TextField
                  label="Item name"
                  required
                  fullWidth
                  size="small"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 48 } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  label={`Price per piece (${currencySymbol})`}
                  type="number"
                  required
                  fullWidth
                  size="small"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  slotProps={{ htmlInput: { min: 0.01, max: 999999, step: 0.01 } }}
                />
              </Grid>
            </Grid>

            <Box>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                  mb: 1.25,
                  justifyContent: 'space-between',
                  alignItems: { xs: 'stretch', sm: 'center' },
                }}
              >
                <Typography variant="caption" fontWeight={700} color="text.secondary">
                  SELECT GARMENT IMAGE ({filteredGallery.length} ITEMS)
                </Typography>
                <TextField
                  size="small"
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
                    width: { xs: '100%', sm: 210 },
                    '& .MuiOutlinedInput-root': {
                      height: 36,
                      borderRadius: 1.5,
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
                  {filteredGallery.map((item) => {
                    const isSelected =
                      selectedPhoto.sheet === item.sheet &&
                      selectedPhoto.index === item.index;
                    return (
                      <Grid size={{ xs: 4, sm: 3 }} key={item.id}>
                        <Paper
                          variant="outlined"
                          onClick={() => {
                            setSelectedPhoto({
                              sheet: item.sheet,
                              index: item.index,
                              label: item.label,
                            });
                            if (!name.trim()) {
                              setName(item.label);
                            }
                          }}
                          sx={{
                            cursor: 'pointer',
                            overflow: 'hidden',
                            borderRadius: 1.5,
                            borderColor: isSelected ? 'primary.main' : 'divider',
                            borderWidth: isSelected ? 2 : 1,
                            bgcolor: 'background.paper',
                          }}
                        >
                          <ItemPhoto
                            sheet={item.sheet}
                            itemIndex={item.index}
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
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Add to order
          </Button>
        </DialogActions>
      </Box>
    </DialogFrame>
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
}

export const ChooseCustomerDialog: React.FC<ChooseCustomerDialogProps> = ({
  open,
  customers,
  initialPickupDate = '',
  initialPickupTime = '',
  onClose,
  onSelectCustomer,
  onOpenAddCustomer,
}) => {
  const [query, setQuery] = useState('');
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
                      />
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
    <DialogFrame open={open} title="Checkout" onClose={onClose} maxWidth="sm">
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  {customer.name} {customer.phone}
                </Typography>
                {selectedAddressText && (
                  <Typography variant="caption" color="text.secondary">
                    {selectedAddressLabel ? `${selectedAddressLabel}: ` : ''}
                    {selectedAddressText}
                  </Typography>
                )}
              </Box>
              <Chip label={customerType} size="small" color="primary" variant="outlined" />
            </Stack>

            <Box
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: 'background.default',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Stack spacing={0.75}>
                <Stack direction="row" justifyContent="space-between" gap={2}>
                  <Typography variant="body2" color="text.secondary">
                    Subtotal
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {formatMoney(subtotal, currencySymbol)}
                  </Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between" gap={2}>
                  <Typography variant="body2" color="text.secondary">
                    Discount
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {discount > 0 ? '−' : ''}
                    {formatMoney(discount, currencySymbol)}
                  </Typography>
                </Stack>
                <Divider sx={{ my: 0.5 }} />
                <Stack direction="row" justifyContent="space-between" gap={2}>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Total
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={700} color="primary.main">
                    {formatMoney(totalDue, currencySymbol)}
                  </Typography>
                </Stack>
              </Stack>
            </Box>

            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  label="Customer Type"
                  fullWidth
                  size="small"
                  value={customerType}
                  onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                >
                  <MenuItem value="Walk-in">Walk-in</MenuItem>
                  <MenuItem value="On-Call">On-Call</MenuItem>
                  <MenuItem value="Regular">Regular</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  label="Payment"
                  fullWidth
                  size="small"
                  value={payment}
                  onChange={(e) => setPayment(e.target.value as PaymentStatus)}
                >
                  <MenuItem value="Unpaid">Unpaid</MenuItem>
                  <MenuItem value="Paid">Paid</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  label="Method"
                  fullWidth
                  size="small"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                >
                  <MenuItem value="Cash">Cash</MenuItem>
                  <MenuItem value="UPI">UPI</MenuItem>
                  <MenuItem value="Card">Card</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Assigned Driver (optional)"
                  placeholder="e.g. Ramesh"
                  fullWidth
                  size="small"
                  value={assignedDriver}
                  onChange={(e) => setAssignedDriver(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Due date (optional)"
                  type="date"
                  fullWidth
                  size="small"
                  value={delivery}
                  onChange={(e) => setDelivery(e.target.value)}
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { min: today },
                  }}
                />
              </Grid>
              {customerType === 'On-Call' && (
                <>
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
                    />
                  </Grid>
                </>
              )}
            </Grid>

            <TextField
              label="Order notes"
              fullWidth
              size="small"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Place order · {formatMoney(totalDue, currencySymbol)}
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
    data: Partial<{
      status: OrderStatus;
      payment: PaymentStatus;
      method: PaymentMethod;
      assignedDriver: string;
      customerType: CustomerType;
    }>
  ) => void;
  onViewOrders?: () => void;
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
}) => {
  const [driverInput, setDriverInput] = useState('');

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
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            maxWidth: 680,
            borderRadius: 2.5,
            overflow: 'hidden',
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
                : order.status === 'Delivered'
                  ? 'success'
                  : 'default'
            }
            sx={{
              height: 26,
              fontWeight: 700,
              borderRadius: 99,
              px: 0.5,
              whiteSpace: 'nowrap',
              ...(order.status !== 'Cancelled' && order.status !== 'Delivered'
                ? { bgcolor: '#ffffff', color: '#1565C0' }
                : {}),
            }}
          />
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

      <DialogContent className="washdoor-print-receipt-root" sx={{ pt: '4px !important', pb: 1.75, px: 2.5 }}>
        <Stack spacing={1.5}>

          <Paper
            variant="outlined"
            sx={{
              p: 1.75,
              borderRadius: 2,
              bgcolor: '#f1f6fd',
              borderColor: '#dbeafe',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              divider={
                <Divider
                  orientation="vertical"
                  flexItem
                  sx={{ display: { xs: 'none', sm: 'block' }, borderColor: '#cbd5e1' }}
                />
              }
              sx={{
                justifyContent: 'space-between',
                alignItems: { xs: 'stretch', sm: 'center' },
              }}
            >
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    bgcolor: '#dbeafe',
                    color: '#1565C0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <PersonIcon />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Customer
                  </Typography>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ lineHeight: 1.3 }}>
                    {order.person.name} {order.person.phone}
                  </Typography>
                  {addressText && (
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.35 }}>
                      <LocationOnOutlinedIcon sx={{ fontSize: 14, color: 'primary.main', flexShrink: 0 }} />
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {order.selectedAddressLabel ? `${order.selectedAddressLabel}: ` : ''}
                        {addressText}
                      </Typography>
                    </Stack>
                  )}
                </Box>
              </Stack>

              <Box className="no-print" sx={{ minWidth: { sm: 225 }, flexShrink: 0 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  fontWeight={600}
                  sx={{ display: 'block', mb: 0.5 }}
                >
                  Assigned Driver
                </Typography>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="Driver name"
                    value={driverInput}
                    onChange={(e) => setDriverInput(e.target.value)}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <LocalShippingOutlinedIcon
                            fontSize="small"
                            color="action"
                            sx={{ mr: 0.75 }}
                          />
                        ),
                      },
                    }}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        height: 38,
                        bgcolor: '#ffffff',
                        borderRadius: 1.5,
                      },
                      '&&& input.MuiInputBase-input': {
                        border: 'none !important',
                        background: 'transparent !important',
                        boxShadow: 'none !important',
                        height: '38px !important',
                        minHeight: '38px !important',
                        px: '0 !important',
                      },
                    }}
                  />
                  {driverInput.trim() !== (order.assignedDriver ?? '') && (
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() =>
                        onUpdateOrder(order.id, {
                          assignedDriver: driverInput.trim(),
                        })
                      }
                      sx={{ height: 38, flexShrink: 0 }}
                    >
                      Save
                    </Button>
                  )}
                </Stack>
              </Box>
            </Stack>
            {order.assignedDriver && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'none', '@media print': { display: 'block', mt: 0.5 } }}
              >
                Driver: {order.assignedDriver}
              </Typography>
            )}
          </Paper>

          <Box>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.75 }}>
              <CheckroomIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" fontWeight={800} color="primary.dark">
                Items ({order.cart.length})
              </Typography>
            </Stack>
            <Paper
              variant="outlined"
              className="orders-new-scroll"
              sx={{
                borderRadius: 2,
                borderColor: '#e2e8f0',
                maxHeight: 185,
                overflowY: 'auto',
                scrollbarWidth: 'thin',
                scrollbarColor: '#cbd5e1 transparent',
                '&::-webkit-scrollbar': { width: 6 },
                '&::-webkit-scrollbar-track': { bgcolor: 'transparent' },
                '&::-webkit-scrollbar-thumb': {
                  bgcolor: '#cbd5e1',
                  borderRadius: 99,
                  '&:hover': { bgcolor: '#94a3b8' },
                },
              }}
            >
              <Stack divider={<Divider />}>
                {order.cart.map((line, idx) => {
                  const spriteSheet = line.photo?.sheet ?? 'base';
                  const spriteIndex = line.photo?.index ?? line.i;
                  return (
                    <Box
                      key={idx}
                      sx={{
                        px: 2,
                        py: 1.35,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                      }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0, flex: 1 }}>
                        <Box
                          sx={{
                            width: 44,
                            height: 44,
                            borderRadius: 1.5,
                            overflow: 'hidden',
                            bgcolor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {typeof spriteIndex === 'number' ? (
                            <ItemPhoto itemIndex={spriteIndex} sheet={spriteSheet} height={44} />
                          ) : (
                            <CheckroomIcon fontSize="small" color="primary" />
                          )}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={700} noWrap>
                            {line.name} × {line.qty}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.25 }}>
                            {line.detail ?? getServiceTitle(line.s)}
                            {line.fast ? ' · Express +50%' : ''}
                          </Typography>
                        </Box>
                      </Stack>
                      <Box
                        sx={{
                          px: 1.5,
                          py: 0.6,
                          borderRadius: 1.5,
                          bgcolor: '#eef4ff',
                          color: '#1e293b',
                          fontWeight: 700,
                          fontSize: '0.875rem',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        {formatMoney(calculateLineCost(line), currencySymbol)}
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            </Paper>
          </Box>

          <Box>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.75 }}>
              <CalculateOutlinedIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" fontWeight={800} color="primary.dark">
                Summary
              </Typography>
            </Stack>
            <Paper
              variant="outlined"
              sx={{ p: 1.25, borderRadius: 2, bgcolor: '#f8fafc', borderColor: '#e2e8f0' }}
            >
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1.25fr' },
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Box
                  sx={{
                    textAlign: 'center',
                    py: 0.75,
                    borderRight: { sm: '1px solid' },
                    borderColor: { sm: 'divider' },
                  }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Subtotal
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={700}>
                    {formatMoney(order.subtotal, currencySymbol)}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'center', py: 0.75 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Discount
                  </Typography>
                  <Typography variant="subtitle1" fontWeight={700}>
                    {order.off > 0 ? '−' : ''}
                    {formatMoney(order.off, currencySymbol)}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    textAlign: 'center',
                    bgcolor: '#e0edff',
                    borderRadius: 1.5,
                    py: 1,
                    px: 1.5,
                  }}
                >
                  <Typography
                    variant="caption"
                    color="primary.main"
                    fontWeight={700}
                    sx={{ display: 'block' }}
                  >
                    Total
                  </Typography>
                  <Typography variant="h6" fontWeight={800} color="primary.main" sx={{ lineHeight: 1.2 }}>
                    {formatMoney(order.due, currencySymbol)}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Box>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip
              label={`${order.payment} via ${order.method}`}
              size="small"
              color={order.payment === 'Paid' ? 'success' : 'warning'}
              variant="outlined"
            />
            {order.delivery && (
              <Chip label={`Due ${order.delivery}`} size="small" variant="outlined" />
            )}
            {order.customerType === 'On-Call' && order.pickupDate && (
              <Chip
                label={`Pickup: ${order.pickupDate}${order.pickupTime ? ` · ${order.pickupTime}` : ''}`}
                size="small"
                color="info"
                variant="outlined"
              />
            )}
            {order.assignedDriver && (
              <Chip
                icon={<LocalShippingOutlinedIcon />}
                label={`Driver: ${order.assignedDriver}`}
                size="small"
                variant="outlined"
              />
            )}
          </Stack>

          {order.notes && (
            <Typography variant="body2" color="text.secondary">
              Notes: {order.notes}
            </Typography>
          )}
          {order.history.length > 0 && (
            <Stack spacing={0.25} className="no-print">
              {order.history.map((entry, idx) => (
                <Typography key={idx} variant="caption" color="text.secondary">
                  {entry}
                </Typography>
              ))}
            </Stack>
          )}
        </Stack>
      </DialogContent>

      <DialogActions
        className="no-print"
        sx={{
          px: 2.5,
          py: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
          justifyContent: 'space-between',
          flexWrap: { xs: 'wrap', sm: 'nowrap' },
          gap: 1,
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ flexWrap: { xs: 'wrap', sm: 'nowrap' }, flexShrink: 0 }}
        >
          <Button
            size="small"
            variant="outlined"
            startIcon={<PrintIcon fontSize="small" />}
            onClick={handlePrintReceipt}
            sx={{ height: 36, px: 1.5, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            Print Receipt
          </Button>
          {order.status !== 'Cancelled' && order.payment === 'Unpaid' && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<PaymentOutlinedIcon fontSize="small" />}
              onClick={() => onUpdateOrder(order.id, { payment: 'Paid' })}
              sx={{ height: 36, px: 1.5, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              Mark Paid
            </Button>
          )}
          {showViewOrdersButton && onViewOrders && (
            <Button
              size="small"
              onClick={() => {
                onClose();
                onViewOrders();
              }}
              sx={{ height: 36, px: 1.5, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              View Orders
            </Button>
          )}
        </Stack>

        {canAdvance && (
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{ flexWrap: { xs: 'wrap', sm: 'nowrap' }, flexShrink: 0 }}
          >
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<BlockOutlinedIcon fontSize="small" />}
              onClick={() => {
                if (
                  window.confirm(
                    'Cancel this order? Any refunds must be handled separately.'
                  )
                ) {
                  onUpdateOrder(order.id, { status: 'Cancelled' });
                }
              }}
              sx={{ height: 36, px: 1.5, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              Cancel Order
            </Button>
            {nextStatus && (
              <Button
                size="small"
                variant="contained"
                endIcon={<ArrowForwardIcon fontSize="small" />}
                onClick={() => onUpdateOrder(order.id, { status: nextStatus })}
                sx={{
                  height: 36,
                  px: 1.75,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  bgcolor: '#1565C0',
                }}
              >
                Move to {nextStatus}
              </Button>
            )}
          </Stack>
        )}
      </DialogActions>
    </Dialog>
  );
};

export interface EditOrderDialogProps {
  open: boolean;
  order: PosOrder | null;
  onClose: () => void;
  onSave: (
    id: string,
    data: Partial<{
      status: OrderStatus;
      payment: PaymentStatus;
      method: PaymentMethod;
      assignedDriver: string;
      customerType: CustomerType;
      pickupDate: string;
      pickupTime: string;
      delivery: string;
      notes: string;
    }>
  ) => void;
}

export const EditOrderDialog: React.FC<EditOrderDialogProps> = ({
  open,
  order,
  onClose,
  onSave,
}) => {
  const [status, setStatus] = useState<OrderStatus>('Order Received');
  const [payment, setPayment] = useState<PaymentStatus>('Unpaid');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [customerType, setCustomerType] = useState<CustomerType>('Walk-in');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [assignedDriver, setAssignedDriver] = useState('');
  const [delivery, setDelivery] = useState('');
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
    setNotes(order.notes ?? '');
  }, [open, order]);

  if (!order) return null;

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    onSave(order.id, {
      status,
      payment,
      method,
      customerType,
      pickupDate: customerType === 'On-Call' ? pickupDate : undefined,
      pickupTime: customerType === 'On-Call' ? pickupTime : undefined,
      assignedDriver: assignedDriver.trim(),
      delivery,
      notes: notes.trim(),
    });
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
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          bgcolor: '#1565C0',
          color: '#ffffff !important',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2.5,
          py: 1.35,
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
        </Stack>
        <IconButton
          size="small"
          aria-label="Close"
          onClick={onClose}
          sx={{ color: '#ffffff', '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.14)' } }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent sx={{ pt: '14px !important', pb: 2, px: 2.5 }}>
          <Stack spacing={2}>
            <Paper
              variant="outlined"
              sx={{
                px: 1.75,
                py: 1.15,
                borderRadius: 2,
                bgcolor: '#f1f6fd',
                borderColor: '#dbeafe',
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
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    bgcolor: '#dbeafe',
                    color: '#1565C0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <PersonIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1.25 }}>
                    {order.person.name} · {order.person.phone}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {order.time}
                  </Typography>
                </Box>
              </Stack>
              <Chip
                label={`${order.cart.length} item${order.cart.length === 1 ? '' : 's'}`}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ fontWeight: 700, bgcolor: '#ffffff' }}
              />
            </Paper>

            <Box>
              <Typography
                variant="caption"
                fontWeight={700}
                color="text.secondary"
                sx={{ display: 'block', mb: 1, letterSpacing: '0.06em', fontSize: '0.7rem' }}
              >
                ORDER & CUSTOMER
              </Typography>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    select
                    label="Status"
                    fullWidth
                    size="small"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as OrderStatus)}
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
                  <TextField
                    select
                    label="Customer Type"
                    fullWidth
                    size="small"
                    value={customerType}
                    onChange={(e) => setCustomerType(e.target.value as CustomerType)}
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
                      <TextField
                        label="Pickup Date"
                        type="date"
                        required
                        fullWidth
                        size="small"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true } }}
                        sx={editFieldSx}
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
                        sx={editFieldSx}
                      />
                    </Grid>
                  </>
                )}
              </Grid>
            </Box>

            <Box>
              <Typography
                variant="caption"
                fontWeight={700}
                color="text.secondary"
                sx={{ display: 'block', mb: 1, letterSpacing: '0.06em', fontSize: '0.7rem' }}
              >
                PAYMENT & LOGISTICS
              </Typography>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    select
                    label="Payment"
                    fullWidth
                    size="small"
                    value={payment}
                    onChange={(e) => setPayment(e.target.value as PaymentStatus)}
                    sx={editFieldSx}
                  >
                    <MenuItem value="Unpaid">Unpaid</MenuItem>
                    <MenuItem value="Paid">Paid</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    select
                    label="Method"
                    fullWidth
                    size="small"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    sx={editFieldSx}
                  >
                    <MenuItem value="Cash">Cash</MenuItem>
                    <MenuItem value="UPI">UPI</MenuItem>
                    <MenuItem value="Card">Card</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Assigned Driver"
                    placeholder="Driver name"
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
                  <TextField
                    label="Due Date"
                    type="date"
                    fullWidth
                    size="small"
                    value={delivery}
                    onChange={(e) => setDelivery(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={editFieldSx}
                  />
                </Grid>
              </Grid>
            </Box>

            <Box>
              <Typography
                variant="caption"
                fontWeight={700}
                color="text.secondary"
                sx={{ display: 'block', mb: 1, letterSpacing: '0.06em', fontSize: '0.7rem' }}
              >
                NOTES
              </Typography>
              <TextField
                label="Order Notes"
                placeholder="Add any special handling or delivery instructions..."
                fullWidth
                size="small"
                multiline
                minRows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
            sx={{ height: 36, px: 2, fontWeight: 600 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            size="small"
            startIcon={<CheckIcon fontSize="small" />}
            sx={{ height: 36, px: 2.25, fontWeight: 700, bgcolor: '#1565C0' }}
          >
            Save Changes
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};

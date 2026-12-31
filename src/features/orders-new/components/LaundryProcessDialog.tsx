// src/features/orders-new/components/LaundryProcessDialog.tsx
// Full-featured 6-Tab Laundry Process modal matching the complete POS 6-tab workflow

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  TextField,
  MenuItem,
  Stack,
  Chip,
  Paper,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import {
  loadCustomerTemplates,
  upsertCustomerTemplate,
  formatCustomerTemplateMessage,
  CustomerMessageTemplate,
} from '@/utils/customerMessageTemplates';

interface LaundryProcessDialogProps {
  open: boolean;
  order: any;
  currencySymbol?: string;
  onClose: () => void;
  onApplyChanges: (updates: any) => void;
  showToast?: (msg: string) => void;
}

const SIX_TABS = [
  { num: 1, title: '1. Order Information', sub: 'Intake & Metadata', icon: '📋' },
  { num: 2, title: '2. Laundry Processing', sub: 'Factory & Tracking', icon: '🏭' },
  { num: 3, title: '3. Order Status', sub: 'Progress & Milestones', icon: '🔄' },
  { num: 4, title: '4. Payments & Billing', sub: 'GST, Totals & Balance', icon: '💳' },
  { num: 5, title: '5. Customer Messages', sub: 'WhatsApp & SMS Alerts', icon: '💬' },
  { num: 6, title: '6. Notes & History', sub: 'Staff Notes & Audit Log', icon: '📜' },
];

const STATUS_LIST = ['Order Received', 'In Progress', 'Ready', 'Delivered', 'Cancelled'];

const normalizeDialogStatus = (raw?: string): string => {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('progress') || s.includes('wash') || s.includes('process')) return 'In Progress';
  if (s.includes('ready')) return 'Ready';
  if (s.includes('deliver')) return 'Delivered';
  if (s.includes('cancel')) return 'Cancelled';
  return 'Order Received';
};

const normalizeDialogOrderType = (raw?: string): string => {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('call') || s.includes('pickup') || s.includes('delivery')) return 'On-Call';
  return 'Walk-in';
};

const FACTORY_STAGES = [
  { label: 'Received at Factory', stageKey: 'Intake Complete' },
  { label: 'Washing & Sorting', stageKey: 'Washing in Progress' },
  { label: 'Drying', stageKey: 'Drying' },
  { label: 'Ironing & Finishing', stageKey: 'Pressed & Quality Checked' },
  { label: 'Quality Check', stageKey: 'Quality Check' },
  { label: 'Ready for Dispatch', stageKey: 'Ready for Dispatch to Store' },
];

const INSTORE_STAGES = [
  { label: 'Received at Counter', stageKey: 'Intake Complete' },
  { label: 'Garment Tagging', stageKey: 'Sorting & Tagging' },
  { label: 'In-House Steam Pressing', stageKey: 'Washing in Progress' },
  { label: 'Quality Check', stageKey: 'Quality Check' },
  { label: 'Ready on Store Shelf', stageKey: 'Ready for Dispatch to Store' },
];

export const LaundryProcessDialog: React.FC<LaundryProcessDialogProps> = ({
  open,
  order,
  currencySymbol = '₹',
  onClose,
  onApplyChanges,
  showToast,
}) => {
  const [tabIdx, setTabIdx] = useState(0);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && dialogContentRef.current) {
      dialogContentRef.current.scrollTop = 0;
    }
  }, [tabIdx, open]);

  // Tab 1: Order Info
  const [orderType, setOrderType] = useState('Walk-in');
  const [expectedDelivery, setExpectedDelivery] = useState('30 Oct 2026, 05:00 PM');
  const [scheduledPickupDate, setScheduledPickupDate] = useState('');
  const [scheduledPickupTime, setScheduledPickupTime] = useState('');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState('');
  const [scheduledDeliveryTime, setScheduledDeliveryTime] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  // Tab 2: Laundry Processing (Factory vs In-Store)
  const [routingType, setRoutingType] = useState<'factory' | 'in_store'>('factory');
  const [storeOutlet, setStoreOutlet] = useState('Store Outlet #1 (Central Vellore Main)');
  const [factoryOutlet, setFactoryOutlet] = useState('Factory Outlet Unit 1 (Main Processing Plant - Washer & Pressing)');
  const [factoryManifest, setFactoryManifest] = useState('');
  const [factorySupervisor, setFactorySupervisor] = useState('Murugan (Plant Supervisor)');
  const [collectingStaff, setCollectingStaff] = useState('Counter Staff');
  const [transitDriver, setTransitDriver] = useState('Ramesh Kumar (Route 4 - Downtown)');
  const [vehicleReg, setVehicleReg] = useState('TN-23-AX-8910 (Tata Ace Mini Van)');
  const [transportMode, setTransportMode] = useState('Mini Van (Tata Ace / Omni)');
  const [weightKg, setWeightKg] = useState('3.8');
  const [routeForward, setRouteForward] = useState('Store Central (Vellore Main) ➔ Factory Plant Unit 1');
  const [routeReturn, setRouteReturn] = useState('Factory Plant Unit 1 ➔ Store Central (Vellore Main)');
  const [gateInTime, setGateInTime] = useState('');
  const [gateOutTime, setGateOutTime] = useState('');
  const [plantTransitStatus, setPlantTransitStatus] = useState('Washing in Progress');
  const [rackLocation, setRackLocation] = useState('Bin B-14 (Hanger Rail 2)');
  const [workshopStation, setWorkshopStation] = useState('Pressing Table #1 (Heavy Steam Press)');

  // Tab 3: Order Status
  const [status, setStatus] = useState('Order Received');

  // Tab 4: Payments & Billing
  const [paymentStatus, setPaymentStatus] = useState('Unpaid');
  const [paymentMethod, setPaymentMethod] = useState('UPI (GPay / PhonePe / Paytm)');
  const [advancePaid, setAdvancePaid] = useState('0');

  // Tab 5: Customer Messages
  const [templates, setTemplates] = useState<CustomerMessageTemplate[]>([]);
  const [selectedTplId, setSelectedTplId] = useState('tpl_order_received');
  const [messageText, setMessageText] = useState('');

  // Tab 6: Notes & History
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open || !order) return;
    setTabIdx(0);

    const ordNum = order.order_number || order.order_id || order.id || 'ORDER';
    const rawNum = String(ordNum).replace(/\D/g, '').padStart(5, '0');
    const st = normalizeDialogStatus(order.order_status || order.status);

    setOrderType(normalizeDialogOrderType(order.order_type));
    setExpectedDelivery(order.expected_delivery || '30 Oct 2026, 05:00 PM');
    setScheduledPickupDate(order.scheduled_pickup_date || '');
    setScheduledPickupTime(order.scheduled_pickup_time || '');
    setScheduledDeliveryDate(order.scheduled_delivery_date || '');
    setScheduledDeliveryTime(order.scheduled_delivery_time || '');
    setCustomerName(order.customer_name || order.customer?.customer_name || order.person || 'Walk-in Customer');
    setMobileNumber(order.mobile_number || order.customer?.mobile_number || '');
    setDeliveryAddress(order.address || order.delivery_address || order.customer?.address || 'Counter Walk-In');

    setRoutingType(order.routing_type === 'in_store' ? 'in_store' : 'factory');
    setStoreOutlet(order.store_outlet || 'Store Outlet #1 (Central Vellore Main)');
    setFactoryOutlet(order.factory_outlet || 'Factory Outlet Unit 1 (Main Processing Plant - Washer & Pressing)');
    setFactoryManifest(order.factory_manifest_no || `MF-${rawNum}`);
    setFactorySupervisor(order.factory_supervisor || 'Murugan (Plant Supervisor)');
    setCollectingStaff(order.collected_by_staff || order.attend_staff_name || 'Counter Staff');
    setTransitDriver(order.assigned_driver || 'Ramesh Kumar (Route 4 - Downtown)');
    setVehicleReg(order.vehicle_reg_no || 'TN-23-AX-8910 (Tata Ace Mini Van)');
    setTransportMode(order.mode_of_transport || 'Mini Van (Tata Ace / Omni)');
    setWeightKg(String(order.weight_kg ?? order.product_weight ?? 3.8));
    setRouteForward(order.route_from_to || 'Store Central (Vellore Main) ➔ Factory Plant Unit 1');
    setRouteReturn(order.route_return || 'Factory Plant Unit 1 ➔ Store Central (Vellore Main)');
    setGateInTime(order.factory_gate_in || `${order.captured_date || '2026-12-31'} ${order.captured_time || '10:15 AM'}`);
    setGateOutTime(order.factory_gate_out || order.expected_delivery || '30 Oct 2026, 05:00 PM');
    setPlantTransitStatus(order.plant_transit_status || 'Washing in Progress');
    setRackLocation(order.rack_shelf_location || 'Bin B-14 (Hanger Rail 2)');
    setWorkshopStation(order.workshop_station || 'Pressing Table #1 (Heavy Steam Press)');

    setStatus(st);
    setPaymentStatus(order.payment_status || 'Unpaid');
    setPaymentMethod(order.payment_method || 'UPI (GPay / PhonePe / Paytm)');
    setAdvancePaid(String(order.advance_paid || 0));
    setNotes(order.comments || order.notes || order.order_notes || '');

    const loaded = loadCustomerTemplates();
    setTemplates(loaded);
    const matched = loaded.find((t) => t.statusKey === st) || loaded[0];
    if (matched) {
      setSelectedTplId(matched.id);
      setMessageText(
        formatCustomerTemplateMessage(matched.body, {
          orderId: ordNum,
          customerName: order.customer_name || order.person || 'Customer',
          weightKg: order.weight_kg || '0',
          amount: `${currencySymbol}${Number(order.total_amount || 0).toFixed(2)}`,
          status: st,
        })
      );
    }
  }, [open, order, currencySymbol]);

  if (!order) return null;

  const orderNum = order.order_number || order.order_id || order.id || 'ORDER';
  const items = order.customer_history?.items || order.items || [];
  const totalPieces = Array.isArray(items) && items.length > 0
    ? items.reduce((sum: number, it: any) => sum + (Number(it.qty || it.quantity || it.count) || 1), 0)
    : Number(order.item_count || 0);
  const grandTotal = Number(order.total_amount || order.grand_total || 0);
  const gstRate = Number(order.gst_rate ?? 5);
  const subtotal = order.subtotal !== undefined && Number(order.subtotal) > 0
    ? Number(order.subtotal)
    : gstRate > 0
    ? Number((grandTotal / (1 + gstRate / 100)).toFixed(2))
    : grandTotal;
  const taxAmount = Number((grandTotal - subtotal).toFixed(2));
  const balanceDue = Math.max(0, Number((grandTotal - Number(advancePaid || 0)).toFixed(2)));
  const auditList: any[] = order.activity_history || order.audit_logs || [];
  const isOnCall = String(orderType).toLowerCase().includes('call');

  const handleSave = () => {
    onApplyChanges({
      order_type: orderType,
      expected_delivery: expectedDelivery,
      customer_name: customerName,
      mobile_number: mobileNumber,
      address: deliveryAddress,
      routing_type: routingType,
      store_outlet: storeOutlet,
      factory_outlet: factoryOutlet,
      factory_manifest_no: factoryManifest,
      factory_supervisor: factorySupervisor,
      collected_by_staff: collectingStaff,
      assigned_driver: transitDriver,
      vehicle_reg_no: vehicleReg,
      mode_of_transport: transportMode,
      weight_kg: Number(weightKg) || 0,
      product_weight: Number(weightKg) || 0,
      route_from_to: routeForward,
      route_return: routeReturn,
      factory_gate_in: gateInTime,
      factory_gate_out: gateOutTime,
      plant_transit_status: plantTransitStatus,
      rack_shelf_location: rackLocation,
      workshop_station: workshopStation,
      status,
      order_status: status,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      advance_paid: Number(advancePaid) || 0,
      balance_due: balanceDue,
      comments: notes,
      notes,
    });
    showToast?.(`✅ Laundry process changes saved for ${orderNum}`);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      sx={{
        '& .MuiDialog-paper': {
          m: { xs: 1, sm: 2, md: 3 },
          width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)', md: '100%' },
          maxHeight: { xs: '94vh', sm: '90vh' },
          borderRadius: { xs: 2, sm: 3 },
        },
      }}
    >
      <DialogTitle sx={{ px: { xs: 2, sm: 3 }, py: { xs: 1.5, sm: 2 }, borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography
            variant="h6"
            fontWeight={800}
            sx={{ fontSize: { xs: '0.98rem', sm: '1.2rem' }, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            🏭 Laundry Process — {orderNum}
          </Typography>
          <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ flexShrink: 0 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          <Chip label={`● ${status}`} size="small" color="primary" variant="outlined" sx={{ height: 22 }} />
          <Chip label={`🧺 ${totalPieces} Pieces`} size="small" variant="outlined" sx={{ height: 22 }} />
          <Chip label={`${currencySymbol}${grandTotal.toFixed(2)}`} size="small" color="success" variant="outlined" sx={{ height: 22 }} />
        </Stack>
      </DialogTitle>

      {/* 6 Clean Stepper Tabs matching reference */}
      <Box sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid #e2e8f0', bgcolor: '#ffffff', overflowX: 'auto', flexShrink: 0 }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 'max-content' }}>
          {SIX_TABS.map((t, idx) => {
            const active = tabIdx === idx;
            const completed = idx < tabIdx;
            return (
              <React.Fragment key={t.title}>
                {idx > 0 && (
                  <Typography sx={{ color: '#cbd5e1', fontSize: '0.85rem', px: 0.25, userSelect: 'none' }}>
                    ›
                  </Typography>
                )}
                <Box
                  onClick={() => setTabIdx(idx)}
                  sx={{
                    px: 1,
                    py: 0.5,
                    borderRadius: 1.5,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    bgcolor: active ? '#eff6ff' : 'transparent',
                    transition: 'all 0.15s ease',
                    '&:hover': { bgcolor: active ? '#eff6ff' : '#f8fafc' },
                  }}
                >
                  <Box
                    sx={{
                      width: 24,
                      height: 24,
                      borderRadius: '7px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      bgcolor: active ? '#2563eb' : completed ? '#dcfce7' : '#f1f5f9',
                      color: active ? '#ffffff' : completed ? '#15803d' : '#64748b',
                    }}
                  >
                    {completed ? '✓' : t.num}
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: active ? 800 : 700, color: active ? '#0f172a' : '#334155', display: 'block', lineHeight: 1.2 }}>
                      {t.title}
                    </Typography>
                    <Typography variant="caption" sx={{ fontSize: '0.68rem', color: '#64748b', display: 'block', lineHeight: 1.1 }}>
                      {t.sub}
                    </Typography>
                  </Box>
                </Box>
              </React.Fragment>
            );
          })}
        </Stack>
      </Box>

      <DialogContent
        ref={dialogContentRef}
        className="orders-new-scroll"
        sx={{
          minHeight: { xs: 280, sm: 360 },
          maxHeight: { xs: '66vh', sm: '64vh', lg: '66vh' },
          overflowY: 'auto',
          px: { xs: 2, sm: 3, md: 3.5 },
          pt: { xs: '20px !important', sm: '24px !important' },
          pb: { xs: '20px !important', sm: '24px !important' },
          bgcolor: '#f8fafc',
          scrollbarWidth: 'thin',
          '&::-webkit-scrollbar': { width: '7px' },
          '&::-webkit-scrollbar-track': { background: '#f1f5f9', borderRadius: '999px' },
          '&::-webkit-scrollbar-thumb': { background: '#cbd5e1', borderRadius: '999px' },
          '&::-webkit-scrollbar-thumb:hover': { background: '#94a3b8' },
        }}
      >
        <Stack spacing={2.5}>
        {/* TAB 1: 1. Order Information (also shows all sections with scroll when on Tab 1) */}
        {(tabIdx === 0) && (
          <Stack spacing={2.25}>
            <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2.5, bgcolor: '#ffffff' }}>
              <Typography variant="subtitle2" fontWeight={800} mb={1.75} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <span>📋</span>
                <span>Order Summary &amp; Intake Metadata</span>
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.75 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Order ID
                  </Typography>
                  <TextField fullWidth size="small" value={`🔒 ${orderNum}`} disabled />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Created Timestamp
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    value={`📅 ${order.captured_date || '2026-12-31'} ${order.captured_time || '10:15 AM'}`}
                    disabled
                  />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Current Status
                  </Typography>
                  <TextField
                    fullWidth
                    select
                    size="small"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {STATUS_LIST.map((st) => (
                      <MenuItem key={st} value={st}>● {st}</MenuItem>
                    ))}
                  </TextField>
                </Box>

                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Garment Pieces Count
                  </Typography>
                  <TextField fullWidth size="small" value={`👕 ${totalPieces} Pieces in Order`} disabled />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Order Intake Type
                  </Typography>
                  <TextField
                    fullWidth
                    select
                    size="small"
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value)}
                  >
                    <MenuItem value="Walk-in">Walk-in / Counter</MenuItem>
                    <MenuItem value="On-Call">On-Call Pickup</MenuItem>
                  </TextField>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Expected Delivery Date &amp; Time
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    value={expectedDelivery}
                    onChange={(e) => setExpectedDelivery(e.target.value)}
                    placeholder="📅 30 Oct 2026, 05:00 PM"
                  />
                </Box>

                {isOnCall && (
                  <>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Scheduled Pickup Date
                      </Typography>
                      <TextField
                        fullWidth
                        type="date"
                        size="small"
                        value={scheduledPickupDate}
                        onChange={(e) => setScheduledPickupDate(e.target.value)}
                      />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Scheduled Pickup Time
                      </Typography>
                      <TextField
                        fullWidth
                        type="time"
                        size="small"
                        value={scheduledPickupTime}
                        onChange={(e) => setScheduledPickupTime(e.target.value)}
                      />
                    </Box>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery Date
                        </Typography>
                        <TextField
                          fullWidth
                          type="date"
                          size="small"
                          value={scheduledDeliveryDate}
                          onChange={(e) => setScheduledDeliveryDate(e.target.value)}
                        />
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                          Delivery Time
                        </Typography>
                        <TextField
                          fullWidth
                          type="time"
                          size="small"
                          value={scheduledDeliveryTime}
                          onChange={(e) => setScheduledDeliveryTime(e.target.value)}
                        />
                      </Box>
                    </Box>
                  </>
                )}
              </Box>
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2.5, bgcolor: '#ffffff' }}>
              <Typography variant="subtitle2" fontWeight={800} mb={1.75} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <span>👥</span>
                <span>Customer Information Snapshot</span>
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.75 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    👤 Customer Name
                  </Typography>
                  <TextField fullWidth size="small" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    📞 Mobile Number
                  </Typography>
                  <TextField fullWidth size="small" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    📍 Delivery Address
                  </Typography>
                  <TextField fullWidth size="small" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
                </Box>
              </Box>
            </Paper>
          </Stack>
        )}

        {/* TAB 2: 2. Laundry Processing */}
        {(tabIdx === 0 || tabIdx === 1) && (
          <Stack spacing={2.25}>
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                borderRadius: 2.5,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                bgcolor: routingType === 'factory' ? '#eff6ff' : '#f0fdf4',
                borderColor: routingType === 'factory' ? '#bfdbfe' : '#bbf7d0',
              }}
            >
              <Box>
                <Typography variant="subtitle2" fontWeight={800} color={routingType === 'factory' ? '#1d4ed8' : '#15803d'}>
                  {routingType === 'factory'
                    ? '🏭 Factory Order (Central Plant Transit & Processing)'
                    : '🏪 Normal / In-Store Order (Local Branch Workshop)'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {routingType === 'factory'
                    ? 'High-capacity industrial processing • Inter-branch van transit, batch manifest #, driver & gate timestamps'
                    : 'On-site counter processing • No inter-branch van transport, driver or manifest required'}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant={routingType === 'factory' ? 'contained' : 'outlined'}
                  onClick={() => setRoutingType('factory')}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  🏭 Factory Order
                </Button>
                <Button
                  size="small"
                  variant={routingType === 'in_store' ? 'contained' : 'outlined'}
                  color="success"
                  onClick={() => setRoutingType('in_store')}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  🏪 Normal / In-Store Order
                </Button>
              </Stack>
            </Paper>

            {routingType === 'factory' ? (
              <>
                <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={2}>
                    🏭 Factory Outlet Assignment &amp; Routing
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Origin Store Outlet Branch
                      </Typography>
                      <TextField fullWidth size="small" value={storeOutlet} onChange={(e) => setStoreOutlet(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Destination Factory Outlet / Plant
                      </Typography>
                      <TextField fullWidth size="small" value={factoryOutlet} onChange={(e) => setFactoryOutlet(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Factory Manifest / Batch Ref
                      </Typography>
                      <TextField fullWidth size="small" value={factoryManifest} onChange={(e) => setFactoryManifest(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Factory Supervisor / Incharge
                      </Typography>
                      <TextField fullWidth size="small" value={factorySupervisor} onChange={(e) => setFactorySupervisor(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Store Outlet Collecting Staff
                      </Typography>
                      <TextField fullWidth size="small" value={collectingStaff} onChange={(e) => setCollectingStaff(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Assigned Transit Driver
                      </Typography>
                      <TextField fullWidth size="small" value={transitDriver} onChange={(e) => setTransitDriver(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Vehicle Name &amp; Reg. Number
                      </Typography>
                      <TextField fullWidth size="small" value={vehicleReg} onChange={(e) => setVehicleReg(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Mode of Transport
                      </Typography>
                      <TextField fullWidth size="small" value={transportMode} onChange={(e) => setTransportMode(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Laundry Collection Weight (kg)
                      </Typography>
                      <TextField fullWidth size="small" type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
                    </Box>
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mt: 2 }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Forward Route (Store ➔ Factory)
                      </Typography>
                      <TextField fullWidth size="small" value={routeForward} onChange={(e) => setRouteForward(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Return Route (Factory ➔ Store)
                      </Typography>
                      <TextField fullWidth size="small" value={routeReturn} onChange={(e) => setRouteReturn(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Factory Gate-In Time
                      </Typography>
                      <TextField fullWidth size="small" value={gateInTime} onChange={(e) => setGateInTime(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Factory Gate-Out Time
                      </Typography>
                      <TextField fullWidth size="small" value={gateOutTime} onChange={(e) => setGateOutTime(e.target.value)} />
                    </Box>
                  </Box>
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={1.5}>
                    🧺 Washing Progress &amp; Factory Stage Tracker
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={2}>
                    {FACTORY_STAGES.map((st, idx) => {
                      const stageIdx = FACTORY_STAGES.findIndex((s) => s.stageKey === plantTransitStatus);
                      const isDone = idx < stageIdx;
                      const isActive = idx === stageIdx;
                      return (
                        <Chip
                          key={st.label}
                          label={`${isDone ? '✓' : idx + 1}. ${st.label}`}
                          color={isDone ? 'success' : isActive ? 'primary' : 'default'}
                          variant={isDone || isActive ? 'filled' : 'outlined'}
                          onClick={() => setPlantTransitStatus(st.stageKey)}
                          sx={{ cursor: 'pointer', fontWeight: 700 }}
                        />
                      );
                    })}
                  </Stack>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mt: 2 }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Plant Transit & Packaging Status</Typography>
                      <TextField
                        fullWidth
                        select
                        size="small"
                        value={plantTransitStatus}
                        onChange={(e) => setPlantTransitStatus(e.target.value)}
                      >
                        {FACTORY_STAGES.map((s) => (
                          <MenuItem key={s.stageKey} value={s.stageKey}>{s.label}</MenuItem>
                        ))}
                      </TextField>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Factory Bin / Storage Shelf</Typography>
                      <TextField fullWidth size="small" value={rackLocation} onChange={(e) => setRackLocation(e.target.value)} />
                    </Box>
                  </Box>
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={1}>
                    🏷️ Factory Handling Remarks
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {['🌱 Eco-Friendly Wash', '⚠️ Color Bleed Alert', '👔 Heavy Starch on Collars', '✨ Silk Delicate Care', '⚡ Express 24h Rush'].map((chip) => (
                      <Chip
                        key={chip}
                        label={chip}
                        variant="outlined"
                        onClick={() => setNotes((prev) => (prev.includes(chip) ? prev : `${prev} [${chip}]`.trim()))}
                        sx={{ cursor: 'pointer', fontWeight: 600 }}
                      />
                    ))}
                  </Stack>
                </Paper>
              </>
            ) : (
              <>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={1.5}>
                    🏪 In-Store Workshop Station &amp; Local Assignment
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mt: 1.5 }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Store Branch</Typography>
                      <TextField fullWidth size="small" value={storeOutlet} onChange={(e) => setStoreOutlet(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>In-House Workshop Station</Typography>
                      <TextField fullWidth size="small" value={workshopStation} onChange={(e) => setWorkshopStation(e.target.value)} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Store Incharge / Operator</Typography>
                      <TextField fullWidth size="small" value={collectingStaff} onChange={(e) => setCollectingStaff(e.target.value)} />
                    </Box>
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mt: 2 }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Handling Protocol</Typography>
                      <TextField fullWidth size="small" value="✅ Direct Store Processing • Zero Van Transit • Same-Day" disabled />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Store Ready Shelf / Hanger</Typography>
                      <TextField fullWidth size="small" value={rackLocation} onChange={(e) => setRackLocation(e.target.value)} />
                    </Box>
                  </Box>
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={1.5}>
                    🧺 In-Store Progress Tracker
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {INSTORE_STAGES.map((st, idx) => {
                      const stageIdx = INSTORE_STAGES.findIndex((s) => s.stageKey === plantTransitStatus);
                      const isDone = idx < stageIdx;
                      const isActive = idx === stageIdx;
                      return (
                        <Chip
                          key={st.label}
                          label={`${isDone ? '✓' : idx + 1}. ${st.label}`}
                          color={isDone ? 'success' : isActive ? 'primary' : 'default'}
                          variant={isDone || isActive ? 'filled' : 'outlined'}
                          onClick={() => setPlantTransitStatus(st.stageKey)}
                          sx={{ cursor: 'pointer', fontWeight: 700 }}
                        />
                      );
                    })}
                  </Stack>
                </Paper>

                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#ffffff' }}>
                  <Typography variant="subtitle2" fontWeight={800} mb={1}>
                    🏷️ In-Store Counter Remarks
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {['⚡ Express 2-Hour Pickup', '👔 Crisp Steam Iron', '🛍️ Hanger Packaging', '📦 Fold & Bag', '⏳ Customer Waiting'].map((chip) => (
                      <Chip
                        key={chip}
                        label={chip}
                        variant="outlined"
                        onClick={() => setNotes((prev) => (prev.includes(chip) ? prev : `${prev} [${chip}]`.trim()))}
                        sx={{ cursor: 'pointer', fontWeight: 600 }}
                      />
                    ))}
                  </Stack>
                </Paper>
              </>
            )}
          </Stack>
        )}

        {/* TAB 3: 3. Order Status */}
        {(tabIdx === 0 || tabIdx === 2) && (
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5, md: 3 }, borderRadius: 2.5, bgcolor: '#ffffff' }}>
            <Typography variant="subtitle2" fontWeight={800} mb={2}>
              🔄 Order Lifecycle &amp; Milestone Timeline
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mb={2.5} sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
              {['Order Received', 'In Progress', 'Ready', 'Delivered'].map((step, idx) => {
                const done = ['Order Received', 'In Progress', 'Ready', 'Delivered'].indexOf(status) >= idx;
                return (
                  <React.Fragment key={step}>
                    {idx > 0 && <Typography color="text.secondary">➔</Typography>}
                    <Chip
                      label={`${done ? '✓' : '○'} ${step}`}
                      color={done ? (step === 'Ready' ? 'success' : 'primary') : 'default'}
                      variant={done ? 'filled' : 'outlined'}
                      onClick={() => setStatus(step)}
                      sx={{ cursor: 'pointer', fontWeight: 700 }}
                    />
                  </React.Fragment>
                );
              })}
            </Stack>
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { xs: 'stretch', sm: 'flex-end' },
                gap: 2,
              }}
            >
              <Box sx={{ flex: { sm: '0 1 280px' }, width: '100%' }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                  Update Status
                </Typography>
                <TextField
                  fullWidth
                  select
                  size="small"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {STATUS_LIST.map((st) => (
                    <MenuItem key={st} value={st}>● {st}</MenuItem>
                  ))}
                </TextField>
              </Box>
              <Button
                variant="contained"
                onClick={() => {
                  onApplyChanges({ status, order_status: status });
                  showToast?.(`⚡ Status updated to ${status}`);
                }}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  height: 40,
                  px: 2.5,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  width: { xs: '100%', sm: 'auto' },
                }}
              >
                ⚡ Apply &amp; Save Status
              </Button>
            </Box>
          </Paper>
        )}

        {/* TAB 4: 4. Payments & Billing */}
        {(tabIdx === 0 || tabIdx === 3) && (
          <Stack spacing={2.5}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#ffffff' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>Subtotal</Typography>
                <Typography variant="h6" fontWeight={800}>{currencySymbol}{subtotal.toFixed(2)}</Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#ffffff' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>Tax ({gstRate}% GST)</Typography>
                <Typography variant="h6" fontWeight={800}>{currencySymbol}{taxAmount.toFixed(2)}</Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#eff6ff', borderColor: '#bfdbfe' }}>
                <Typography variant="caption" color="primary.main" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>Grand Total</Typography>
                <Typography variant="h6" fontWeight={800} color="primary.main">{currencySymbol}{grandTotal.toFixed(2)}</Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#fefce8', borderColor: '#fde68a' }}>
                <Typography variant="caption" color="warning.dark" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>Balance Due</Typography>
                <Typography variant="h6" fontWeight={800} color="warning.dark">{currencySymbol}{balanceDue.toFixed(2)}</Typography>
              </Paper>
            </Box>

            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5, md: 3 }, borderRadius: 2.5, bgcolor: '#ffffff' }}>
              <Typography variant="subtitle2" fontWeight={800} mb={2}>
                💳 Payment &amp; Gateway Configuration
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Payment Status</Typography>
                  <TextField fullWidth select size="small" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
                    <MenuItem value="Paid">🟢 Fully Paid</MenuItem>
                    <MenuItem value="Partially Paid">🟡 Partially Paid</MenuItem>
                    <MenuItem value="Unpaid">🔴 Unpaid</MenuItem>
                  </TextField>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Payment Mode / Gateway</Typography>
                  <TextField fullWidth select size="small" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    <MenuItem value="Cash">Cash at Counter</MenuItem>
                    <MenuItem value="UPI (GPay / PhonePe / Paytm)">UPI (GPay / PhonePe / Paytm)</MenuItem>
                    <MenuItem value="Credit / Debit Card">Credit / Debit Card</MenuItem>
                    <MenuItem value="Net Banking">Net Banking</MenuItem>
                    <MenuItem value="Store Credit">Store Credit / Wallet</MenuItem>
                  </TextField>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>{`Advance Paid (${currencySymbol})`}</Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(e.target.value)}
                  />
                </Box>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                <Button
                  variant="contained"
                  color="success"
                  onClick={() => {
                    setAdvancePaid(String(grandTotal));
                    setPaymentStatus('Paid');
                    showToast?.('✅ Marked order as fully paid!');
                  }}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  ✓ Mark as Fully Paid
                </Button>
              </Box>
            </Paper>
          </Stack>
        )}

        {/* TAB 5: 5. Customer Messages */}
        {(tabIdx === 0 || tabIdx === 4) && (
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5, md: 3 }, borderRadius: 2.5, bgcolor: '#ffffff' }}>
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'flex-start', sm: 'center' },
                gap: 2,
                mb: 2.5,
                pb: 2,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="subtitle2" fontWeight={800} mb={0.5}>
                  💬 Customer Notification Hub
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-word', lineHeight: 1.5 }}>
                  {customerName} • 📱 {mobileNumber || 'Not provided'} • {deliveryAddress}
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                color="success"
                onClick={() => showToast?.(`💬 WhatsApp opened for ${customerName}`)}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  width: { xs: '100%', sm: 'auto' },
                }}
              >
                💬 WhatsApp Customer
              </Button>
            </Box>

            <Stack spacing={2.5}>
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Message Template</Typography>
                <TextField
                  fullWidth
                  select
                  size="small"
                  value={selectedTplId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedTplId(id);
                    const tpl = templates.find((t) => t.id === id);
                    if (tpl) {
                      setMessageText(
                        formatCustomerTemplateMessage(tpl.body, {
                          orderId: orderNum,
                          customerName,
                          weightKg,
                          amount: `${currencySymbol}${grandTotal.toFixed(2)}`,
                          status,
                        })
                      );
                    }
                  }}
                >
                  {templates.map((t) => (
                    <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                  ))}
                </TextField>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>Automated WhatsApp &amp; SMS Template</Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  size="small"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                />
              </Box>

              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap pt={0.5}>
                <Button
                  size="small"
                  variant="contained"
                  color="success"
                  onClick={() => showToast?.(`✅ WhatsApp alert sent to ${customerName}!`)}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  Send WhatsApp Alert
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => showToast?.(`📱 SMS alert sent to ${customerName}!`)}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  Send SMS Alert
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    if (!messageText.trim()) return;
                    const updated = upsertCustomerTemplate({
                      name: `Custom (${status})`,
                      statusKey: status,
                      body: messageText.trim(),
                    });
                    setTemplates(updated);
                    showToast?.('✅ Saved as reusable customer message template!');
                  }}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  + Save as Template
                </Button>
              </Stack>
            </Stack>
          </Paper>
        )}

        {/* TAB 6: 6. Notes & History */}
        {(tabIdx === 0 || tabIdx === 5) && (
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5, md: 3 }, borderRadius: 2.5, bgcolor: '#ffffff' }}>
              <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
                📝 Internal Store Instructions &amp; Operator Remarks
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                {['📌 Fabric Care', '⚠️ Stain Alert', '🚚 Delivery Direction', '⭐ VIP Customer'].map((chip) => (
                  <Chip
                    key={chip}
                    label={chip}
                    size="small"
                    variant="outlined"
                    onClick={() => setNotes((prev) => (prev.includes(chip) ? prev : `${prev} [${chip}]`.trim()))}
                    sx={{ cursor: 'pointer', fontWeight: 600 }}
                  />
                ))}
              </Stack>
              <Box sx={{ mt: 2 }}>
                <TextField
                  multiline
                  rows={3}
                  fullWidth
                  size="small"
                  placeholder="Enter internal store remarks or special handling instructions..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  sx={{
                    '& .MuiInputBase-root': { p: 1.5 },
                    '& textarea': {
                      minHeight: '72px !important',
                      border: 'none !important',
                      boxShadow: 'none !important',
                      outline: 'none !important',
                      p: '0 !important',
                    },
                  }}
                />
              </Box>
            </Paper>

            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5, md: 3 }, borderRadius: 2.5, bgcolor: '#ffffff' }}>
              <Typography variant="subtitle2" fontWeight={800} mb={1.5}>
                📜 Immutable System Audit Trail ({auditList.length})
              </Typography>
              <Box sx={{ p: 1.75, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
                {auditList.length === 0 ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.6 }}>
                    • Order Created: {order.captured_date || '2026-12-31'} • Status: {status} • Total: {currencySymbol}{grandTotal.toFixed(2)}
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ maxHeight: 160, overflowY: 'auto', pr: 0.5 }}>
                    {auditList.map((ev, i) => (
                      <Typography key={ev.id || i} variant="caption" sx={{ display: 'block', color: '#334155', lineHeight: 1.5 }}>
                        • <strong>{ev.title || ev.type || 'Update'}:</strong> {ev.detail || ''}{' '}
                        <span style={{ color: '#64748b' }}>({ev.time || ev.timestamp || ''})</span>
                      </Typography>
                    ))}
                  </Stack>
                )}
              </Box>
            </Paper>
          </Stack>
        )}
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: { xs: 2, sm: 3 },
          py: 2,
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', sm: 'center' },
          gap: 1.5,
          borderTop: '1px solid #e2e8f0',
        }}
      >
        <Stack direction="row" spacing={1} justifyContent={{ xs: 'space-between', sm: 'flex-start' }}>
          <Button
            variant="outlined"
            size="small"
            disabled={tabIdx === 0}
            onClick={() => setTabIdx((i) => Math.max(0, i - 1))}
            sx={{ textTransform: 'none', fontWeight: 700, flex: { xs: 1, sm: 'none' } }}
          >
            ← Previous Tab
          </Button>
          <Button
            variant="outlined"
            size="small"
            disabled={tabIdx === SIX_TABS.length - 1}
            onClick={() => setTabIdx((i) => Math.min(SIX_TABS.length - 1, i + 1))}
            sx={{ textTransform: 'none', fontWeight: 700, flex: { xs: 1, sm: 'none' } }}
          >
            Next Tab →
          </Button>
        </Stack>

        <Stack direction="row" spacing={1} justifyContent={{ xs: 'flex-end', sm: 'flex-end' }}>
          <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 700 }}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} sx={{ textTransform: 'none', fontWeight: 700 }}>
            ✓ Save Changes
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
};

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
  MenuItem,
  Paper,
  Portal,
  Snackbar,
  Popover,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import SaveIcon from '@mui/icons-material/Save';
import SendIcon from '@mui/icons-material/Send';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  ORDER_STATUSES,
  type GarmentItem,
  type GarmentProcessingStage,
  type OrderMessageEntry,
  type OrderStatus,
  type OrderStatusHistoryEntry,
  type PaymentMethod,
  type PaymentStatus,
  type PosOrder,
} from '../types/orderTypes';
import {
  areAllGarmentsComplete,
  canTransitionToStatus,
  countPendingGarments,
  GARMENT_COLOR_PRESETS,
  GARMENT_CONDITION_OPTIONS,
  GARMENT_DAMAGE_OPTIONS,
  GARMENT_FABRIC_OPTIONS,
  GARMENT_PACKING_OPTIONS,
  GARMENT_STAIN_OPTIONS,
  GARMENT_TREATMENT_OPTIONS,
  getOrderGarments,
  isGarmentMandatoryComplete,
  normalizeOrderStatus,
  resolveAutoStatusOnGarmentSave,
} from '../utils/laundryWorkflow';
import { formatMoney } from '../utils/pricingCalculator';
import { printQrLabels, QrCodePreview } from './QrCodePreview';
import { CUSTOM_GARMENT_GALLERY, ItemPhoto } from './ItemPhoto';

const TABS = [
  { id: 0, title: 'Details' },
  { id: 1, title: 'Processing' },
  { id: 2, title: 'Payment' },
  { id: 3, title: 'Messages & History' },
] as const;

const PROCESSING_STAGES: readonly GarmentProcessingStage[] = [
  'Received',
  'Tagging',
  'Washing',
  'Drying',
  'Pressing',
  'QC',
  'Ready',
  'Delivered',
];

export interface OrderLaundryWorkspaceProps {
  order: PosOrder;
  currencySymbol: string;
  onSaveOrder: (id: string, patch: Partial<PosOrder>) => void;
  onCancel: () => void;
}

const STAFF_FONT = {
  '& .MuiTypography-body1, & .MuiTypography-body2, & .MuiButton-root, & .MuiToggleButton-root, & .MuiInputBase-input, & .MuiInputLabel-root, & .MuiAlert-message': { fontSize: '13px' },
  '& .MuiTypography-caption, & .MuiChip-label': { fontSize: '12px' },
  '& .MuiTypography-subtitle1, & .MuiTypography-subtitle2': { fontSize: '14px', fontWeight: 650 },
};

export const OrderLaundryWorkspace: React.FC<OrderLaundryWorkspaceProps> = ({
  order,
  currencySymbol,
  onSaveOrder,
  onCancel,
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [toast, setToast] = useState('');
  const [undoGarments, setUndoGarments] = useState<GarmentItem[] | null>(null);
  const [qrAnchor, setQrAnchor] = useState<HTMLElement | null>(null);
  const [garments, setGarments] = useState<GarmentItem[]>(() => getOrderGarments(order));
  const [status, setStatus] = useState<OrderStatus>(() => normalizeOrderStatus(order.status));
  const [statusHistory, setStatusHistory] = useState<OrderStatusHistoryEntry[]>(() =>
    order.statusHistory && order.statusHistory.length > 0
      ? order.statusHistory
      : [{ status: normalizeOrderStatus(order.status), at: order.time, note: 'Order created' }]
  );
  const [delivery, setDelivery] = useState(order.delivery ?? '');
  const [assignedDriver, setAssignedDriver] = useState(order.assignedDriver ?? '');
  const [payment, setPayment] = useState<PaymentStatus>(order.payment);
  const [method, setMethod] = useState<PaymentMethod>(order.method);
  const [gstPercent, setGstPercent] = useState<number>(order.gstPercent ?? 0);
  const [notes, setNotes] = useState(order.notes ?? '');
  const [messageLog, setMessageLog] = useState<OrderMessageEntry[]>(order.messageLog ?? []);
  const [historyLog, setHistoryLog] = useState<string[]>(order.history ?? []);

  // Garment processing UI state
  const [entryMode, setEntryMode] = useState<'individual' | 'bulk'>('individual');
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkColor, setBulkColor] = useState('');
  const [bulkCustomHex, setBulkCustomHex] = useState('#2563eb');
  const [bulkStains, setBulkStains] = useState<string[]>([]);
  const [bulkDamages, setBulkDamages] = useState<string[]>([]);
  const [bulkCondition, setBulkCondition] = useState('');
  const [bulkTreatment, setBulkTreatment] = useState('');
  const [bulkStage, setBulkStage] = useState<GarmentProcessingStage | ''>('');
  const [bulkFabricType, setBulkFabricType] = useState('');
  const [bulkFinishPacking, setBulkFinishPacking] = useState('');
  const [bulkAssignedHandler, setBulkAssignedHandler] = useState('');
  const [bulkQcPassed, setBulkQcPassed] = useState<'unchanged' | 'yes' | 'no'>('unchanged');
  const [bulkWeightKg, setBulkWeightKg] = useState('');
  const [bulkExtraCharge, setBulkExtraCharge] = useState('');
  const [bulkCustomerApproval, setBulkCustomerApproval] = useState<'' | 'Not Required' | 'Pending' | 'Approved'>('');
  const [orderWeightKg, setOrderWeightKg] = useState<number | undefined>(order.weightKg);
  const [bulkNote, setBulkNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Messages tab state
  const [msgChannel, setMsgChannel] = useState<'WhatsApp' | 'SMS'>('WhatsApp');
  const [msgDraft, setMsgDraft] = useState('');

  useEffect(() => {
    setUndoGarments(null);
    const initialGarments = getOrderGarments(order);
    setGarments(initialGarments);
    setStatus(normalizeOrderStatus(order.status));
    setStatusHistory(
      order.statusHistory && order.statusHistory.length > 0
        ? order.statusHistory
        : [{ status: normalizeOrderStatus(order.status), at: order.time, note: 'Order created' }]
    );
    setDelivery(order.delivery ?? '');
    setAssignedDriver(order.assignedDriver ?? '');
    setPayment(order.payment);
    setMethod(order.method);
    setGstPercent(order.gstPercent ?? 0);
    setOrderWeightKg(order.weightKg);
    setNotes(order.notes ?? '');
    setMessageLog(order.messageLog ?? []);
    setHistoryLog(order.history ?? []);
    setOpenId(null);
  }, [order.id]);

  const pendingCount = useMemo(() => countPendingGarments(garments), [garments]);
  const allMandatoryComplete = useMemo(() => areAllGarmentsComplete(garments), [garments]);
  const extraTreatmentsTotal = useMemo(
    () => garments.reduce((sum, g) => sum + Math.max(0, Number(g.extraCharge) || 0), 0),
    [garments]
  );
  const netBase = Math.max(0, order.subtotal - order.off) + extraTreatmentsTotal;
  const gstAmount = Math.round(netBase * (gstPercent / 100) * 100) / 100;
  const computedTotal = Math.round((netBase + gstAmount) * 100) / 100;

  const customerType = order.customerType ?? order.person.customerType ?? 'Walk-in';
  const addressText = order.selectedAddressText || order.person.address || '—';
  const orderQrValue = `WASHDOOR|ORDER|${order.id}|${order.person.name}|${computedTotal}`;

  useEffect(() => {
    setMsgDraft(
      `Hi ${order.person.name}, your Washdoor order ${order.id} (${garments.length} pcs, Total ${formatMoney(computedTotal, currencySymbol)}) is currently "${status}".`
    );
  }, [computedTotal, currencySymbol, garments.length, order.id, order.person.name, status]);

  const nowStamp = (): string => new Date().toLocaleString('en-IN');

  const updateGarment = (id: string, patch: Partial<GarmentItem>): void => {
    setGarments((prev) =>
      prev.map((g) => (g.id === id ? { ...g, ...patch, updatedAt: nowStamp() } : g))
    );
  };

  const toggleChip = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  const handleApplyBulkUpdate = (): void => {
    if (selectedBulkIds.length === 0) {
      setFeedback({ type: 'error', text: 'Select at least one garment to bulk update.' });
      return;
    }
    const stamp = nowStamp();
    setGarments((prev) =>
      prev.map((g) => {
        if (!selectedBulkIds.includes(g.id)) return g;
        return {
          ...g,
          color: bulkColor || g.color,
          customColorHex: bulkColor === 'Custom' ? bulkCustomHex : g.customColorHex,
          stains: bulkStains.length > 0 ? Array.from(new Set([...g.stains, ...bulkStains])) : g.stains,
          damages:
            bulkDamages.length > 0 ? Array.from(new Set([...g.damages, ...bulkDamages])) : g.damages,
          condition: bulkCondition || g.condition,
          treatmentAction: bulkTreatment || g.treatmentAction,
          processingStage: bulkStage || g.processingStage,
          notes: bulkNote.trim() ? [g.notes, bulkNote.trim()].filter(Boolean).join(' · ') : g.notes,
          updatedAt: stamp,
        };
      })
    );
    setHistoryLog((prev) => [
      `${stamp}: Bulk updated ${selectedBulkIds.length} garment(s)`,
      ...prev,
    ]);
    setFeedback({
      type: 'success',
      text: `Applied bulk updates to ${selectedBulkIds.length} garment(s).`,
    });
  };

  const handleTransitionStatus = (next: OrderStatus, autoNote?: string): void => {
    const check = canTransitionToStatus(next, garments);
    if (!check.allowed) {
      setToast(check.reason ?? 'Complete mandatory garment details first.');
      return;
    }
    const stamp = nowStamp();
    setStatus(next);
    setStatusHistory((prev) => [
      ...prev,
      { status: next, at: stamp, note: autoNote ?? `Moved to ${next}` },
    ]);
    setHistoryLog((prev) => [`${stamp}: Status → ${next}`, ...prev]);
    setFeedback({ type: 'success', text: `Order status updated to "${next}".` });
  };

  const handleSaveChanges = (startProcessing = false): void => {
    if (pendingCount > 0) {
      setToast(pendingCount + ' garment(s): fill Color, Condition and Treatment.');
    }
    const stamp = nowStamp();
    const nextStatus = resolveAutoStatusOnGarmentSave(status, garments, startProcessing);
    let nextStatusHistory = statusHistory;
    let nextHistory = historyLog;

    if (nextStatus !== status) {
      const autoReason =
        nextStatus === 'Yet to Update'
          ? 'Garment mandatory details pending'
          : 'All mandatory garment details completed; processing started';
      nextStatusHistory = [...statusHistory, { status: nextStatus, at: stamp, note: autoReason }];
      nextHistory = [`${stamp}: Auto status → ${nextStatus} (${autoReason})`, ...historyLog];
      setStatus(nextStatus);
      setStatusHistory(nextStatusHistory);
      setHistoryLog(nextHistory);
    } else {
      nextHistory = [`${stamp}: Saved laundry details & order changes`, ...historyLog];
      setHistoryLog(nextHistory);
    }

    setUndoGarments(null);
    onSaveOrder(order.id, {
      garments,
      status: nextStatus,
      statusHistory: nextStatusHistory,
      delivery: delivery || undefined,
      assignedDriver: assignedDriver.trim() || undefined,
      payment,
      method,
      gstPercent,
      weightKg: orderWeightKg,
      due: computedTotal,
      notes: notes.trim() || undefined,
      messageLog,
      history: nextHistory,
    });

    setFeedback({
      type: 'success',
      text:
        nextStatus !== status
          ? `Saved! Order automatically moved to "${nextStatus}".`
          : 'Changes saved successfully.',
    });
  };

  const current = garments.find((g) => g.id === openId);
  const currentQr = current ? `WASHDOOR|GARMENT|${order.id}|${current.tagCode}|${current.name}` : '';

  const renderGarmentImage = (g: GarmentItem, size: number): React.ReactNode => {
    const source = g as unknown as { image?: string; imageUrl?: string };
    const src = source.imageUrl ?? source.image;
    const box = { width: size, height: size, borderRadius: 2, bgcolor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 };
    const key = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
    const photo = CUSTOM_GARMENT_GALLERY.find((item) => key(item.label) === key(g.name));
    if (!src && photo) {
      return (
        <Box sx={box}>
          <ItemPhoto itemIndex={photo.index} sheet={photo.sheet} height={size} />
        </Box>
      );
    }
    if (src && /^(https?:|data:|blob:|\/)/.test(src)) {
      return (
        <Box sx={box}>
          <Box component="img" src={src} alt={g.name} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </Box>
      );
    }
    return <Box sx={{ ...box, fontSize: size / 2 }}>{src || g.name.charAt(0).toUpperCase()}</Box>;
  };

  const [bulkSave, setBulkSave] = useState(false);
  useEffect(() => {
    if (!bulkSave) return;
    setBulkSave(false);
    handleSaveChanges(false);
    setToast('All garments saved');
  }, [bulkSave]);

  const handleSendMessage = (): void => {
    const text = msgDraft.trim();
    if (!text) return;
    const stamp = nowStamp();
    const entry: OrderMessageEntry = {
      id: `msg_${Date.now()}`,
      channel: msgChannel,
      to: order.person.phone || order.person.name,
      text,
      at: stamp,
    };
    const nextLog = [entry, ...messageLog];
    setMessageLog(nextLog);
    setHistoryLog((prev) => [`${stamp}: Sent ${msgChannel} alert`, ...prev]);

    if (msgChannel === 'WhatsApp' && order.person.phone) {
      const digits = order.person.phone.replace(/\D/g, '');
      if (digits) {
        window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank');
      }
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setFeedback({ type: 'success', text: `${msgChannel} alert logged.` });
  };

  return (
    <Box sx={{ ...STAFF_FONT, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden', '& .MuiOutlinedInput-notchedOutline': { border: '1px solid #94a3b8 !important' } }}>
      {/* Summary + Tabs */}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 0.75, px: 1.5, py: 0.5, borderRadius: 2, bgcolor: '#f0f7ff' }}>
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{order.person.name}</Typography>
          <Typography variant="caption" color="text.secondary">{order.id} - {order.person.phone || 'No mobile'}</Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Order Status"
            value={status}
            onChange={(e) => handleTransitionStatus(e.target.value as OrderStatus)}
            sx={{ minWidth: 200, bgcolor: '#fff' }}
          >
            {ORDER_STATUSES.map((st) => (
              <MenuItem key={st} value={st} disabled={st !== status && !canTransitionToStatus(st, garments).allowed}>
                {st}
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 800 }}>{formatMoney(computedTotal, currencySymbol)}</Typography>
          <Chip size="small" color={payment === 'Paid' ? 'success' : 'error'} label={payment} sx={{ fontWeight: 700 }} />
        </Stack>
      </Stack>
      <Stack direction="row" sx={{ gap: 0.5, mb: 0.75, p: 0.25, borderRadius: 99, bgcolor: 'action.hover', flexShrink: 0, flexWrap: 'wrap' }}>
        {TABS.map((tab) => {
          const done = [
            true,
            garments.length > 0 && allMandatoryComplete,
            payment === 'Paid',
            messageLog.length > 0,
          ];
          const isDone = done[tab.id];
          const isLocked = !done.slice(0, tab.id).every(Boolean);
          return (
          <Button
            key={tab.id}
            variant={activeTab === tab.id ? 'contained' : 'text'}
            aria-pressed={activeTab === tab.id}
            disabled={isLocked}
            onClick={() => setActiveTab(tab.id)}
            sx={{
              flex: 1,
              borderRadius: 99,
              textTransform: 'none',
              fontWeight: 700,
              '&.Mui-disabled': { backgroundImage: 'none', bgcolor: '#e5e7eb', color: '#9ca3af' },
              ...(isDone && !isLocked && {
                backgroundImage: 'none',
                bgcolor: activeTab === tab.id ? '#15803d' : '#dcfce7',
                color: activeTab === tab.id ? '#ffffff' : '#15803d',
                '&:hover': { backgroundImage: 'none', bgcolor: activeTab === tab.id ? '#166534' : '#bbf7d0' },
              }),
            }}
          >
            {isDone && !isLocked ? '\u2713 ' : ''}{tab.title}
          </Button>
          );
        })}
      </Stack>

      {feedback && (
        <Alert severity={feedback.type} onClose={() => setFeedback(null)} sx={{ mb: 1.5, flexShrink: 0 }}>
          {feedback.text}
        </Alert>
      )}

      {/* Scrollable Tab Content Area */}
      <Box
        sx={{
          flex: 1,
          minHeight: 280,
          overflowY: 'auto',
          overflowX: 'hidden',
          pr: 1,
          scrollbarWidth: 'thin',
          '&::-webkit-scrollbar': { width: 6 },
          '&::-webkit-scrollbar-thumb': {
            bgcolor: 'divider',
            borderRadius: 3,
          },
        }}
      >

      {/* TAB 1: ORDER INFORMATION */}
      {activeTab === 0 && (
        <Stack spacing={1.25}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
              Order Summary & Intake Metadata
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Order ID"
                  value={order.id}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Created Timestamp"
                  value={order.time}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Current Status"
                  value={status}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Garment Pieces Count"
                  value={`${garments.length} Piece${garments.length === 1 ? '' : 's'} in Order`}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Order Intake Type"
                  value={customerType}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Expected Delivery Date"
                  type="date"
                  value={delivery}
                  onChange={(e) => setDelivery(e.target.value)}
                  size="small"
                  fullWidth
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
            </Grid>
          </Paper>

          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
              Customer Information Snapshot
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Customer Name"
                  value={order.person.name}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Mobile Number"
                  value={order.person.phone || 'Walk-in'}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Delivery Address"
                  value={addressText}
                  size="small"
                  fullWidth
                  variant="standard"
                  slotProps={{ input: { readOnly: true, disableUnderline: true } }}
                />
              </Grid>
            </Grid>
          </Paper>

        </Stack>
      )}

      {/* TAB 3: ORDER STATUS */}
      {activeTab === ('old' as unknown) && (
        <Stack spacing={2} sx={{ mb: 2 }}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              Order Progress & Milestones
            </Typography>
            

            

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {ORDER_STATUSES.map((st) => {
                const check = canTransitionToStatus(st, garments);
                return (
                  <Button
                    key={st}
                    size="small"
                    variant={status === st ? 'contained' : 'outlined'}
                    color={st === 'Cancelled' ? 'error' : 'primary'}
                    aria-pressed={status === st}
                    style={{ opacity: check.allowed ? 1 : 0.5 }}
                    onClick={() => status !== st && handleTransitionStatus(st)}
                    sx={{ textTransform: 'none', fontWeight: 600 }}
                  >
                    {st}
                  </Button>
                );
              })}
            </Stack>
          </Paper>

          
        </Stack>
      )}

      {activeTab === 1 && entryMode === ('old' as string) && (
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2, borderRadius: 2, borderColor: 'warning.main' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Quick fill - {pendingCount} pending</Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
            <Chip
              label={selectedBulkIds.length === garments.length ? 'Clear' : 'Select all garments'}
              clickable
              onClick={() => setSelectedBulkIds(selectedBulkIds.length === garments.length ? [] : garments.map((g) => g.id))}
            />
            {garments.map((g, i) => (
              <Chip
                key={g.id}
                label={`${i + 1}. ${g.name}${isGarmentMandatoryComplete(g) ? ' (done)' : ''}`}
                clickable
                color={selectedBulkIds.includes(g.id) ? 'primary' : isGarmentMandatoryComplete(g) ? 'success' : 'default'}
                variant={selectedBulkIds.includes(g.id) || isGarmentMandatoryComplete(g) ? 'filled' : 'outlined'}
                onClick={() => {
                  if (!selectedBulkIds.includes(g.id) && isGarmentMandatoryComplete(g)) {
                    setBulkColor(g.color === 'Custom' ? '' : g.color);
                    setBulkCondition(g.condition);
                    setBulkTreatment(g.treatmentAction);
                  }
                  setSelectedBulkIds((prev) => (prev.length === 1 && prev[0] === g.id ? [] : [g.id]));
                }}
              />
            ))}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField select size="small" fullWidth label="Color" value={bulkColor} onChange={(e) => setBulkColor(e.target.value)}>
              {GARMENT_COLOR_PRESETS.map((c) => (<MenuItem key={c.name} value={c.name}>{c.name}</MenuItem>))}
            </TextField>
            <TextField select size="small" fullWidth label="Condition" value={bulkCondition} onChange={(e) => setBulkCondition(e.target.value)}>
              {GARMENT_CONDITION_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
            </TextField>
            <TextField select size="small" fullWidth label="Treatment" value={bulkTreatment} onChange={(e) => setBulkTreatment(e.target.value)}>
              {GARMENT_TREATMENT_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
            </TextField>
            <Button
              variant="contained"
              disabled={selectedBulkIds.length === 0 || (!bulkColor && !bulkCondition && !bulkTreatment)}
              onClick={() => {
                setUndoGarments(garments);
                setGarments((prev) =>
                  prev.map((g) =>
                    !selectedBulkIds.includes(g.id)
                      ? g
                      : {
                          ...g,
                          color: bulkColor || g.color,
                          condition: bulkCondition || g.condition,
                          treatmentAction: bulkTreatment || g.treatmentAction,
                          updatedAt: nowStamp(),
                        }
                  )
                );
                setSelectedBulkIds([]);
                setFeedback({ type: 'info', text: 'Filled. Click Save Changes to keep it.' });
              }}
              sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 700 }}
            >
              Apply
            </Button>
            {undoGarments && (
              <Button
                variant="outlined"
                color="warning"
                onClick={() => {
                  setGarments(undoGarments);
                  setUndoGarments(null);
                  setFeedback({ type: 'info', text: 'Quick fill undone.' });
                }}
                sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 700 }}
              >
                Undo
              </Button>
            )}
          </Stack>
        </Paper>
      )}

      {/* TAB 2: LAUNDRY PROCESSING */}
      {activeTab === 1 && (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ sm: 'center' }}
              spacing={1.5}
            >
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={entryMode}
                  onChange={(_, val) => val && setEntryMode(val)}
                >
                  <ToggleButton value="individual" sx={{ textTransform: 'none', fontWeight: 700 }}>
                    Individual Cloth Update
                  </ToggleButton>
                  <ToggleButton value="bulk" sx={{ textTransform: 'none', fontWeight: 700 }}>
                    Bulk Update
                  </ToggleButton>
                </ToggleButtonGroup>
                <Chip
                  icon={pendingCount > 0 ? <WarningAmberIcon /> : <CheckCircleIcon />}
                  label={
                    pendingCount > 0
                      ? `${pendingCount} pending mandatory details`
                      : 'All garments complete'
                  }
                  color={pendingCount > 0 ? 'warning' : 'success'}
                  size="small"
                />
              </Stack>

              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<QrCode2Icon />}
                  onClick={() =>
                    printQrLabels(
                      garments.map((g) => ({
                        title: `${g.tagCode} · ${g.name}`,
                        subtitle: `${order.id} · ${g.serviceName}${g.color ? ` · ${g.color}` : ''}`,
                        value: `WASHDOOR|GARMENT|${order.id}|${g.tagCode}|${g.name}`,
                      }))
                    )
                  }
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Print All Garment QRs
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  disabled={!allMandatoryComplete}
                  onClick={() => handleSaveChanges(true)}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  Save & Start Processing
                </Button>
              </Stack>
            </Stack>
          </Paper>

          {entryMode === ('old' as string) ? (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Select Garments for Bulk Update ({selectedBulkIds.length}/{garments.length})
                </Typography>
                <Button
                  size="small"
                  onClick={() =>
                    setSelectedBulkIds(
                      selectedBulkIds.length === garments.length ? [] : garments.map((g) => g.id)
                    )
                  }
                >
                  {selectedBulkIds.length === garments.length ? 'Deselect All' : 'Select All'}
                </Button>
              </Stack>

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                {garments.map((g) => {
                  const checked = selectedBulkIds.includes(g.id);
                  return (
                    <Chip
                      key={g.id}
                      label={`${g.tagCode} · ${g.name}`}
                      clickable
                      color={checked ? 'primary' : 'default'}
                      variant={checked ? 'filled' : 'outlined'}
                      onClick={() =>
                        setSelectedBulkIds((prev) =>
                          prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                        )
                      }
                    />
                  );
                })}
              </Stack>

              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    COLOR *
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                    {GARMENT_COLOR_PRESETS.map((c) => (
                      <Chip
                        key={c.name}
                        size="small"
                        label={c.name}
                        clickable
                        onClick={() => setBulkColor(c.name)}
                        color={bulkColor === c.name ? 'primary' : 'default'}
                        variant={bulkColor === c.name ? 'filled' : 'outlined'}
                        avatar={
                          <Box
                            sx={{
                              width: 12,
                              height: 12,
                              borderRadius: '50%',
                              bgcolor: c.hex,
                              border: '1px solid #cbd5e1',
                            }}
                          />
                        }
                      />
                    ))}
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <input
                        type="color"
                        value={bulkCustomHex}
                        onChange={(e) => {
                          setBulkCustomHex(e.target.value);
                          setBulkColor('Custom');
                        }}
                        aria-label="Custom garment color"
                        style={{ width: 28, height: 28, border: 'none', cursor: 'pointer' }}
                      />
                      <Typography variant="caption">Custom</Typography>
                    </Stack>
                  </Box>
                </Box>

                <Box>
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    STAINS
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                    {GARMENT_STAIN_OPTIONS.map((stain) => (
                      <Chip
                        key={stain}
                        size="small"
                        label={stain}
                        clickable
                        color={bulkStains.includes(stain) ? 'primary' : 'default'}
                        variant={bulkStains.includes(stain) ? 'filled' : 'outlined'}
                        onClick={() => setBulkStains((prev) => toggleChip(prev, stain))}
                      />
                    ))}
                  </Box>
                </Box>

                <Box>
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    DAMAGES
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                    {GARMENT_DAMAGE_OPTIONS.map((dmg) => (
                      <Chip
                        key={dmg}
                        size="small"
                        label={dmg}
                        clickable
                        color={bulkDamages.includes(dmg) ? 'warning' : 'default'}
                        variant={bulkDamages.includes(dmg) ? 'filled' : 'outlined'}
                        onClick={() => setBulkDamages((prev) => toggleChip(prev, dmg))}
                      />
                    ))}
                  </Box>
                </Box>

                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Condition"
                      size="small"
                      fullWidth
                      value={bulkCondition}
                      onChange={(e) => setBulkCondition(e.target.value)}
                    >
                      <MenuItem value="">Keep existing</MenuItem>
                      {GARMENT_CONDITION_OPTIONS.map((opt) => (
                        <MenuItem key={opt} value={opt}>
                          {opt}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Treatment Action"
                      size="small"
                      fullWidth
                      value={bulkTreatment}
                      onChange={(e) => setBulkTreatment(e.target.value)}
                    >
                      <MenuItem value="">Keep existing</MenuItem>
                      {GARMENT_TREATMENT_OPTIONS.map((opt) => (
                        <MenuItem key={opt} value={opt}>
                          {opt}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      select
                      label="Processing Stage"
                      size="small"
                      fullWidth
                      value={bulkStage}
                      onChange={(e) => setBulkStage(e.target.value as GarmentProcessingStage | '')}
                    >
                      <MenuItem value="">Keep existing</MenuItem>
                      {PROCESSING_STAGES.map((st) => (
                        <MenuItem key={st} value={st}>
                          {st}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                </Grid>

                <TextField
                  label="Bulk Note"
                  size="small"
                  fullWidth
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  placeholder="Optional note for all selected garments"
                />

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button variant="contained" onClick={handleApplyBulkUpdate}>
                    Apply to {selectedBulkIds.length} Garment(s)
                  </Button>
                </Box>
              </Stack>
            </Paper>
          ) : (
            <Stack spacing={1.5}>
              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                  Garments: {pendingCount} yet to update, {garments.length - pendingCount} updated
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 1.5 }}>
                  {garments.map((g, i) => {
                    const done = isGarmentMandatoryComplete(g);
                    return (
                      <Button
                        key={g.id}
                        variant="outlined"
                        color={done ? 'success' : 'inherit'}
                        onClick={() => setOpenId(g.id)}
                        sx={{ flexDirection: 'column', gap: 0.75, p: 1.25, textTransform: 'none', borderWidth: 2, borderColor: done ? 'success.main' : 'divider', bgcolor: done ? '#dcfce7' : '#fff', '&:hover': { borderWidth: 2, bgcolor: done ? '#bbf7d0' : '#f8fafc' } }}
                      >
                        {renderGarmentImage(g, 80)}
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                          {i + 1}. {g.name}
                        </Typography>
                        <Chip size="small" color={done ? 'success' : 'warning'} icon={done ? <CheckCircleIcon /> : <WarningAmberIcon />} label={done ? 'Updated' : 'Yet to update'} />
                      </Button>
                    );
                  })}
                </Box>
              </Paper>
            </Stack>
          )}
        </Stack>
      )}

      {activeTab === 1 && entryMode === 'bulk' && (
        <Dialog sx={STAFF_FONT} open onClose={() => setEntryMode('individual')} fullWidth maxWidth="md">
          <DialogTitle sx={{ py: 1.5 }}>
            Bulk Update — {garments.length} garment{garments.length === 1 ? '' : 's'}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              Fill only the laundry fields you want to apply to all garments; blank fields stay unchanged.
            </Typography>
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 1, letterSpacing: '0.05em' }}>
                  WORKFLOW & PACKING
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}>
                  <TextField select size="small" fullWidth label="Stage" value={bulkStage} onChange={(e) => setBulkStage(e.target.value as GarmentProcessingStage | '')}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {PROCESSING_STAGES.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Packing" value={bulkFinishPacking} onChange={(e) => setBulkFinishPacking(e.target.value)}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {GARMENT_PACKING_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField size="small" fullWidth label="Handler" placeholder="Staff name" value={bulkAssignedHandler} onChange={(e) => setBulkAssignedHandler(e.target.value)} />
                  <TextField select size="small" fullWidth label="QC Status" value={bulkQcPassed === 'unchanged' ? '' : bulkQcPassed} onChange={(e) => setBulkQcPassed((e.target.value || 'unchanged') as 'unchanged' | 'yes' | 'no')}>
                    <MenuItem value="">Keep existing</MenuItem>
                    <MenuItem value="yes">QC Passed</MenuItem>
                    <MenuItem value="no">QC Pending</MenuItem>
                  </TextField>
                </Box>
              </Box>

              <Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 1, letterSpacing: '0.05em' }}>
                  GARMENT INSPECTION
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.5 }}>
                  <TextField select size="small" fullWidth label="Color" value={bulkColor} onChange={(e) => setBulkColor(e.target.value)}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {GARMENT_COLOR_PRESETS.map((c) => (
                      <MenuItem key={c.name} value={c.name}>
                        <Box component="span" sx={{ display: 'inline-block', verticalAlign: 'middle', width: 16, height: 16, mr: 1, borderRadius: '50%', border: '1px solid #94a3b8', background: c.name === 'Multi-color' ? 'conic-gradient(red, yellow, green, blue, purple, red)' : c.hex }} />
                        {c.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Condition" value={bulkCondition} onChange={(e) => setBulkCondition(e.target.value)}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {GARMENT_CONDITION_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Treatment" value={bulkTreatment} onChange={(e) => setBulkTreatment(e.target.value)}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {GARMENT_TREATMENT_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Box>
              </Box>

              <Box component="details">
                <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem', color: 'primary.main', userSelect: 'none' }}>
                  More options (Weight, Extra Charge, Fabric, Stains, Damages)
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.5, mt: 1.25 }}>
                  <TextField type="number" size="small" fullWidth label="Load Weight (kg)" placeholder="e.g. 5.5" value={bulkWeightKg} onChange={(e) => setBulkWeightKg(e.target.value)} slotProps={{ htmlInput: { min: 0, step: 0.1 } }} />
                  <TextField type="number" size="small" fullWidth label={`Extra Charge (${currencySymbol})`} placeholder="e.g. 50" value={bulkExtraCharge} onChange={(e) => setBulkExtraCharge(e.target.value)} slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                  <TextField select size="small" fullWidth label="Fabric Type" value={bulkFabricType} onChange={(e) => setBulkFabricType(e.target.value)}>
                    <MenuItem value="">Keep existing</MenuItem>
                    {GARMENT_FABRIC_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Stains / Marks" value={bulkStains} slotProps={{ select: { multiple: true, renderValue: (v: unknown) => (v as string[]).join(', ') } }} onChange={(e) => setBulkStains(e.target.value as unknown as string[])}>
                    {GARMENT_STAIN_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Damages" value={bulkDamages} slotProps={{ select: { multiple: true, renderValue: (v: unknown) => (v as string[]).join(', ') } }} onChange={(e) => setBulkDamages(e.target.value as unknown as string[])}>
                    {GARMENT_DAMAGE_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                  <TextField select size="small" fullWidth label="Customer Approval" value={bulkCustomerApproval} onChange={(e) => setBulkCustomerApproval(e.target.value as '' | 'Not Required' | 'Pending' | 'Approved')}>
                    <MenuItem value="">Keep existing</MenuItem>
                    <MenuItem value="Not Required">Not Required</MenuItem>
                    <MenuItem value="Pending">Pending</MenuItem>
                    <MenuItem value="Approved">Approved</MenuItem>
                  </TextField>
                </Box>
              </Box>

              <TextField size="small" fullWidth label="Notes" placeholder="Optional note for all garments..." value={bulkNote} onChange={(e) => setBulkNote(e.target.value)} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setEntryMode('individual')} sx={{ textTransform: 'none' }}>Close</Button>
            <Button
              variant="contained"
              onClick={() => {
                const parsedWeight = Number(bulkWeightKg);
                const hasWeight = bulkWeightKg.trim() !== '' && Number.isFinite(parsedWeight) && parsedWeight > 0;
                const parsedExtra = Number(bulkExtraCharge);
                const hasExtra = bulkExtraCharge.trim() !== '' && Number.isFinite(parsedExtra) && parsedExtra >= 0;
                const hasChanges = Boolean(bulkColor) || Boolean(bulkCondition) || Boolean(bulkTreatment) || Boolean(bulkStage) || Boolean(bulkFabricType) || Boolean(bulkFinishPacking) || Boolean(bulkAssignedHandler.trim()) || bulkQcPassed !== 'unchanged' || hasWeight || hasExtra || Boolean(bulkCustomerApproval) || bulkStains.length > 0 || bulkDamages.length > 0 || Boolean(bulkNote.trim());
                if (!hasChanges) {
                  setToast('Select at least one field to update.');
                  return;
                }
                const stamp = nowStamp();
                setGarments((prev) =>
                  prev.map((g) => ({
                    ...g,
                    color: bulkColor || g.color,
                    condition: bulkCondition || g.condition,
                    treatmentAction: bulkTreatment || g.treatmentAction,
                    fabricType: bulkFabricType || g.fabricType,
                    finishPacking: bulkFinishPacking || g.finishPacking,
                    assignedHandler: bulkAssignedHandler.trim() || g.assignedHandler,
                    qcPassed: bulkQcPassed === 'unchanged' ? g.qcPassed : bulkQcPassed === 'yes',
                    sizeMeasure: hasWeight ? `${Math.round(parsedWeight * 100) / 100} kg` : g.sizeMeasure,
                    extraCharge: hasExtra ? Math.round(parsedExtra * 100) / 100 : g.extraCharge,
                    customerApproval: bulkCustomerApproval || g.customerApproval,
                    stains: bulkStains.length > 0 ? Array.from(new Set([...g.stains, ...bulkStains])) : g.stains,
                    damages: bulkDamages.length > 0 ? Array.from(new Set([...g.damages, ...bulkDamages])) : g.damages,
                    processingStage: bulkStage || g.processingStage,
                    notes: bulkNote.trim() ? [g.notes, bulkNote.trim()].filter(Boolean).join(' - ') : g.notes,
                    updatedAt: stamp,
                  }))
                );
                if (hasWeight) {
                  setOrderWeightKg(Math.round(parsedWeight * 100) / 100);
                }
                setBulkSave(true);
                setEntryMode('individual');
              }}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              Save All
            </Button>
          </DialogActions>
        </Dialog>
      )}

      {current && (
        <Dialog sx={STAFF_FONT} open onClose={() => setOpenId(null)} fullWidth maxWidth="lg">
          <DialogTitle sx={{ py: 1.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            {renderGarmentImage(current, 44)}
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {garments.indexOf(current) + 1}. {current.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {current.tagCode} · {current.serviceName} · {pendingCount} pending
              </Typography>
            </Box>
          </DialogTitle>
          <DialogContent dividers sx={{ px: 3, py: 2 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={4}>
              <Grid container spacing={2} sx={{ flex: 1, alignContent: 'flex-start' }}>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth required label="Color" value={current.color ?? ''} onChange={(e) => updateGarment(current.id, { color: e.target.value })}>
                    {GARMENT_COLOR_PRESETS.map((c) => (<MenuItem key={c.name} value={c.name}><Box component="span" sx={{ display: 'inline-block', verticalAlign: 'middle', width: 16, height: 16, mr: 1, borderRadius: '50%', border: '1px solid #94a3b8', background: c.name === 'Multi-color' ? 'conic-gradient(red, yellow, green, blue, purple, red)' : c.hex }} />{c.name}</MenuItem>))}
                    {!GARMENT_COLOR_PRESETS.some((c) => c.name === 'Custom') && <MenuItem value="Custom"><Box component="span" sx={{ display: 'inline-block', verticalAlign: 'middle', width: 16, height: 16, mr: 1, borderRadius: '50%', border: '1px solid #94a3b8', background: current.customColorHex || '#2563eb' }} />Custom</MenuItem>}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth required label="Condition" value={current.condition ?? ''} onChange={(e) => updateGarment(current.id, { condition: e.target.value })}>
                    {GARMENT_CONDITION_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth required label="Treatment" value={current.treatmentAction ?? ''} onChange={(e) => updateGarment(current.id, { treatmentAction: e.target.value })}>
                    {GARMENT_TREATMENT_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                {current.color === 'Custom' && (
                  <Grid size={{ xs: 12 }}>
                    <TextField type="color" size="small" fullWidth label="Custom Color" value={current.customColorHex || '#2563eb'} onChange={(e) => updateGarment(current.id, { customColorHex: e.target.value })} />
                  </Grid>
                )}
                <Grid size={{ xs: 6 }}>
                  <TextField
                    select size="small" fullWidth label="Stains / Marks" value={current.stains}
                    slotProps={{ select: { multiple: true, renderValue: (v: unknown) => (v as string[]).join(', ') } }}
                    onChange={(e) => {
                      const v = e.target.value as unknown as string | string[];
                      updateGarment(current.id, { stains: typeof v === 'string' ? v.split(',') : v });
                    }}
                  >
                    {GARMENT_STAIN_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    select size="small" fullWidth label="Damages" value={current.damages}
                    slotProps={{ select: { multiple: true, renderValue: (v: unknown) => (v as string[]).join(', ') } }}
                    onChange={(e) => {
                      const v = e.target.value as unknown as string | string[];
                      updateGarment(current.id, { damages: typeof v === 'string' ? v.split(',') : v });
                    }}
                  >
                    {GARMENT_DAMAGE_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth label="Fabric Type" value={current.fabricType ?? ''} onChange={(e) => updateGarment(current.id, { fabricType: e.target.value })}>
                    {GARMENT_FABRIC_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth label="Processing Stage" value={current.processingStage} onChange={(e) => updateGarment(current.id, { processingStage: e.target.value as GarmentProcessingStage })}>
                    {PROCESSING_STAGES.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField select size="small" fullWidth label="Finish / Packing" value={current.finishPacking ?? 'Standard Fold'} onChange={(e) => updateGarment(current.id, { finishPacking: e.target.value })}>
                    {GARMENT_PACKING_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField size="small" fullWidth label="Brand / Make" value={current.brand ?? ''} onChange={(e) => updateGarment(current.id, { brand: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField size="small" fullWidth label="Size / Measure" value={current.sizeMeasure ?? ''} onChange={(e) => updateGarment(current.id, { sizeMeasure: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField type="number" size="small" fullWidth label={`Extra Charge (${currencySymbol})`} value={current.extraCharge ?? 0} onChange={(e) => updateGarment(current.id, { extraCharge: Math.max(0, Number(e.target.value) || 0) })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <TextField size="small" fullWidth label="Assigned Handler" value={current.assignedHandler ?? ''} onChange={(e) => updateGarment(current.id, { assignedHandler: e.target.value })} />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <FormControlLabel
                    control={<Checkbox size="small" checked={Boolean(current.qcPassed)} onChange={(e) => updateGarment(current.id, { qcPassed: e.target.checked })} />}
                    label={<Typography variant="caption">QC Passed</Typography>}
                  />
                </Grid>
                <Grid size={{ xs: 6, sm: 4 }}>
                  <FormControlLabel
                    control={<Checkbox size="small" checked={Boolean(current.customerAcknowledgedRisks)} onChange={(e) => updateGarment(current.id, { customerAcknowledgedRisks: e.target.checked })} />}
                    label={<Typography variant="caption">Customer Acknowledged Risks</Typography>}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 12 }}>
                  <TextField size="small" fullWidth label="Garment Notes" multiline maxRows={2} value={current.notes ?? ''} onChange={(e) => updateGarment(current.id, { notes: e.target.value })} />
                </Grid>
              </Grid>
              <Stack spacing={1} sx={{ alignItems: 'center' }}>
                <QrCodePreview
                  title={`Garment QR · ${current.tagCode}`}
                  subtitle={`${current.name} · ${current.serviceName}`}
                  value={currentQr}
                  size={96}
                />
              </Stack>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
            <Button onClick={() => setOpenId(null)} sx={{ textTransform: 'none' }}>Close</Button>
            <Button
              variant="outlined"
              startIcon={<SaveIcon />}
              onClick={() => {
                if (!isGarmentMandatoryComplete(current)) {
                  setToast(current.name + ' - Please fill: ' + [!current.color && 'Color', !current.condition && 'Condition', !current.treatmentAction && 'Treatment'].filter(Boolean).join(', '));
                  return;
                }
                handleSaveChanges(false);
                setToast(current.name + ' saved');
                setOpenId(null);
              }}
              sx={{ textTransform: 'none' }}
            >
              Save
            </Button>
            <Button
              variant="contained"
              disabled={!isGarmentMandatoryComplete(current)}
              onClick={() => {
                handleSaveChanges(false);
                setToast(current.name + ' saved');
                setOpenId(garments.find((g) => g.id !== current.id && !isGarmentMandatoryComplete(g))?.id ?? null);
              }}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              Save & Next
            </Button>
          </DialogActions>
        </Dialog>
      )}

      {/* TAB 4: PAYMENTS & BILLING */}
      {activeTab === 2 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.2fr 1fr' }, gap: 2, alignItems: 'stretch', minHeight: 'max(100%, 270px)' }}>
          <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ px: 1.5, py: 0.75, bgcolor: '#f1f5f9' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Bill Summary</Typography>
            </Box>
            <Stack spacing={0.5} sx={{ p: 1.5, flex: 1, justifyContent: 'space-between' }}>
              {[
                ['Subtotal', formatMoney(order.subtotal, currencySymbol)],
                ['Discount', '- ' + formatMoney(order.off, currencySymbol)],
                ['Extra treatments', '+ ' + formatMoney(extraTreatmentsTotal, currencySymbol)],
              ].map(([label, value]) => (
                <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body1" color="text.secondary" sx={{ fontSize: '0.96rem' }}>{label}</Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '0.96rem' }}>{value}</Typography>
                </Box>
              ))}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="body1" color="text.secondary" sx={{ fontSize: '0.96rem' }}>GST</Typography>
                  <TextField select size="small" value={gstPercent} onChange={(e) => setGstPercent(Number(e.target.value))} sx={{ width: 90 }}>
                    {[0, 5, 12, 18].map((v) => (<MenuItem key={v} value={v}>{v}%</MenuItem>))}
                  </TextField>
                </Stack>
                <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '0.96rem' }}>+ {formatMoney(gstAmount, currencySymbol)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 0.75, borderTop: '1px dashed #cbd5e1' }}>
                <Typography variant="h6" sx={{ fontWeight: 800, fontSize: '1.125rem' }}>Total</Typography>
                <Typography variant="h6" sx={{ fontWeight: 800, fontSize: '1.125rem' }}>{formatMoney(computedTotal, currencySymbol)}</Typography>
              </Box>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 1.5, pt: 1.5 }}>
              <Typography variant="body2">{payment === 'Paid' ? 'Payment Received' : 'Balance Due'}</Typography>
              <Typography variant="h6" sx={{ fontWeight: 800 }} color={payment === 'Paid' ? 'success.main' : 'error.main'}>{formatMoney(computedTotal, currencySymbol)}</Typography>
            </Box>
            <Stack spacing={1} sx={{ p: 1.5, flex: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>PAYMENT METHOD</Typography>
              <ToggleButtonGroup exclusive fullWidth size="small" color="primary" value={method} onChange={(_, v) => v && setMethod(v)}>
                {(['Cash', 'UPI', 'Card'] as const).map((m) => (
                  <ToggleButton key={m} value={m} sx={{ fontWeight: 700, textTransform: 'none', py: 2 }}>{m}</ToggleButton>
                ))}
              </ToggleButtonGroup>
              <Button
                fullWidth
                size="medium"
                color={payment === 'Paid' ? 'inherit' : 'success'}
                variant={payment === 'Paid' ? 'outlined' : 'contained'}
                onClick={() => setPayment(payment === 'Paid' ? 'Unpaid' : 'Paid')}
                sx={{ textTransform: 'none', fontWeight: 800, borderRadius: 2, py: 1.5, mt: 'auto !important' }}
              >
                {payment === 'Paid' ? 'Undo Paid' : 'Mark as Paid'}
              </Button>
            </Stack>
          </Paper>
        </Box>
      )}

      {/* TAB 5: CUSTOMER MESSAGES */}
      {activeTab === 3 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, alignItems: 'stretch', minHeight: 'max(100%, 270px)' }}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
            <Stack spacing={1}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Message Customer</Typography>
                <ToggleButtonGroup exclusive size="small" value={msgChannel} onChange={(_, v) => v && setMsgChannel(v)}>
                  <ToggleButton value="WhatsApp" sx={{ textTransform: 'none', py: 0.25 }}>WhatsApp</ToggleButton>
                  <ToggleButton value="SMS" sx={{ textTransform: 'none', py: 0.25 }}>SMS</ToggleButton>
                </ToggleButtonGroup>
              </Stack>
              <TextField size="small" multiline maxRows={2} fullWidth value={msgDraft} onChange={(e) => setMsgDraft(e.target.value)} />
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="contained" startIcon={<SendIcon />} onClick={handleSendMessage} sx={{ textTransform: 'none', fontWeight: 700 }}>Send</Button>
                <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => navigator.clipboard?.writeText(msgDraft)} sx={{ textTransform: 'none' }}>Copy</Button>
              </Stack>
              <Box component="details">
                <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem', color: 'primary.main' }}>Sent messages ({messageLog.length})</Box>
                <Stack spacing={0.5} sx={{ mt: 0.5, maxHeight: 110, overflowY: 'auto' }}>
                  {messageLog.map((m) => (
                    <Typography key={m.id} variant="caption" color="text.secondary">{m.at} - {m.channel}: {m.text}</Typography>
                  ))}
                </Stack>
              </Box>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, display: 'flex', flexDirection: 'column' }}>
            <Stack spacing={1}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Staff Notes</Typography>
              <TextField label="Assigned Driver" size="small" fullWidth value={assignedDriver} onChange={(e) => setAssignedDriver(e.target.value)} />
              <TextField label="Notes" size="small" fullWidth multiline maxRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Box component="details">
                <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem', color: 'primary.main' }}>History ({historyLog.length})</Box>
                <Stack spacing={0.5} sx={{ mt: 0.5, maxHeight: 110, overflowY: 'auto' }}>
                  {historyLog.map((h, i) => (
                    <Typography key={i} variant="caption" color="text.secondary">{h}</Typography>
                  ))}
                </Stack>
              </Box>
            </Stack>
          </Paper>
        </Box>
      )}

      </Box>

      <Portal><Snackbar
        sx={{ zIndex: 2000 }}
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={() => setToast('')}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert severity={toast.endsWith(' saved') ? 'success' : 'warning'} variant="filled" onClose={() => setToast('')}>
          {toast}
        </Alert>
      </Snackbar></Portal>

      {/* Footer matching Reference Image 1 */}
      <Divider sx={{ my: 1.5 }} />
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        
        <Button
          variant={qrAnchor ? 'contained' : 'outlined'}
          startIcon={<QrCode2Icon />}
          onClick={(e) => setQrAnchor(e.currentTarget)}
          sx={{ mr: 'auto', textTransform: 'none', fontWeight: 600 }}
        >
          {qrAnchor ? 'QR Open' : 'Show QR'}
        </Button>
        <Popover
          open={Boolean(qrAnchor)}
          anchorEl={qrAnchor}
          onClose={() => setQrAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        >
          <Box sx={{ p: 1.5 }}>
            <QrCodePreview
            title={`Order QR · ${order.id}`}
            subtitle={`${order.person.name} · ${garments.length} piece(s) · ${formatMoney(computedTotal, currencySymbol)}`}
            value={orderQrValue}
          />
          </Box>
        </Popover>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={onCancel} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={() => handleSaveChanges(false)}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Save Changes
          </Button>
        </Stack>
      </Box>
    </Box>
  );
};

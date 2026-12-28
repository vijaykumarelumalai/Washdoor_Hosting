import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Divider,
  FormControlLabel,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PrintIcon from '@mui/icons-material/Print';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import SaveIcon from '@mui/icons-material/Save';
import SendIcon from '@mui/icons-material/Send';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  ORDER_STATUSES,
  WORKFLOW_ORDER_STATUSES,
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

const TABS = [
  { id: 0, badge: '1', emoji: '📋', title: '1. Order Information', sub: 'Intake & Metadata' },
  { id: 1, badge: '2', emoji: '🏭', title: '2. Laundry Processing', sub: 'Factory & Tracking' },
  { id: 2, badge: '3', emoji: '🔄', title: '3. Order Status', sub: 'Progress & Milestones' },
  { id: 3, badge: '4', emoji: '💳', title: '4. Payments & Billing', sub: 'GST, Totals & Balance' },
  { id: 4, badge: '5', emoji: '💬', title: '5. Customer Messages', sub: 'WhatsApp & SMS Alerts' },
  { id: 5, badge: '6', emoji: '📜', title: '6. Notes & History', sub: 'Staff Notes & Audit Log' },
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

export const OrderLaundryWorkspace: React.FC<OrderLaundryWorkspaceProps> = ({
  order,
  currencySymbol,
  onSaveOrder,
  onCancel,
}) => {
  const [activeTab, setActiveTab] = useState(0);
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
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkColor, setBulkColor] = useState('');
  const [bulkCustomHex, setBulkCustomHex] = useState('#2563eb');
  const [bulkStains, setBulkStains] = useState<string[]>([]);
  const [bulkDamages, setBulkDamages] = useState<string[]>([]);
  const [bulkCondition, setBulkCondition] = useState('');
  const [bulkTreatment, setBulkTreatment] = useState('');
  const [bulkStage, setBulkStage] = useState<GarmentProcessingStage | ''>('');
  const [bulkNote, setBulkNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Messages tab state
  const [msgChannel, setMsgChannel] = useState<'WhatsApp' | 'SMS'>('WhatsApp');
  const [msgDraft, setMsgDraft] = useState('');

  useEffect(() => {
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
    setNotes(order.notes ?? '');
    setMessageLog(order.messageLog ?? []);
    setHistoryLog(order.history ?? []);
    if (initialGarments[0]) {
      setExpandedIds({ [initialGarments[0].id]: true });
    }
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
      setFeedback({ type: 'error', text: check.reason ?? 'Complete mandatory garment details first.' });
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

    onSaveOrder(order.id, {
      garments,
      status: nextStatus,
      statusHistory: nextStatusHistory,
      delivery: delivery || undefined,
      assignedDriver: assignedDriver.trim() || undefined,
      payment,
      method,
      gstPercent,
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
    <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {/* Six Tabs Header */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            sm: 'repeat(3, minmax(0, 1fr))',
            lg: 'repeat(6, minmax(0, 1fr))',
          },
          gap: 1,
          mb: 1.5,
          flexShrink: 0,
        }}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <Paper
              key={tab.id}
              variant="outlined"
              onClick={() => setActiveTab(tab.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab(tab.id);
                }
              }}
              sx={{
                p: 1.1,
                cursor: 'pointer',
                borderRadius: 2,
                borderColor: isActive ? 'primary.main' : 'divider',
                borderWidth: isActive ? 1.5 : 1,
                bgcolor: isActive ? '#f0f7ff' : 'background.paper',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                minWidth: 0,
              }}
            >
              <Box
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  bgcolor: isActive ? 'primary.main' : 'action.hover',
                  color: isActive ? '#ffffff' : 'text.secondary',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {tab.badge}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="caption"
                  fontWeight={700}
                  noWrap
                  sx={{
                    display: 'block',
                    color: isActive ? 'primary.main' : 'text.primary',
                  }}
                >
                  {tab.emoji} {tab.title}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ display: 'block', fontSize: '0.68rem' }}
                >
                  {tab.sub}
                </Typography>
              </Box>
            </Paper>
          );
        })}
      </Box>

      {feedback && (
        <Alert severity={feedback.type} onClose={() => setFeedback(null)} sx={{ mb: 1.5, flexShrink: 0 }}>
          {feedback.text}
        </Alert>
      )}

      {/* Scrollable Tab Content Area */}
      <Box
        sx={{
          height: { xs: '54vh', md: '56vh' },
          minHeight: 320,
          maxHeight: 540,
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
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              📋 Order Summary & Intake Metadata
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Order ID"
                  value={order.id}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Created Timestamp"
                  value={order.time}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Current Status"
                  value={status}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Garment Pieces Count"
                  value={`${garments.length} Piece${garments.length === 1 ? '' : 's'} in Order`}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Order Intake Type"
                  value={customerType}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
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

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              👤 Customer Information Snapshot
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Customer Name"
                  value={order.person.name}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Mobile Number"
                  value={order.person.phone || 'Walk-in'}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Delivery Address"
                  value={addressText}
                  size="small"
                  fullWidth
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
            </Grid>
          </Paper>

          <QrCodePreview
            title={`Order QR · ${order.id}`}
            subtitle={`${order.person.name} · ${garments.length} piece(s) · ${formatMoney(computedTotal, currencySymbol)}`}
            value={orderQrValue}
          />
        </Stack>
      )}

      {/* TAB 2: LAUNDRY PROCESSING */}
      {activeTab === 1 && (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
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

          {entryMode === 'bulk' ? (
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
              {garments.map((g, idx) => {
                const isExpanded = Boolean(expandedIds[g.id]);
                const complete = isGarmentMandatoryComplete(g);
                const garmentQr = `WASHDOOR|GARMENT|${order.id}|${g.tagCode}|${g.name}`;
                return (
                  <Paper key={g.id} variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    <Box
                      onClick={() =>
                        setExpandedIds((prev) => ({ ...prev, [g.id]: !prev[g.id] }))
                      }
                      sx={{
                        p: 1.5,
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 1.5,
                        bgcolor: '#f8fafc',
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="subtitle2" fontWeight={700}>
                            {g.name} – Piece {idx + 1}
                          </Typography>
                          <Chip label={g.tagCode} size="small" variant="outlined" />
                          <Chip
                            label={g.processingStage}
                            size="small"
                            color="info"
                            variant="outlined"
                          />
                          <Chip
                            label={complete ? 'Complete' : 'Mandatory Pending'}
                            size="small"
                            color={complete ? 'success' : 'warning'}
                          />
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          Service: {g.serviceName}
                          {g.color ? ` · Color: ${g.color === 'Custom' ? g.customColorHex : g.color}` : ''}
                          {g.stains.length > 0 ? ` · Stains: ${g.stains.join(', ')}` : ''}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<PrintIcon fontSize="small" />}
                          onClick={(e) => {
                            e.stopPropagation();
                            printQrLabels([
                              {
                                title: `${g.tagCode} · ${g.name}`,
                                subtitle: `${order.id} · ${g.serviceName}`,
                                value: garmentQr,
                              },
                            ]);
                          }}
                          sx={{ textTransform: 'none' }}
                        >
                          Print QR
                        </Button>
                        {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                      </Stack>
                    </Box>

                    <Collapse in={isExpanded}>
                      <Box sx={{ p: 2 }}>
                        <Stack spacing={2}>
                          {/* Quick Color, Stain & Damage Chips */}
                          <Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary">
                              COLOR * (Select or pick custom)
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                              {GARMENT_COLOR_PRESETS.map((c) => (
                                <Chip
                                  key={c.name}
                                  size="small"
                                  label={c.name}
                                  clickable
                                  onClick={() => updateGarment(g.id, { color: c.name })}
                                  color={g.color === c.name ? 'primary' : 'default'}
                                  variant={g.color === c.name ? 'filled' : 'outlined'}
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
                              <Stack direction="row" spacing={0.5} alignItems="center">
                                <input
                                  type="color"
                                  value={g.customColorHex || '#2563eb'}
                                  onChange={(e) =>
                                    updateGarment(g.id, {
                                      color: 'Custom',
                                      customColorHex: e.target.value,
                                    })
                                  }
                                  aria-label="Custom color picker"
                                  style={{ width: 26, height: 26, border: 'none', cursor: 'pointer' }}
                                />
                                <Typography variant="caption">
                                  {g.color === 'Custom' ? g.customColorHex : 'Custom'}
                                </Typography>
                              </Stack>
                            </Box>
                          </Box>

                          <Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary">
                              STAINS / MARKS
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                              {GARMENT_STAIN_OPTIONS.map((stain) => (
                                <Chip
                                  key={stain}
                                  size="small"
                                  label={stain}
                                  clickable
                                  color={g.stains.includes(stain) ? 'primary' : 'default'}
                                  variant={g.stains.includes(stain) ? 'filled' : 'outlined'}
                                  onClick={() =>
                                    updateGarment(g.id, { stains: toggleChip(g.stains, stain) })
                                  }
                                />
                              ))}
                            </Box>
                          </Box>

                          <Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary">
                              PRE-EXISTING DAMAGES
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                              {GARMENT_DAMAGE_OPTIONS.map((dmg) => (
                                <Chip
                                  key={dmg}
                                  size="small"
                                  label={dmg}
                                  clickable
                                  color={g.damages.includes(dmg) ? 'warning' : 'default'}
                                  variant={g.damages.includes(dmg) ? 'filled' : 'outlined'}
                                  onClick={() =>
                                    updateGarment(g.id, { damages: toggleChip(g.damages, dmg) })
                                  }
                                />
                              ))}
                            </Box>
                          </Box>

                          <Grid container spacing={1.5}>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                select
                                label="Fabric Type"
                                size="small"
                                fullWidth
                                value={g.fabricType ?? ''}
                                onChange={(e) => updateGarment(g.id, { fabricType: e.target.value })}
                              >
                                <MenuItem value="">Select fabric</MenuItem>
                                {GARMENT_FABRIC_OPTIONS.map((f) => (
                                  <MenuItem key={f} value={f}>
                                    {f}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                select
                                label="Condition *"
                                size="small"
                                fullWidth
                                value={g.condition}
                                onChange={(e) => updateGarment(g.id, { condition: e.target.value })}
                              >
                                {GARMENT_CONDITION_OPTIONS.map((c) => (
                                  <MenuItem key={c} value={c}>
                                    {c}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                select
                                label="Treatment Action *"
                                size="small"
                                fullWidth
                                value={g.treatmentAction}
                                onChange={(e) =>
                                  updateGarment(g.id, { treatmentAction: e.target.value })
                                }
                              >
                                {GARMENT_TREATMENT_OPTIONS.map((t) => (
                                  <MenuItem key={t} value={t}>
                                    {t}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                select
                                label="Processing Stage"
                                size="small"
                                fullWidth
                                value={g.processingStage}
                                onChange={(e) =>
                                  updateGarment(g.id, {
                                    processingStage: e.target.value as GarmentProcessingStage,
                                  })
                                }
                              >
                                {PROCESSING_STAGES.map((st) => (
                                  <MenuItem key={st} value={st}>
                                    {st}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                label="Brand / Make"
                                size="small"
                                fullWidth
                                value={g.brand ?? ''}
                                onChange={(e) => updateGarment(g.id, { brand: e.target.value })}
                                placeholder="e.g. Van Heusen"
                              />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                select
                                label="Finish / Packing"
                                size="small"
                                fullWidth
                                value={g.finishPacking ?? 'Standard Fold'}
                                onChange={(e) =>
                                  updateGarment(g.id, { finishPacking: e.target.value })
                                }
                              >
                                {GARMENT_PACKING_OPTIONS.map((p) => (
                                  <MenuItem key={p} value={p}>
                                    {p}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                label="Size / Measure"
                                size="small"
                                fullWidth
                                value={g.sizeMeasure ?? ''}
                                onChange={(e) =>
                                  updateGarment(g.id, { sizeMeasure: e.target.value })
                                }
                                placeholder="e.g. M / 40"
                              />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 3 }}>
                              <TextField
                                label={`Extra Charge (${currencySymbol})`}
                                type="number"
                                size="small"
                                fullWidth
                                value={g.extraCharge ?? 0}
                                onChange={(e) =>
                                  updateGarment(g.id, {
                                    extraCharge: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                              />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 4 }}>
                              <TextField
                                label="Assigned Handler"
                                size="small"
                                fullWidth
                                value={g.assignedHandler ?? ''}
                                onChange={(e) =>
                                  updateGarment(g.id, { assignedHandler: e.target.value })
                                }
                                placeholder="QC / Pressing staff"
                              />
                            </Grid>
                            <Grid size={{ xs: 12, sm: 8 }}>
                              <Stack direction="row" spacing={2} alignItems="center" sx={{ height: '100%' }}>
                                <FormControlLabel
                                  control={
                                    <Checkbox
                                      size="small"
                                      checked={Boolean(g.qcPassed)}
                                      onChange={(e) =>
                                        updateGarment(g.id, { qcPassed: e.target.checked })
                                      }
                                    />
                                  }
                                  label={<Typography variant="caption">QC Passed</Typography>}
                                />
                                <FormControlLabel
                                  control={
                                    <Checkbox
                                      size="small"
                                      checked={Boolean(g.customerAcknowledgedRisks)}
                                      onChange={(e) =>
                                        updateGarment(g.id, {
                                          customerAcknowledgedRisks: e.target.checked,
                                        })
                                      }
                                    />
                                  }
                                  label={
                                    <Typography variant="caption">
                                      Customer Acknowledged Risks
                                    </Typography>
                                  }
                                />
                              </Stack>
                            </Grid>
                          </Grid>

                          <TextField
                            label="Garment Notes"
                            size="small"
                            fullWidth
                            multiline
                            minRows={2}
                            value={g.notes ?? ''}
                            onChange={(e) => updateGarment(g.id, { notes: e.target.value })}
                            placeholder="Special handling or customer instructions..."
                          />

                          <QrCodePreview
                            title={`Garment QR · ${g.tagCode}`}
                            subtitle={`${g.name} · ${g.serviceName}`}
                            value={garmentQr}
                            size={96}
                          />
                        </Stack>
                      </Box>
                    </Collapse>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Stack>
      )}

      {/* TAB 3: ORDER STATUS */}
      {activeTab === 2 && (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              🔄 Order Progress & Milestones
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
              {WORKFLOW_ORDER_STATUSES.map((st, idx) => {
                const currentIdx = WORKFLOW_ORDER_STATUSES.indexOf(status);
                const done = currentIdx >= idx;
                const isCurrent = status === st;
                return (
                  <Chip
                    key={st}
                    label={`${idx + 1}. ${st}`}
                    color={isCurrent ? 'primary' : done ? 'success' : 'default'}
                    variant={isCurrent ? 'filled' : 'outlined'}
                    sx={{ fontWeight: isCurrent ? 700 : 500 }}
                  />
                );
              })}
            </Stack>

            {pendingCount > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {pendingCount} garment(s) still need mandatory details (Color, Condition,
                Treatment) before this order can move to <strong>Orders Processing</strong>.
              </Alert>
            )}

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {ORDER_STATUSES.map((st) => {
                const check = canTransitionToStatus(st, garments);
                return (
                  <Button
                    key={st}
                    size="small"
                    variant={status === st ? 'contained' : 'outlined'}
                    color={st === 'Cancelled' ? 'error' : 'primary'}
                    disabled={!check.allowed || status === st}
                    onClick={() => handleTransitionStatus(st)}
                    sx={{ textTransform: 'none', fontWeight: 600 }}
                  >
                    {st}
                  </Button>
                );
              })}
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Status History & Timestamps
            </Typography>
            <Stack spacing={1}>
              {statusHistory.map((entry, idx) => (
                <Paper key={idx} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="body2" fontWeight={700}>
                      {entry.status}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {entry.at}
                    </Typography>
                  </Stack>
                  {entry.note && (
                    <Typography variant="caption" color="text.secondary">
                      {entry.note}
                    </Typography>
                  )}
                </Paper>
              ))}
            </Stack>
          </Paper>
        </Stack>
      )}

      {/* TAB 4: PAYMENTS & BILLING */}
      {activeTab === 3 && (
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
            💳 Payments, GST & Balance
          </Typography>
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                select
                label="Payment Status"
                size="small"
                fullWidth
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
                label="Payment Method"
                size="small"
                fullWidth
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <MenuItem value="Cash">Cash</MenuItem>
                <MenuItem value="UPI">UPI</MenuItem>
                <MenuItem value="Card">Card</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                select
                label="GST (%)"
                size="small"
                fullWidth
                value={gstPercent}
                onChange={(e) => setGstPercent(Number(e.target.value))}
              >
                <MenuItem value={0}>0% (No GST)</MenuItem>
                <MenuItem value={5}>5%</MenuItem>
                <MenuItem value={12}>12%</MenuItem>
                <MenuItem value={18}>18%</MenuItem>
              </TextField>
            </Grid>
          </Grid>

          <Divider sx={{ mb: 1.5 }} />
          <Stack spacing={0.75}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                Order Subtotal
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                {formatMoney(order.subtotal, currencySymbol)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                Discount
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                −{formatMoney(order.off, currencySymbol)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                Extra Garment Treatments
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                +{formatMoney(extraTreatmentsTotal, currencySymbol)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                GST ({gstPercent}%)
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                +{formatMoney(gstAmount, currencySymbol)}
              </Typography>
            </Box>
            <Divider />
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Total Amount
              </Typography>
              <Typography variant="subtitle1" fontWeight={800} color="primary.main">
                {formatMoney(computedTotal, currencySymbol)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="body2" fontWeight={700}>
                Balance Due
              </Typography>
              <Typography
                variant="body2"
                fontWeight={700}
                color={payment === 'Paid' ? 'success.main' : 'error.main'}
              >
                {payment === 'Paid' ? formatMoney(0, currencySymbol) : formatMoney(computedTotal, currencySymbol)}
              </Typography>
            </Box>
          </Stack>
        </Paper>
      )}

      {/* TAB 5: CUSTOMER MESSAGES */}
      {activeTab === 4 && (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              💬 WhatsApp & SMS Alerts
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
              <Chip
                label="WhatsApp"
                clickable
                color={msgChannel === 'WhatsApp' ? 'success' : 'default'}
                variant={msgChannel === 'WhatsApp' ? 'filled' : 'outlined'}
                onClick={() => setMsgChannel('WhatsApp')}
              />
              <Chip
                label="SMS"
                clickable
                color={msgChannel === 'SMS' ? 'primary' : 'default'}
                variant={msgChannel === 'SMS' ? 'filled' : 'outlined'}
                onClick={() => setMsgChannel('SMS')}
              />
            </Stack>
            <TextField
              label={`Message to ${order.person.phone || order.person.name}`}
              multiline
              minRows={3}
              fullWidth
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              sx={{ mb: 1.5 }}
            />
            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                startIcon={<SendIcon />}
                onClick={handleSendMessage}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Send {msgChannel} Alert
              </Button>
              <Button
                variant="outlined"
                startIcon={<ContentCopyIcon />}
                onClick={() => navigator.clipboard?.writeText(msgDraft)}
                sx={{ textTransform: 'none' }}
              >
                Copy Text
              </Button>
            </Stack>
          </Paper>

          {messageLog.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                Sent Alerts Log
              </Typography>
              <Stack spacing={1}>
                {messageLog.map((m) => (
                  <Paper key={m.id} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Chip label={m.channel} size="small" />
                      <Typography variant="caption" color="text.secondary">
                        {m.at}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {m.text}
                    </Typography>
                  </Paper>
                ))}
              </Stack>
            </Paper>
          )}
        </Stack>
      )}

      {/* TAB 6: NOTES & HISTORY */}
      {activeTab === 5 && (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              📜 Staff Notes & Driver Assignment
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Assigned Driver"
                  size="small"
                  fullWidth
                  value={assignedDriver}
                  onChange={(e) => setAssignedDriver(e.target.value)}
                  placeholder="Driver name"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 8 }}>
                <TextField
                  label="Staff Notes"
                  size="small"
                  fullWidth
                  multiline
                  minRows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Internal staff or handling notes"
                />
              </Grid>
            </Grid>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Audit Log
            </Typography>
            {historyLog.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                No audit entries recorded yet.
              </Typography>
            ) : (
              <Stack spacing={0.75}>
                {historyLog.map((h, i) => (
                  <Typography key={i} variant="caption" color="text.secondary">
                    • {h}
                  </Typography>
                ))}
              </Stack>
            )}
          </Paper>
        </Stack>
      )}

      </Box>

      {/* Footer matching Reference Image 1 */}
      <Divider sx={{ my: 1.5 }} />
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            disabled={activeTab === 0}
            onClick={() => setActiveTab((t) => Math.max(0, t - 1))}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Previous Tab
          </Button>
          <Button
            variant="outlined"
            endIcon={<ArrowForwardIcon />}
            disabled={activeTab === TABS.length - 1}
            onClick={() => setActiveTab((t) => Math.min(TABS.length - 1, t + 1))}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Next Tab
          </Button>
        </Stack>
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

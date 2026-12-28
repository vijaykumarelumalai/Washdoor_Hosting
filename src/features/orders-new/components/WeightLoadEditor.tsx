import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RemoveIcon from '@mui/icons-material/Remove';
import { ItemPhoto } from './ItemPhoto';
import { QuantityStepper } from './QuantityStepper';
import type {
  PieceRateMap,
  PosCartLine,
  ServiceRateEntry,
  WeightRateTuple,
} from '../types/orderTypes';
import {
  calculateLineCost,
  calculateLinesTotal,
  FOLDPOS_ITEMS,
  FOLDPOS_SERVICES,
  formatMoney,
  quoteLoad,
  roundAmount,
} from '../utils/pricingCalculator';

export interface WeightLoadEditorProps {
  serviceIndex: number;
  rateBook: ServiceRateEntry[];
  editingLine: PosCartLine | null;
  currencySymbol: string;
  onAddLoad: (line: PosCartLine) => void;
  onCancelEdit: () => void;
  onAddCustomItem?: () => void;
}

export const WeightLoadEditor: React.FC<WeightLoadEditorProps> = ({
  serviceIndex,
  rateBook,
  editingLine,
  currencySymbol,
  onAddLoad,
  onCancelEdit,
  onAddCustomItem,
}) => {
  const [weightInput, setWeightInput] = useState<string>(editingLine?.w ?? '');
  const [mixed, setMixed] = useState<boolean>(editingLine?.mix ?? true);
  const [extraPieces, setExtraPieces] = useState<Record<number, number>>(
    editingLine?.extra ?? {}
  );
  const [showPieces, setShowPieces] = useState<boolean>(
    serviceIndex === 3 ||
      Boolean(editingLine?.detail?.includes('pieces recorded'))
  );

  const serviceRates = useMemo<WeightRateTuple>(() => {
    const entry = rateBook[serviceIndex];
    if (Array.isArray(entry)) {
      return [entry[0], entry[1], entry[2], entry[3] ?? entry[0]];
    }
    return [120, 3, 80, 120];
  }, [rateBook, serviceIndex]);

  const steamIronRates = useMemo<PieceRateMap>(() => {
    const entry = rateBook[0];
    if (entry && !Array.isArray(entry)) {
      return entry;
    }
    return {};
  }, [rateBook]);

  const [flatRate, thresholdKg, additionalRate, firstSlabRate] = serviceRates;
  const parsedWeight = Number(weightInput);
  const isWeightValid =
    weightInput.trim() !== '' &&
    Number.isFinite(parsedWeight) &&
    parsedWeight > 0 &&
    parsedWeight <= 10000 &&
    roundAmount(parsedWeight) === parsedWeight;

  const quote = useMemo(
    () =>
      quoteLoad(
        isWeightValid ? parsedWeight : 0,
        serviceRates,
        mixed,
        extraPieces,
        serviceIndex === 3,
        steamIronRates
      ),
    [
      extraPieces,
      isWeightValid,
      mixed,
      parsedWeight,
      serviceIndex,
      serviceRates,
      steamIronRates,
    ]
  );

  const detailSummary = useMemo(() => {
    const parts: string[] = [
      mixed ? 'Mixed' : 'Flat',
      ...quote.rows.map(
        (row) =>
          `${row.kg} kg × ${formatMoney(row.rate, currencySymbol)} = ${formatMoney(row.amount, currencySymbol)}`
      ),
      ...quote.plus.map(
        (item) =>
          `${item.qty} × ${item.name}` +
          (serviceIndex === 3
            ? ` @ ${formatMoney(item.price, currencySymbol)} = ${formatMoney(calculateLineCost(item), currencySymbol)}`
            : '')
      ),
    ];
    if (quote.count > 0 && serviceIndex !== 3) {
      parts.push(`${quote.count} pieces recorded`);
    }
    return parts.join(' · ');
  }, [currencySymbol, mixed, quote, serviceIndex]);

  const stepWeight = (by: number): void => {
    const next = Math.min(10000, Math.max(0, (Number(weightInput) || 0) + by));
    setWeightInput(next > 0 ? String(roundAmount(next)) : '');
  };

  const handleSubmit = (): void => {
    if (!isWeightValid || (serviceIndex === 3 && quote.count === 0)) return;
    onAddLoad({
      s: serviceIndex,
      w: weightInput,
      mix: mixed,
      extra: extraPieces,
      price: quote.price,
      qty: 1,
      name: `${FOLDPOS_SERVICES[serviceIndex]} · ${weightInput} kg`,
      detail: detailSummary,
    });
  };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, pb: 0, borderRadius: 2, height: { lg: 'calc(100vh - 155px)' }, minHeight: { lg: 505 }, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 2, flexWrap: 'wrap', gap: 1 }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="h6" fontWeight={700}>
            {FOLDPOS_SERVICES[serviceIndex]}
          </Typography>
          {editingLine ? (
            <Button size="small" onClick={onCancelEdit}>
              Cancel edit
            </Button>
          ) : (
            <Chip label="New load" size="small" color="primary" variant="outlined" />
          )}
          {onAddCustomItem && (
            <Button
              variant="contained"
              size="small"
              startIcon={<AddIcon />}
              onClick={onAddCustomItem}
              sx={{ px: 1.75, py: 0.45, borderRadius: '999px', fontSize: '0.8rem', fontWeight: 700, textTransform: 'none', flexShrink: 0 }}
            >
              Custom item
            </Button>
          )}
        </Stack>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mb: 2 }}>
        {[
          { isMixed: false, title: 'Flat rate', price: flatRate, desc: 'Same price for every kg' },
          { isMixed: true, title: 'Mixed rate', price: firstSlabRate, desc: `Up to ${thresholdKg} kg, then ${formatMoney(additionalRate, currencySymbol)}/kg` },
        ].map((option) => {
          const isSelected = mixed === option.isMixed;
          return (
            <Box component="button" type="button" key={option.title} aria-pressed={isSelected} onClick={() => setMixed(option.isMixed)}
              sx={{ px: 1.5, py: 0.75, textAlign: 'left', font: 'inherit', cursor: 'pointer', borderRadius: 3, border: '2px solid', borderColor: isSelected ? '#1d4ed8' : 'divider', bgcolor: isSelected ? 'action.selected' : 'background.paper', color: 'text.primary', transition: 'transform 0.15s ease', '&:hover': { transform: 'translateY(-2px)' } }}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography variant="subtitle2" fontWeight={800}>{option.title}</Typography>
                {isSelected && <CheckCircleIcon fontSize="small" />}
              </Stack>
              <Typography variant="body2" component="span" sx={{ fontWeight: 800 }}>{formatMoney(option.price, currencySymbol)}/kg</Typography>
              <Typography variant="caption" sx={{ display: 'block', opacity: 0.85 }}>{option.desc}</Typography>
            </Box>
          );
        })}
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="center" sx={{ p: '1px', border: '1px solid #94a3b8', borderRadius: '999px', flexShrink: 0, alignItems: 'center', gap: 0.5 }}>
          <IconButton size="small" aria-label="Less weight" onClick={() => stepWeight(-0.5)} disabled={!weightInput} sx={{ width: 26, height: 26 }}>
            <RemoveIcon sx={{ fontSize: 16 }} />
          </IconButton>
          <InputBase inputRef={(el: HTMLInputElement | null) => { if (el) el.style.cssText = 'border:0!important;outline:none!important;box-shadow:none!important;background:transparent!important;min-height:0!important;padding:0!important;margin:0!important;text-align:center;width:100%;height:32px!important;font-size:15px;font-weight:700'; }} type="number" placeholder="0.00" value={weightInput} onChange={(e) => setWeightInput(e.target.value)}
            inputProps={{ 'aria-label': 'Weight (kg)', min: 0.01, max: 10000, step: 0.01, style: { textAlign: 'center', fontSize: 15, fontWeight: 700 } }} sx={{ width: 56 }} />
          <Typography variant="body2" color="text.secondary" fontWeight={700}>kg</Typography>
          <IconButton size="small" aria-label="More weight" onClick={() => stepWeight(0.5)} sx={{ ml: 0.5, width: 26, height: 26, bgcolor: '#1d4ed8', color: '#ffffff', '&:hover': { bgcolor: '#1e40af' } }}>
            <AddIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Stack>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {[1, 2, 3, 4, 5, 8, 10].map((n) => (
            <Chip key={n} label={`${n} kg`} clickable color={weightInput === String(n) ? 'primary' : 'default'} variant={weightInput === String(n) ? 'filled' : 'outlined'} onClick={() => setWeightInput(String(n))} sx={{ fontWeight: 700 }} />
          ))}
        </Stack>
      </Stack>

      {weightInput !== '' && !isWeightValid && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Enter 0.01–10,000 kg with up to two decimal places.
        </Alert>
      )}

      <Paper
        variant="outlined"
        sx={{ p: 1.5, mb: 2, bgcolor: 'background.default', borderRadius: 1.5 }}
      >
        <Stack spacing={0.75}>
          {quote.rows.map((row, idx) => (
            <Stack
              key={idx}
              direction="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Typography variant="body2" color="text.secondary">
                {idx > 0 ? 'Additional weight' : mixed ? 'First slab' : 'Flat rate'} ·{' '}
                {row.kg} kg × {formatMoney(row.rate, currencySymbol)}
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                {formatMoney(row.amount, currencySymbol)}
              </Typography>
            </Stack>
          ))}
          <Divider />
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="body2" fontWeight={700}>
              {serviceIndex === 2 ? 'Wash & iron' : 'Washing'} subtotal
            </Typography>
            <Typography variant="body2" fontWeight={700}>
              {formatMoney(quote.base, currencySymbol)}
            </Typography>
          </Stack>
        </Stack>
      </Paper>

      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 1 }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="subtitle2" fontWeight={700}>
            {serviceIndex === 3 ? 'Extra ironing' : 'Items in this load'}
          </Typography>
          <Chip label={`${quote.count} pcs`} size="small" />
        </Stack>
        {serviceIndex === 3 ? (
          <Typography variant="subtitle2" fontWeight={700} color="primary.main">
            + {formatMoney(calculateLinesTotal(quote.plus), currencySymbol)}
          </Typography>
        ) : (
          <Button size="small" onClick={() => setShowPieces((prev) => !prev)}>
            {showPieces ? 'Hide items' : 'Record pieces'}
          </Button>
        )}
      </Stack>

      <Collapse in={showPieces}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          {serviceIndex === 3
            ? 'Choose the pieces to iron. Each piece adds its Steam Iron rate.'
            : 'Optional piece count for tracking. Only the weight is billed.'}
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 1, mb: 2 }}>
          {FOLDPOS_ITEMS.slice(0, 9).map((itemName, idx) => {
            const isPicked = (extraPieces[idx] ?? 0) > 0;
            return (
              <Paper key={itemName} variant="outlined" sx={{ p: 1, display: 'flex', alignItems: 'center', gap: 1, borderRadius: 3, borderColor: isPicked ? 'primary.main' : 'divider', bgcolor: isPicked ? 'action.selected' : 'background.paper' }}>
                <Box sx={{ width: 40, height: 40, borderRadius: 2, overflow: 'hidden', flexShrink: 0 }}>
                  <ItemPhoto itemIndex={idx} height={40} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap title={itemName} fontWeight={700}>{itemName}</Typography>
                  {serviceIndex === 3 && (
                    <Typography variant="caption" color="text.secondary">{formatMoney(steamIronRates[idx] ?? 0, currencySymbol)}</Typography>
                  )}
                </Box>
                <QuantityStepper value={extraPieces[idx] ?? 0} onChange={(nextQty) => setExtraPieces((prev) => ({ ...prev, [idx]: Math.max(0, nextQty) }))} />
              </Paper>
            );
          })}
        </Box>
      </Collapse>

      <Box sx={{ position: 'sticky', bottom: 0, zIndex: 3, bgcolor: 'background.paper', py: 1.5, mt: 'auto' }}>
      <Button
        variant="contained"
        fullWidth
        size="large"
        sx={{ py: 1.5, borderRadius: '999px', fontWeight: 800, textTransform: 'none' }}
        disabled={!isWeightValid || (serviceIndex === 3 && quote.count === 0)}
        onClick={handleSubmit}
      >
        {editingLine ? 'Update load' : 'Add to order'} ·{' '}
        {formatMoney(quote.price, currencySymbol)}
      </Button>
      </Box>
    </Paper>
  );
};

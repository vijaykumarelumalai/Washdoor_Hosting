import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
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
}

export const WeightLoadEditor: React.FC<WeightLoadEditorProps> = ({
  serviceIndex,
  rateBook,
  editingLine,
  currencySymbol,
  onAddLoad,
  onCancelEdit,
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
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 1.5, flexShrink: 0 }}
      >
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
      </Stack>

      <Box
        sx={{
          flex: { xs: 'none', lg: 1 },
          minHeight: 0,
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

      <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
        {[
          {
            isMixed: false,
            title: 'Flat rate',
            desc: `${formatMoney(flatRate, currencySymbol)} per kg`,
          },
          {
            isMixed: true,
            title: 'Mixed rate',
            desc: `${formatMoney(firstSlabRate, currencySymbol)}/kg up to ${thresholdKg} kg, then ${formatMoney(additionalRate, currencySymbol)}/kg`,
          },
        ].map((option) => {
          const isSelected = mixed === option.isMixed;
          return (
            <Grid size={{ xs: 12, sm: 6 }} key={option.title}>
              <Paper
                variant="outlined"
                onClick={() => setMixed(option.isMixed)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setMixed(option.isMixed);
                  }
                }}
                sx={{
                  p: 1.5,
                  cursor: 'pointer',
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  borderWidth: isSelected ? 2 : 1,
                  bgcolor: isSelected ? 'action.selected' : 'background.paper',
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1}>
                  {isSelected && <CheckCircleIcon color="primary" fontSize="small" />}
                  <Typography variant="subtitle2" fontWeight={700}>
                    {option.title}
                  </Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {option.desc}
                </Typography>
              </Paper>
            </Grid>
          );
        })}
      </Grid>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ sm: 'center' }}
        sx={{ mb: 1.5 }}
      >
        <TextField
          label="Weight (kg)"
          type="number"
          size="small"
          placeholder="0.00"
          value={weightInput}
          onChange={(e) => setWeightInput(e.target.value)}
          slotProps={{
            htmlInput: { min: 0.01, max: 10000, step: 0.01 },
          }}
          sx={{ width: { xs: '100%', sm: 180 } }}
        />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip
              key={n}
              label={`${n} kg`}
              clickable
              color={weightInput === String(n) ? 'primary' : 'default'}
              variant={weightInput === String(n) ? 'filled' : 'outlined'}
              onClick={() => setWeightInput(String(n))}
            />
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
        <Grid container spacing={1} sx={{ mb: 2 }}>
          {FOLDPOS_ITEMS.slice(0, 9).map((itemName, idx) => (
            <Grid size={{ xs: 12, sm: 6, md: 4 }} key={itemName}>
              <Paper
                variant="outlined"
                sx={{
                  p: 1,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Box>
                  <Typography variant="body2" fontWeight={500}>
                    {itemName}
                  </Typography>
                  {serviceIndex === 3 && (
                    <Typography variant="caption" color="text.secondary">
                      {formatMoney(steamIronRates[idx] ?? 0, currencySymbol)}
                    </Typography>
                  )}
                </Box>
                <QuantityStepper
                  value={extraPieces[idx] ?? 0}
                  onChange={(nextQty) =>
                    setExtraPieces((prev) => ({
                      ...prev,
                      [idx]: Math.max(0, nextQty),
                    }))
                  }
                />
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Collapse>

      </Box>

      <Box sx={{ flexShrink: 0 }}>
        <Button
          variant="contained"
          fullWidth
          size="large"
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

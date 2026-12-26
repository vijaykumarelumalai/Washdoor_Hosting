import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import ScaleIcon from '@mui/icons-material/Scale';
import { ItemPhoto } from './ItemPhoto';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PieceRateMap, ServiceRateEntry, WeightRateTuple } from '../types/orderTypes';
import {
  FOLDPOS_ITEMS,
  FOLDPOS_SERVICES,
  getServiceTitle,
  isWeightBasedService,
  roundAmount,
} from '../utils/pricingCalculator';

const WEIGHT_RATE_LABELS = [
  'Flat ₹ per kg',
  'Mixed threshold (kg)',
  'Additional ₹ per kg',
  'First slab ₹ per kg',
] as const;

export interface ServiceRatesScreenProps {
  store: OrdersNewStore;
  currencySymbol: string;
}

export const ServiceRatesScreen: React.FC<ServiceRatesScreenProps> = ({
  store,
  currencySymbol,
}) => {
  const [serviceIndex, setServiceIndex] = useState<number>(store.selectedService);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const entry = store.rateBook[serviceIndex];
    const nextDraft: Record<string, string> = {};
    if (Array.isArray(entry)) {
      entry.forEach((val, idx) => {
        nextDraft[String(idx)] = String(val);
      });
    } else if (entry) {
      Object.entries(entry).forEach(([k, val]) => {
        nextDraft[k] = String(val);
      });
    }
    setDraftValues(nextDraft);
    setError('');
    setSavedNotice(false);
  }, [serviceIndex, store.rateBook]);

  const handleSave = (e: React.FormEvent): void => {
    e.preventDefault();
    const keys = Object.keys(draftValues);
    for (const key of keys) {
      const parsed = Number(draftValues[key]);
      if (!Number.isFinite(parsed) || parsed < 0.01 || parsed > 99999) {
        setError('All rates must be between 0.01 and 99,999.');
        return;
      }
    }

    const nextRates: ServiceRateEntry[] = store.rateBook.map((entry, idx) => {
      if (idx !== serviceIndex) return entry;
      if (isWeightBasedService(idx) && Array.isArray(entry)) {
        const tuple: WeightRateTuple = [
          roundAmount(Number(draftValues['0'])),
          roundAmount(Number(draftValues['1'])),
          roundAmount(Number(draftValues['2'])),
          roundAmount(Number(draftValues['3'])),
        ];
        return tuple;
      }
      const map: PieceRateMap = {};
      Object.keys(draftValues).forEach((k) => {
        map[Number(k)] = roundAmount(Number(draftValues[k]));
      });
      return map;
    });

    store.saveRates(nextRates);
    setError('');
    setSavedNotice(true);
  };

  return (
    <Box sx={{ width: '100%' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          mb: 2.5,
          width: '100%',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
        }}
      >
        <Box>
          <Typography variant="h5" fontWeight={700} color="text.primary">
            Service Rates
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure per-piece, per-pair, and slab-based kg rates for each service
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<RestartAltIcon />}
          onClick={() => {
            store.resetRates();
            setSavedNotice(false);
          }}
          sx={{ borderRadius: 2, fontWeight: 600, flexShrink: 0 }}
        >
          Reset Defaults
        </Button>
      </Stack>

      <Paper
        elevation={0}
        sx={{
          width: '100%',
          p: { xs: 2, sm: 3 },
          borderRadius: 3,
          bgcolor: '#ffffff',
          boxShadow: '0 4px 20px rgba(25, 118, 210, 0.06)',
        }}
      >
        <Box component="form" onSubmit={handleSave}>
          <Stack spacing={3}>
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: '#f5f9ff',
              }}
            >
              <Grid container spacing={2} alignItems="center">
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    select
                    label="Select Service"
                    fullWidth
                    value={serviceIndex}
                    onChange={(e) => setServiceIndex(Number(e.target.value))}
                    slotProps={{
                      inputLabel: { shrink: true },
                    }}
                    sx={{
                      bgcolor: '#ffffff',
                      borderRadius: 1.5,
                    }}
                  >
                    {FOLDPOS_SERVICES.map((_, idx) => (
                      <MenuItem key={idx} value={idx}>
                        {getServiceTitle(idx)}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="body2" color="text.secondary" fontWeight={500}>
                    Changes apply to new items added to orders. Combined ironing automatically
                    uses Steam Iron per-piece rates.
                  </Typography>
                </Grid>
              </Grid>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}
            {savedNotice && (
              <Alert severity="success">
                Rates updated for {getServiceTitle(serviceIndex)}.
              </Alert>
            )}

            <Grid container spacing={2.25}>
              {Object.keys(draftValues).map((key) => {
                const idx = Number(key);
                const isWeight = isWeightBasedService(serviceIndex);
                const label = isWeight
                  ? WEIGHT_RATE_LABELS[idx] ?? `Rate ${idx}`
                  : `${FOLDPOS_ITEMS[idx] ?? `Item ${idx}`} (${currencySymbol})`;

                return (
                  <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={key}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Box
                        sx={{
                          width: 44,
                          height: 44,
                          borderRadius: 2,
                          overflow: 'hidden',
                          bgcolor: '#f0f7ff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {isWeight ? (
                          <ScaleIcon sx={{ color: '#1976D2' }} />
                        ) : (
                          <ItemPhoto sheet="base" itemIndex={idx} height={44} />
                        )}
                      </Box>
                      <TextField
                        label={label}
                        type="number"
                        required
                        fullWidth
                        value={draftValues[key] ?? ''}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        slotProps={{
                          inputLabel: { shrink: true },
                          input: {
                            startAdornment:
                              isWeight && idx === 1 ? undefined : (
                                <InputAdornment position="start">
                                  <Typography variant="body2" fontWeight={700} color="text.secondary">
                                    {currencySymbol}
                                  </Typography>
                                </InputAdornment>
                              ),
                          },
                          htmlInput: { min: 0.01, max: 99999, step: 0.01 },
                        }}
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: 2,
                          },
                          '& .MuiInputBase-input': {
                            fontWeight: 600,
                          },
                        }}
                      />
                    </Stack>
                  </Grid>
                );
              })}
            </Grid>

            <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
              <Button
                type="submit"
                variant="contained"
                size="large"
                startIcon={<SaveIcon />}
                sx={{
                  bgcolor: '#1976D2',
                  borderRadius: 2,
                  px: 3,
                  fontWeight: 700,
                }}
              >
                Save Rates
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Paper>
    </Box>
  );
};

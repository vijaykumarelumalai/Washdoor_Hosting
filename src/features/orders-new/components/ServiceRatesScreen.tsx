import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, InputBase, Paper, Stack, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import ScaleIcon from '@mui/icons-material/Scale';
import { ItemPhoto } from './ItemPhoto';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PieceRateMap, ServiceRateEntry, WeightRateTuple } from '../types/orderTypes';
import {
  FOLDPOS_ITEMS, FOLDPOS_SERVICES, getServiceTitle, isWeightBasedService, roundAmount,
} from '../utils/pricingCalculator';

export interface ServiceRatesScreenProps {
  store: OrdersNewStore;
  currencySymbol: string;
}

const toDraft = (entry: ServiceRateEntry | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(entry ?? {}).map(([k, v]) => [k, String(v)]));

export const ServiceRatesScreen: React.FC<ServiceRatesScreenProps> = ({ store, currencySymbol }) => {
  const [serviceIndex, setServiceIndex] = useState<number>(store.selectedService);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(toDraft(store.rateBook[serviceIndex]));
    setError('');
  }, [serviceIndex, store.rateBook]);

  const original = toDraft(store.rateBook[serviceIndex]);
  const changed = Object.keys(draft).filter((k) => Number(draft[k]) !== Number(original[k]));
  const isWeight = isWeightBasedService(serviceIndex);
  const services = FOLDPOS_SERVICES.map((_, i) => i);
  const pieceServices = services.filter((i) => !isWeightBasedService(i));
  const weightServices = services.filter((i) => isWeightBasedService(i));

  const weightLabels = [
    `Flat ${currencySymbol} per kg`,
    'Mixed threshold (kg)',
    `Additional ${currencySymbol} per kg`,
    `First slab ${currencySymbol} per kg`,
  ];
  const nameOf = (key: string): string =>
    isWeight ? weightLabels[Number(key)] ?? `Rate ${key}` : FOLDPOS_ITEMS[Number(key)] ?? `Item ${key}`;

  const pick = (index: number | undefined): void => {
    if (index === undefined || index === serviceIndex) return;
    if (changed.length > 0 && !window.confirm('Unsaved changes will be lost. Continue?')) return;
    setSearch('');
    setSaved(false);
    setDraft(toDraft(store.rateBook[index])); setServiceIndex(index);
  };

  const setRate = (key: string, value: string): void => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const step = (key: string, by: number): void =>
    setRate(key, String(roundAmount(Math.max(0.01, Math.min(99999, (Number(draft[key]) || 0) + by)))));

  const scaleAll = (factor: number): void => {
    setSaved(false);
    setDraft((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [
          k,
          isWeight && k === '1' ? v : String(roundAmount(Math.min(99999, Number(v) * factor))),
        ])
      )
    );
  };

  const handleSave = (e: React.FormEvent): void => {
    e.preventDefault();
    const bad = Object.keys(draft).find((k) => {
      const n = Number(draft[k]);
      return !Number.isFinite(n) || n < 0.01 || n > 99999;
    });
    if (bad !== undefined) {
      setError(`${nameOf(bad)}: enter a rate between 0.01 and 99,999.`);
      return;
    }
    const nextRates: ServiceRateEntry[] = store.rateBook.map((entry, idx) => {
      if (idx !== serviceIndex) return entry;
      if (isWeight && Array.isArray(entry)) {
        return [0, 1, 2, 3].map((i) => roundAmount(Number(draft[String(i)]))) as WeightRateTuple;
      }
      const map: PieceRateMap = {};
      Object.keys(draft).forEach((k) => {
        map[Number(k)] = roundAmount(Number(draft[k]));
      });
      return map;
    });
    store.saveRates(nextRates);
    setSaved(true);
  };

  const keys = Object.keys(draft).filter((k) => nameOf(k).toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (isWeight ? [0, 1, 3, 2].indexOf(Number(a)) - [0, 1, 3, 2].indexOf(Number(b)) : 0));

  return (
    <Box component="form" onSubmit={handleSave} noValidate sx={{ '& *:focus-visible': { outline: '2px solid #1976D2' } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={3} sx={{ alignItems: 'center' }}>
          <Typography variant="h5" fontWeight={700}>Service Rates</Typography>
        <Tabs
          value={isWeight ? 1 : 0}
          onChange={(_, v: number) => pick(v === 1 ? weightServices[0] : pieceServices[0])}
          sx={{ minHeight: 40 }}
        >
          <Tab label="Per piece" disabled={pieceServices.length === 0} />
          <Tab label="Per kg" disabled={weightServices.length === 0} />
        </Tabs>
        </Stack>
        <Button
          startIcon={<RestartAltIcon />}
          onClick={() => {
            if (window.confirm('Reset all rates to default?')) {
              store.resetRates();
              setSaved(false);
            }
          }}
        >
          Reset Defaults
        </Button>
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 3, p: 2 }}>
        

        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
          {(isWeight ? weightServices : pieceServices).map((i) => (
            <Chip
              key={i}
              label={getServiceTitle(i)}
              color="primary"
              variant={i === serviceIndex ? 'filled' : 'outlined'}
              onClick={() => pick(i)}
              sx={{ fontWeight: 700 }}
            />
          ))}
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          {!isWeight && (
            <TextField size="small" placeholder="Search item" value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" onClick={() => scaleAll(0.95)}>All -5%</Button>
            <Button size="small" variant="outlined" onClick={() => scaleAll(1.05)}>All +5%</Button>
          </Stack>
        </Stack>

        </Box>

        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        {saved && <Alert severity="success" sx={{ mb: 1.5 }}>Rates saved for {getServiceTitle(serviceIndex)}.</Alert>}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: isWeight
              ? { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }
              : 'repeat(auto-fill, minmax(156px, 1fr))',
            gap: isWeight ? 1.5 : 1,
            p: 1,
            maxHeight: isWeight ? 'none' : 'calc(100vh - 330px)',
            minHeight: isWeight ? 0 : 280,
            overflowY: isWeight ? 'visible' : 'auto',
            alignContent: 'start',
            scrollbarWidth: 'thin',
            scrollbarColor: '#90a4c0 #eef2f7',
          }}
        >
          {keys.map((key) => {
            const isChanged = changed.includes(key);
            return (
              <Paper
                key={`${serviceIndex}-${key}`}
                variant="outlined"
                sx={{
                  overflow: 'hidden',
                  position: 'relative',
                  borderRadius: 2.5,
                  borderColor: isChanged ? 'primary.main' : 'divider',
                  borderWidth: isChanged ? 2 : 1,
                  bgcolor: isChanged ? '#eef4ff' : 'background.paper',
                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  },
                }}
              >
                {isChanged && (
                  <Chip label="Edited" size="small" color="primary" sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1, fontWeight: 700 }} />
                )}
                {isWeight ? (
                  <Stack direction="row" spacing={1.25} sx={{ p: 1.5, pb: 0.5, minHeight: 68, alignItems: 'center' }}>
                    <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: Number(key) === 0 ? '#dcfce7' : '#e0ecff', color: Number(key) === 0 ? '#15803d' : '#1d4ed8' }}>
                      <ScaleIcon fontSize="small" />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="caption" sx={{ display: 'block', lineHeight: 1.3, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.4, color: Number(key) === 0 ? '#15803d' : '#1d4ed8' }}>
                        {Number(key) === 0 ? 'Flat rate' : 'Mixed rate'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.35 }}>
                        {['Same price for every kg', 'First slab ends at this kg', 'Price per kg after first slab', 'Price per kg inside first slab'][Number(key)]}
                      </Typography>
                    </Box>
                  </Stack>
                ) : (
                  <Box sx={{ pt: 1, px: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ItemPhoto itemIndex={Number(key)} height={72} />
                  </Box>
                )}
                <Box sx={{ p: isWeight ? 1.5 : 1 }}>
                  <Typography variant="subtitle2" noWrap title={nameOf(key)} sx={{ fontWeight: 700, mb: 0.75, textAlign: isWeight ? 'left' : 'center', fontSize: isWeight ? undefined : '0.82rem' }}>
                    {nameOf(key)}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'stretch', height: isWeight ? 40 : 34, border: '1px solid #bfd3f2', borderRadius: '999px', overflow: 'hidden', bgcolor: '#fff' }}>
                    <Box component="button" type="button" aria-label="Decrease" onClick={() => step(key, -1)}
                      sx={{ width: isWeight ? 44 : 34, flexShrink: 0, border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#eef4ff', color: '#1976D2', '&:hover': { bgcolor: '#1976D2', color: '#fff' } }}>
                      <RemoveIcon fontSize="small" />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {!(isWeight && key === '1') && (
                        <Typography component="span" color="primary.main" sx={{ fontWeight: 800, lineHeight: 1, mr: 0.35, fontSize: isWeight ? undefined : '0.82rem' }}>{currencySymbol}</Typography>
                      )}
                      <InputBase inputRef={(el: HTMLInputElement | null) => { if (el) el.style.cssText = `border:0!important;outline:none!important;box-shadow:none!important;background:transparent!important;min-height:0!important;padding:0!important;margin:0!important;text-align:center;width:${isWeight ? 70 : 48}px!important;height:26px!important;color:#1976D2;font-size:${isWeight ? 16 : 14}px;font-weight:800`; }}
                        type="text"
                        value={draft[key] ?? ''}
                        onChange={(e) => setRate(key, e.target.value.replace(/[^0-9.]/g, ''))}
                        inputProps={{ 'aria-label': nameOf(key), inputMode: 'decimal' }}
                        sx={{
                          '&&&&& input.MuiInputBase-input': {
                            width: `${isWeight ? 70 : 48}px !important`, minWidth: '0 !important', height: '26px !important', minHeight: '0 !important',
                            padding: '0 !important', margin: '0 !important', border: '0 !important', borderRadius: '0 !important',
                            outline: 'none !important', boxShadow: 'none !important', background: 'transparent !important',
                            color: '#1976D2 !important', WebkitTextFillColor: '#1976D2', textAlign: 'center',
                            fontSize: `${isWeight ? 16 : 14}px !important`, fontWeight: 800, lineHeight: '26px !important',
                          },
                        }}
                      />
                    </Box>
                    <Box component="button" type="button" aria-label="Increase" onClick={() => step(key, 1)}
                      sx={{ width: isWeight ? 44 : 34, flexShrink: 0, border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#1976D2', color: '#fff', '&:hover': { bgcolor: '#1565C0' } }}>
                      <AddIcon fontSize="small" />
                    </Box>
                  </Box>
                </Box>
              </Paper>
            );
          })}
        </Box>

        {isWeight && (
          <Box sx={{ mx: 1, mt: 1.5, p: 2, borderRadius: 2.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25, color: '#1e293b' }}>What the customer pays (Preview)</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '110px repeat(6, minmax(70px, 1fr))', rowGap: 1, alignItems: 'center', textAlign: 'center' }}>
              {['Weight', 'Flat rate', 'Mixed rate'].map((label, row) => (
                <React.Fragment key={label}>
                  <Typography variant="body2" sx={{ fontWeight: 700, textAlign: 'left', color: row === 0 ? 'text.secondary' : '#1e293b' }}>{label}</Typography>
                  {[1, 2, 3, 5, 8, 10].map((kg) => {
                    const limit = Number(draft['1']) || 0;
                    const mixedTotal = Math.min(kg, limit) * (Number(draft['3']) || 0) + Math.max(0, kg - limit) * (Number(draft['2']) || 0);
                    return (
                      <Typography key={kg} variant={row === 0 ? 'body2' : 'body1'} sx={{ fontWeight: 700, color: row === 0 ? 'text.secondary' : row === 1 ? '#15803d' : '#1d4ed8' }}>
                        {row === 0 ? `${kg} kg` : `${currencySymbol}${roundAmount(row === 1 ? kg * (Number(draft['0']) || 0) : mixedTotal)}`}
                      </Typography>
                    );
                  })}
                </React.Fragment>
              ))}
            </Box>
          </Box>
        )}

        <Stack
          direction="row"
          justifyContent="flex-end"
          alignItems="center"
          spacing={1.5}
          sx={{ position: 'sticky', bottom: 0, bgcolor: '#fff', pt: 1.5, mt: 1.5, borderTop: '1px solid #e3e8ef' }}
        >
          {changed.length > 0 && (
            <>
              <Typography variant="body2" color="primary" fontWeight={700}>{changed.length} unsaved</Typography>
              <Button onClick={() => setDraft(original)}>Discard</Button>
            </>
          )}
          <Button type="submit" variant="contained" startIcon={<SaveIcon />} disabled={changed.length === 0}>
            Save Rates
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
};
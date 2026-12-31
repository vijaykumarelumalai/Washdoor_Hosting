import React, { useState } from 'react';
import { Box, Button, Card, CardContent, CardHeader, Divider, FormControlLabel, Grid, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import { InventoryConfirmDialog } from '../components/InventoryConfirmDialog';
import { useInventory } from '../services/inventoryStore';
import type { InventoryTab, ValuationMethod } from '../types/inventory.types';
import { exportToCsv, exportToExcel } from '../utils/inventoryExport';

export const SettingsPage: React.FC<{ onNavigate: (tab: InventoryTab) => void }> = ({ onNavigate }) => {
  const { settings, items, permissions, updateSettings, resetDemoData, notify } = useInventory();
  const [resetOpen, setResetOpen] = useState(false);

  const [form, setForm] = useState({
    itemCodePrefix: settings.itemCodePrefix, defaultUnitsText: settings.defaultUnits.join(', '),
    valuationMethod: settings.valuationMethod as ValuationMethod, requireApprovals: settings.requireApprovals,
    reorderAlertsEnabled: settings.reorderAlertsEnabled, nearExpiryDays: settings.nearExpiryDays,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const units = form.defaultUnitsText.split(',').map((u) => u.trim()).filter(Boolean);
    updateSettings({
      itemCodePrefix: form.itemCodePrefix || 'INV', defaultUnits: units.length > 0 ? units : ['pcs'],
      valuationMethod: form.valuationMethod, requireApprovals: form.requireApprovals,
      reorderAlertsEnabled: form.reorderAlertsEnabled, nearExpiryDays: Math.max(1, form.nearExpiryDays),
      storageMode: settings.storageMode,
    });
  };

  const handleExportAll = (format: 'csv' | 'xlsx') => {
    const cols = [
      { key: 'sku', label: 'SKU' }, { key: 'name', label: 'Item Name' }, { key: 'category', label: 'Category' },
      { key: 'branch', label: 'Branch' }, { key: 'stock', label: 'Stock' }, { key: 'unit', label: 'Unit' },
      { key: 'purchasePrice', label: 'Purchase Price' }, { key: 'status', label: 'Status' },
    ];
    if (format === 'csv') exportToCsv('washdoor-inventory-backup', cols, items as unknown as Record<string, unknown>[]);
    else exportToExcel('washdoor-inventory-backup', 'Inventory', cols, items as unknown as Record<string, unknown>[]);
    notify(`Exported inventory data as ${format.toUpperCase()}`);
  };

  return (
    <Box>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px' }}>
            <CardHeader title="System Configuration" subheader="Configure SKU prefixes, measurement units, valuation methods, and approval rules" titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }} />
            <Divider />
            <CardContent>
              <form onSubmit={handleSave}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}><TextField label="Item Code Prefix" fullWidth size="small" disabled={!permissions.canManageSettings} value={form.itemCodePrefix} onChange={(e) => setForm({ ...form, itemCodePrefix: e.target.value })} /></Grid>
                  <Grid size={{ xs: 12, sm: 6 }}><TextField select label="Stock Valuation Method" fullWidth size="small" disabled={!permissions.canManageSettings} value={form.valuationMethod} onChange={(e) => setForm({ ...form, valuationMethod: e.target.value as ValuationMethod })}><MenuItem value="Weighted Average">Weighted Average</MenuItem><MenuItem value="FIFO">FIFO (First In, First Out)</MenuItem><MenuItem value="Standard Cost">Standard Cost</MenuItem></TextField></Grid>
                  <Grid size={{ xs: 12, sm: 8 }}><TextField label="Units of Measurement (comma separated)" fullWidth size="small" disabled={!permissions.canManageSettings} value={form.defaultUnitsText} onChange={(e) => setForm({ ...form, defaultUnitsText: e.target.value })} /></Grid>
                  <Grid size={{ xs: 12, sm: 4 }}><TextField type="number" label="Near-Expiry Threshold (Days)" fullWidth size="small" disabled={!permissions.canManageSettings} value={form.nearExpiryDays} onChange={(e) => setForm({ ...form, nearExpiryDays: Number(e.target.value) })} /></Grid>
                  <Grid size={{ xs: 12, sm: 6 }}><FormControlLabel control={<Switch checked={form.requireApprovals} onChange={(e) => setForm({ ...form, requireApprovals: e.target.checked })} disabled={!permissions.canManageSettings} />} label="Require approval for POs & Transfers" /></Grid>
                  <Grid size={{ xs: 12, sm: 6 }}><FormControlLabel control={<Switch checked={form.reorderAlertsEnabled} onChange={(e) => setForm({ ...form, reorderAlertsEnabled: e.target.checked })} disabled={!permissions.canManageSettings} />} label="Enable automatic reorder reminders" /></Grid>
                </Grid>
                <Stack direction="row" spacing={1.5} sx={{ mt: 3 }}>
                  <Button type="submit" variant="contained" startIcon={<SaveIcon />} disabled={!permissions.canManageSettings}>Save Settings</Button>
                  <Button variant="outlined" startIcon={<CategoryOutlinedIcon />} onClick={() => onNavigate('categories')}>Manage Categories</Button>
                </Stack>
              </form>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card variant="outlined" sx={{ borderRadius: '14px' }}>
            <CardHeader title="Data Management & Export" titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }} />
            <Divider />
            <CardContent>
              <Stack spacing={1.5}>
                <Typography variant="body2" color="text.secondary">Storage Mode: <strong>{settings.storageMode}</strong></Typography>
                <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportAll('csv')} fullWidth>Export Inventory (CSV)</Button>
                <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportAll('xlsx')} fullWidth>Export Inventory (Excel .xlsx)</Button>
                <Divider sx={{ my: 0.5 }} />
                <Button variant="outlined" color="warning" startIcon={<RestartAltIcon />} onClick={() => setResetOpen(true)} fullWidth>Clear Session Data</Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      <InventoryConfirmDialog
        open={resetOpen} title="Clear Session Data" message="Clear all inventory items, purchases, movements, transfers, audits, and reset settings?"
        confirmLabel="Clear Data" confirmColor="warning" onCancel={() => setResetOpen(false)}
        onConfirm={() => { resetDemoData(); setResetOpen(false); }}
      />
    </Box>
  );
};

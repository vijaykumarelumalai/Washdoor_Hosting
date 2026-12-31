import React, { useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, CardHeader, Divider, Stack, Tab, Tabs, Typography } from '@mui/material';
import HighlightOffOutlinedIcon from '@mui/icons-material/HighlightOffOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryTab } from '../types/inventory.types';

export const AlertsPage: React.FC<{ onNavigate: (tab: InventoryTab) => void }> = ({ onNavigate }) => {
  const { alerts } = useInventory();
  const [filterType, setFilterType] = useState('All');
  const filtered = useMemo(() => (filterType === 'All' ? alerts : alerts.filter((a) => a.type === filterType)), [alerts, filterType]);

  const getIcon = (sev: 'error' | 'warning' | 'info') => {
    if (sev === 'error') return <HighlightOffOutlinedIcon fontSize="small" color="error" />;
    if (sev === 'warning') return <WarningAmberIcon fontSize="small" color="warning" />;
    return <InfoOutlinedIcon fontSize="small" color="info" />;
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: '14px' }}>
      <CardHeader title={`Active Notifications (${filtered.length})`} avatar={<NotificationsNoneIcon color="primary" />} titleTypographyProps={{ variant: 'subtitle1', fontWeight: 700 }} />
      <Tabs value={filterType} onChange={(_, v) => setFilterType(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        {['All', 'Out of Stock', 'Low Stock', 'Reorder Reminder', 'Purchase Order', 'Stock Transfer', 'Expiry Alert', 'Stock Discrepancy'].map((t) => <Tab key={t} value={t} label={t} />)}
      </Tabs>
      <Divider />
      <CardContent sx={{ p: 0 }}>
        {filtered.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>No active alerts for the selected filter.</Typography>
        ) : (
          filtered.map((alert, idx) => (
            <Box key={alert.id} sx={{ px: 2.5, py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, borderBottom: idx < filtered.length - 1 ? '1px solid' : 'none', borderColor: 'divider', flexWrap: 'wrap' }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{ width: 34, height: 34, borderRadius: 2, bgcolor: 'action.hover', display: 'grid', placeItems: 'center', flexShrink: 0 }}>{getIcon(alert.severity)}</Box>
                <Box><Typography variant="body2" fontWeight={700}>{alert.title}</Typography><Typography variant="caption" color="text.secondary">{alert.type} · {alert.detail}</Typography></Box>
              </Stack>
              <Stack direction="row" spacing={1.25} alignItems="center">
                <InventoryStatusBadge status={alert.statusLabel} />
                <Button size="small" variant="outlined" onClick={() => onNavigate(alert.targetTab)}>Open</Button>
              </Stack>
            </Box>
          ))
        )}
      </CardContent>
    </Card>
  );
};

import React, { useMemo, useState } from 'react';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import { InventoryDataTable, type InvTableColumn } from '../components/InventoryDataTable';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { ActivityLog } from '../types/inventory.types';

const MODULES = ['All', 'Stock Management', 'Purchase Management', 'Branch Inventory', 'Consumption', 'Stock Audit', 'Batch & Expiry', 'Items', 'Settings'];

export const ActivityHistoryPage: React.FC = () => {
  const { activityLogs, selectedBranch } = useInventory();
  const [tab, setTab] = useState('All');

  const filtered = useMemo(
    () => activityLogs.filter((log) => (!selectedBranch || log.branch === selectedBranch || log.branch === 'All Branches') && (tab === 'All' || log.module === tab)),
    [activityLogs, selectedBranch, tab]
  );

  const columns: InvTableColumn<ActivityLog & Record<string, unknown>>[] = [
    { id: 'id', label: 'Log ID', render: (r) => r.id },
    { id: 'timestamp', label: 'Timestamp', render: (r) => r.timestamp },
    { id: 'user', label: 'User', render: (r) => (<Box><Typography variant="body2" fontWeight={600}>{r.user}</Typography><Typography variant="caption" color="text.secondary">{r.role}</Typography></Box>) },
    { id: 'module', label: 'Module', render: (r) => <InventoryStatusBadge status={r.module} /> },
    { id: 'action', label: 'Action', render: (r) => <strong>{r.action}</strong> },
    { id: 'details', label: 'Details', render: (r) => r.details },
    { id: 'branch', label: 'Branch', render: (r) => r.branch },
  ];

  return (
    <Box>
      <InventoryDataTable
        rows={filtered as (ActivityLog & Record<string, unknown>)[]} columns={columns} getRowId={(r) => r.id} exportFileName="washdoor-inventory-activity"
        tabs={<Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{MODULES.map((m) => <Tab key={m} value={m} label={m} />)}</Tabs>}
      />
    </Box>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import ClearIcon from '@mui/icons-material/Clear';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Badge, Box, Button, Chip, IconButton, InputAdornment, MenuItem, Select, Stack, TextField, ThemeProvider, Typography, createTheme } from '@mui/material';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import HistoryIcon from '@mui/icons-material/History';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import RefreshIcon from '@mui/icons-material/Refresh';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import SearchIcon from '@mui/icons-material/Search';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import StoreOutlinedIcon from '@mui/icons-material/StoreOutlined';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import '../staff-management/attendance/attendance.css';
import '../staff-management/staff.css';
import { ActivityHistoryPage } from './pages/ActivityHistoryPage';
import { AlertsPage } from './pages/AlertsPage';
import { BatchExpiryPage } from './pages/BatchExpiryPage';
import { BranchInventoryPage } from './pages/BranchInventoryPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ConsumptionPage } from './pages/ConsumptionPage';
import { InventoryDashboardPage } from './pages/InventoryDashboardPage';
import { ItemsPage } from './pages/ItemsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ReorderingPage } from './pages/ReorderingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SearchFiltersPage } from './pages/SearchFiltersPage';
import { SettingsPage } from './pages/SettingsPage';
import { StockAuditPage } from './pages/StockAuditPage';
import { StockManagementPage } from './pages/StockManagementPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { InventoryProvider, useInventory } from './services/inventoryStore';
import type { InventoryTab } from './types/inventory.types';

const INV_TAB_KEY = 'washdoor_inventory_active_tab';
const INV_SIDE_KEY = 'washdoor_inventory_side_collapsed';

const TAB_META: Record<InventoryTab, { label: string; desc: string; icon: React.ReactNode }> = {
  dashboard: { label: 'Dashboard', desc: 'Unified inventory overview, branch valuation, reordering & expiry alerts, and recent stock movements.', icon: <DashboardOutlinedIcon sx={{ fontSize: 17 }} /> },
  items: { label: 'Items & Products', desc: 'Manage laundry inventory SKUs, pricing, min/max/reorder thresholds, and active status.', icon: <Inventory2OutlinedIcon sx={{ fontSize: 17 }} /> },
  categories: { label: 'Categories', desc: 'Organize detergents, softeners, stain removers, packaging, accessories, and spare parts.', icon: <CategoryOutlinedIcon sx={{ fontSize: 17 }} /> },
  stock: { label: 'Stock Management', desc: 'Record opening balances, stock inward, outward, adjustments, damaged, expired, and returns.', icon: <SwapHorizIcon sx={{ fontSize: 17 }} /> },
  purchases: { label: 'Purchases', desc: 'Manage purchase requests, PO approvals, partial/full goods receipt, invoices, and returns.', icon: <ShoppingCartOutlinedIcon sx={{ fontSize: 17 }} /> },
  suppliers: { label: 'Suppliers', desc: 'Manage vendor contacts, GSTIN, payment terms, outstanding balances, and purchase history.', icon: <GroupOutlinedIcon sx={{ fontSize: 17 }} /> },
  branches: { label: 'Branch Inventory', desc: 'Track branch stock valuation and manage inter-branch stock transfers.', icon: <StoreOutlinedIcon sx={{ fontSize: 17 }} /> },
  consumption: { label: 'Usage & Consumption', desc: 'Record daily material usage by department, employee, and order with cost calculation.', icon: <LocalShippingOutlinedIcon sx={{ fontSize: 17 }} /> },
  reordering: { label: 'Reordering', desc: 'Automatic reorder suggestions for items at or below their configured reorder level.', icon: <RefreshIcon sx={{ fontSize: 17 }} /> },
  audits: { label: 'Stock Audit', desc: 'Physical stock counts, system stock comparison, discrepancy tracking, and adjustment approvals.', icon: <FactCheckOutlinedIcon sx={{ fontSize: 17 }} /> },
  batches: { label: 'Batch & Expiry', desc: 'Track batch numbers, manufacturing/expiry dates, near-expiry stock, and expired write-offs.', icon: <ScheduleOutlinedIcon sx={{ fontSize: 17 }} /> },
  reports: { label: 'Reports', desc: 'Generate, filter, and export 11 operational, valuation, purchase, and audit reports.', icon: <AssessmentOutlinedIcon sx={{ fontSize: 17 }} /> },
  search: { label: 'Search & Filters', desc: 'Multi-criteria search across item names, SKUs, categories, suppliers, branches, and dates.', icon: <SearchIcon sx={{ fontSize: 17 }} /> },
  alerts: { label: 'Alerts', desc: 'Real-time notifications for low stock, out-of-stock, PO approvals, transfers, expiry, and audits.', icon: <NotificationsNoneIcon sx={{ fontSize: 17 }} /> },
  activity: { label: 'Activity History', desc: 'Complete audit trail of stock movements, purchases, transfers, consumption, and user actions.', icon: <HistoryIcon sx={{ fontSize: 17 }} /> },
  settings: { label: 'Settings', desc: 'Configure SKU prefixes, measurement units, valuation method, approvals, and data exports.', icon: <SettingsOutlinedIcon sx={{ fontSize: 17 }} /> },
};

const NAV_GROUPS: Array<{ label: string; keys: InventoryTab[] }> = [
  { label: 'Overview', keys: ['dashboard', 'items', 'categories'] },
  { label: 'Operations', keys: ['stock', 'purchases', 'suppliers', 'branches', 'consumption', 'reordering', 'audits', 'batches'] },
  { label: 'Insights & Admin', keys: ['reports', 'search', 'alerts', 'activity', 'settings'] },
];

const InventoryShell: React.FC = () => {
  const {
    branches, categories, selectedBranch, setSelectedBranch,
    globalSearch, setGlobalSearch, globalCategory, setGlobalCategory, resetGlobalFilters,
    currentUser, allUsers, switchUserRole, alerts,
  } = useInventory();

  const [tab, setTab] = useState<InventoryTab>(() => {
    try {
      const saved = localStorage.getItem(INV_TAB_KEY) as InventoryTab | null;
      return saved && TAB_META[saved] ? saved : 'dashboard';
    } catch {
      return 'dashboard';
    }
  });

  const [isSideCollapsed, setIsSideCollapsed] = useState(() => {
    try { return localStorage.getItem(INV_SIDE_KEY) === 'true'; } catch { return false; }
  });

  useEffect(() => { try { localStorage.setItem(INV_TAB_KEY, tab); } catch { /* ignore */ } }, [tab]);
  useEffect(() => { try { localStorage.setItem(INV_SIDE_KEY, String(isSideCollapsed)); } catch { /* ignore */ } }, [isSideCollapsed]);

  const activeMeta = TAB_META[tab];
  const showGlobalSearch = tab !== 'settings' && tab !== 'search';
  const showGlobalCategory = ['dashboard', 'items', 'categories', 'stock', 'branches', 'reordering', 'batches', 'alerts'].includes(tab);

  const renderPage = () => {
    switch (tab) {
      case 'dashboard': return <InventoryDashboardPage onNavigate={setTab} />;
      case 'items': return <ItemsPage />;
      case 'categories': return <CategoriesPage />;
      case 'stock': return <StockManagementPage />;
      case 'purchases': return <PurchasesPage />;
      case 'suppliers': return <SuppliersPage />;
      case 'branches': return <BranchInventoryPage />;
      case 'consumption': return <ConsumptionPage />;
      case 'reordering': return <ReorderingPage onNavigate={setTab} />;
      case 'audits': return <StockAuditPage />;
      case 'batches': return <BatchExpiryPage />;
      case 'reports': return <ReportsPage />;
      case 'search': return <SearchFiltersPage />;
      case 'alerts': return <AlertsPage onNavigate={setTab} />;
      case 'activity': return <ActivityHistoryPage />;
      case 'settings': return <SettingsPage onNavigate={setTab} />;
      default: return <InventoryDashboardPage onNavigate={setTab} />;
    }
  };

  return (
    <div className={`att staff-root${isSideCollapsed ? ' is-side-collapsed' : ''}`}>
      <aside className="att-side no-print" aria-label="Inventory Management">
        <div className="att-side-head">
          {!isSideCollapsed && (
            <div className="att-side-brand">
              <span className="att-side-badge"><Inventory2OutlinedIcon sx={{ fontSize: 20 }} /></span>
              <div className="att-side-meta"><strong>Inventory</strong></div>
            </div>
          )}
          <button
            type="button"
            className="att-side-toggle"
            onClick={() => setIsSideCollapsed((c) => !c)}
            title={isSideCollapsed ? 'Expand Inventory Panel' : 'Collapse Inventory Panel'}
            aria-label={isSideCollapsed ? 'Expand Inventory Panel' : 'Collapse Inventory Panel'}
            aria-expanded={!isSideCollapsed}
          >
            {isSideCollapsed ? <KeyboardDoubleArrowRightIcon sx={{ fontSize: 16 }} /> : <KeyboardDoubleArrowLeftIcon sx={{ fontSize: 16 }} />}
          </button>
        </div>

        <nav className="att-nav" aria-label="Inventory sections">
          {NAV_GROUPS.map((g) => (
            <div key={g.label} className="grp">
              <p>{g.label}</p>
              {g.keys.map((k) => {
                const meta = TAB_META[k];
                return (
                  <button
                    key={k}
                    type="button"
                    className={tab === k ? 'on' : ''}
                    onClick={(e) => {
                      setTab(k);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                    }}
                    title={isSideCollapsed ? meta.label : undefined}
                    aria-label={meta.label}
                    aria-current={tab === k ? 'page' : undefined}
                  >
                    <span className="att-nav-lbl">
                      {k === 'alerts' && alerts.length > 0 ? (
                        <Badge badgeContent={alerts.length} color="warning" variant="dot">
                          {meta.icon}
                        </Badge>
                      ) : (
                        meta.icon
                      )}
                      <span>{meta.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <main className="att-main">
        <header className="att-head">
          <div>
            <h2>{activeMeta.label}</h2>
            <p>{activeMeta.desc}</p>
          </div>
          <span className="att-head-date">
            <CalendarTodayOutlinedIcon sx={{ fontSize: 14 }} />
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        </header>

        <div className="staff-filter-bar" style={{ marginBottom: 16 }}>
          <div className="staff-filter-top">
            <div className="staff-filter-controls">
              {showGlobalSearch && (
                <div className="att-fld grow">
                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.4 }}>
                    Search
                  </Typography>
                  <TextField
                    size="small"
                    fullWidth
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Search items, SKU, PO, supplier..."
                    sx={{ bgcolor: 'background.paper' }}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                          </InputAdornment>
                        ),
                        endAdornment: globalSearch ? (
                          <InputAdornment position="end">
                            <IconButton size="small" onClick={() => setGlobalSearch('')} aria-label="Clear search">
                              <ClearIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </InputAdornment>
                        ) : null,
                      },
                    }}
                  />
                </div>
              )}

              <div className="att-fld">
                <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.4 }}>
                  Branch
                </Typography>
                <Select
                  size="small"
                  fullWidth
                  value={selectedBranch}
                  displayEmpty
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  disabled={Boolean(currentUser.assignedBranch)}
                  sx={{ bgcolor: 'background.paper' }}
                >
                  <MenuItem value="">All branches</MenuItem>
                  {branches.map((b) => (
                    <MenuItem key={b.id} value={b.name}>
                      {b.name}
                    </MenuItem>
                  ))}
                </Select>
              </div>

              {showGlobalCategory && (
                <div className="att-fld">
                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.4 }}>
                    Category
                  </Typography>
                  <Select
                    size="small"
                    fullWidth
                    value={globalCategory}
                    displayEmpty
                    onChange={(e) => setGlobalCategory(e.target.value)}
                    sx={{ bgcolor: 'background.paper' }}
                  >
                    <MenuItem value="">All categories</MenuItem>
                    {categories.map((c) => (
                      <MenuItem key={c.id} value={c.name}>
                        {c.name}
                      </MenuItem>
                    ))}
                  </Select>
                </div>
              )}

              <div className="att-fld">
                <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.4 }}>
                  Profile
                </Typography>
                <Select
                  size="small"
                  fullWidth
                  value={currentUser.id}
                  onChange={(e) => switchUserRole(e.target.value)}
                  sx={{ bgcolor: 'background.paper' }}
                >
                  {allUsers.map((u) => (
                    <MenuItem key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </MenuItem>
                  ))}
                </Select>
              </div>
            </div>

            <Stack direction="row" spacing={1} alignItems="center" sx={{ pb: 0.25 }}>
              {(globalSearch || globalCategory || (selectedBranch && !currentUser.assignedBranch)) && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<RestartAltIcon sx={{ fontSize: 16 }} />}
                  onClick={resetGlobalFilters}
                >
                  Reset
                </Button>
              )}
              <Chip
                label={`${alerts.length} Active Alerts`}
                color={alerts.length > 0 ? 'warning' : 'default'}
                size="small"
                onClick={() => setTab('alerts')}
                sx={{ fontWeight: 600, cursor: 'pointer', height: 32 }}
              />
            </Stack>
          </div>
        </div>

        {renderPage()}
      </main>
    </div>
  );
};

export interface InventoryManagementPageProps {
  currencySymbol?: string;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const InventoryManagementPage: React.FC<InventoryManagementPageProps> = ({ currencySymbol = '₹', showToast }) => {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    const sync = () => {
      setMode(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  const muiTheme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          primary: { main: mode === 'dark' ? '#3b82f6' : '#2563eb' },
          background: {
            default: mode === 'dark' ? '#0f172a' : '#f5f7fb',
            paper: mode === 'dark' ? '#1e293b' : '#ffffff',
          },
          divider: mode === 'dark' ? '#334155' : '#e2e8f0',
        },
        shape: { borderRadius: 8 },
        typography: {
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          fontSize: 13.5,
          h5: { fontSize: '22px', fontWeight: 700, letterSpacing: '-0.015em', lineHeight: 1.2 },
          subtitle1: { fontSize: '15px', fontWeight: 700, letterSpacing: '-0.01em' },
          body2: { fontSize: '13.5px' },
          caption: { fontSize: '12px' },
          button: { textTransform: 'none', fontWeight: 600, fontSize: '13px' },
        },
        components: {
          MuiButton: { defaultProps: { disableElevation: true } },
          MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
          MuiTableCell: {
            styleOverrides: {
              head: {
                backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.03)' : '#f8fafc',
                color: mode === 'dark' ? '#94a3b8' : '#64748b',
                fontSize: '11px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              },
              body: {
                fontSize: '13px',
              },
            },
          },
        },
      }),
    [mode]
  );

  return (
    <ThemeProvider theme={muiTheme}>
      <InventoryProvider currencySymbol={currencySymbol} onNotify={showToast}>
        <InventoryShell />
      </InventoryProvider>
    </ThemeProvider>
  );
};

export default InventoryManagementPage;

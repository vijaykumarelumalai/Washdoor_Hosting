import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Divider,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ClearIcon from '@mui/icons-material/Clear';
import DownloadIcon from '@mui/icons-material/Download';
import SearchIcon from '@mui/icons-material/Search';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import { useInventory } from '../services/inventoryStore';
import { exportToCsv, exportToExcel, type ExportColumn } from '../utils/inventoryExport';

export interface InvTableColumn<T> {
  id: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  defaultHidden?: boolean;
}

interface InventoryDataTableProps<T> {
  rows: T[];
  columns: InvTableColumn<T>[];
  getRowId: (row: T) => string;
  searchPlaceholder?: string;
  showSearch?: boolean;
  toolbarFilters?: React.ReactNode;
  tabs?: React.ReactNode;
  renderActions?: (row: T) => React.ReactNode;
  exportFileName?: string;
  emptyMessage?: string;
}

export function InventoryDataTable<T extends Record<string, unknown>>({
  rows,
  columns,
  getRowId,
  searchPlaceholder = 'Search in table...',
  showSearch = false,
  toolbarFilters,
  tabs,
  renderActions,
  exportFileName = 'inventory-export',
  emptyMessage = 'No matching records found.',
}: InventoryDataTableProps<T>) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { globalSearch } = useInventory();

  const [query, setQuery] = useState('');
  const [orderBy, setOrderBy] = useState<string>('');
  const [orderDir, setOrderDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Column order + visibility state
  const [colOrder, setColOrder] = useState<string[]>(() => columns.map((c) => c.id));
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    columns.forEach((c) => {
      if (c.defaultHidden) initial[c.id] = true;
    });
    return initial;
  });

  // Sync column list if columns prop changes (e.g. ReportsPage switching report types)
  useEffect(() => {
    setColOrder(columns.map((c) => c.id));
    const initial: Record<string, boolean> = {};
    columns.forEach((c) => {
      if (c.defaultHidden) initial[c.id] = true;
    });
    setHiddenCols(initial);
    setOrderBy('');
    setPage(0);
  }, [columns]);

  useEffect(() => {
    setPage(0);
  }, [rows.length, globalSearch]);

  const [colAnchor, setColAnchor] = useState<null | HTMLElement>(null);
  const [exportAnchor, setExportAnchor] = useState<null | HTMLElement>(null);

  const orderedColumns = useMemo(() => {
    const map = new Map(columns.map((c) => [c.id, c]));
    return colOrder.map((id) => map.get(id)).filter((c): c is InvTableColumn<T> => Boolean(c));
  }, [columns, colOrder]);

  const visibleColumns = useMemo(
    () => orderedColumns.filter((c) => !hiddenCols[c.id]),
    [orderedColumns, hiddenCols]
  );

  const effectiveQuery = (query || globalSearch).trim().toLowerCase();

  const filteredRows = useMemo(() => {
    if (!effectiveQuery) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(effectiveQuery))
    );
  }, [rows, effectiveQuery]);

  const sortedRows = useMemo(() => {
    if (!orderBy) return filteredRows;
    const col = columns.find((c) => c.id === orderBy);
    if (!col) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const va = col.sortValue ? col.sortValue(a) : (a[col.id] as string | number);
      const vb = col.sortValue ? col.sortValue(b) : (b[col.id] as string | number);
      const comp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va ?? '').localeCompare(String(vb ?? ''));
      return orderDir === 'asc' ? comp : -comp;
    });
  }, [filteredRows, orderBy, orderDir, columns]);

  const pagedRows = useMemo(
    () => sortedRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sortedRows, page, rowsPerPage]
  );

  const handleSort = (colId: string) => {
    if (orderBy === colId) setOrderDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setOrderBy(colId);
      setOrderDir('asc');
    }
  };

  const toggleColumn = (colId: string) => {
    const isCurrentlyHidden = Boolean(hiddenCols[colId]);
    if (!isCurrentlyHidden && visibleColumns.length <= 1) return; // keep at least 1 visible column
    setHiddenCols((prev) => ({ ...prev, [colId]: !prev[colId] }));
  };

  const moveColumn = (colId: string, dir: -1 | 1) => {
    setColOrder((prev) => {
      const idx = prev.indexOf(colId);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const resetColumns = () => {
    setColOrder(columns.map((c) => c.id));
    const initial: Record<string, boolean> = {};
    columns.forEach((c) => {
      if (c.defaultHidden) initial[c.id] = true;
    });
    setHiddenCols(initial);
  };

  const showAllColumns = () => {
    setHiddenCols({});
  };

  const buildExportCols = (): ExportColumn<T>[] =>
    visibleColumns.map((c) => ({ key: c.id, label: c.label, accessor: c.exportValue }));

  const stickyActionBg = isDark ? '#1e293b' : '#ffffff';
  const stickyActionHeadBg = isDark ? '#243247' : '#f8fafc';

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: '14px',
        overflow: 'hidden',
        minWidth: 0,
        width: '100%',
        boxShadow: isDark ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)',
      }}
    >
      {tabs}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1.25,
          alignItems: 'center',
          justifyContent: showSearch || toolbarFilters ? 'space-between' : 'flex-end',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {(showSearch || toolbarFilters) && (
          <Stack
            direction="row"
            spacing={1.25}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ flex: 1, minWidth: { xs: '100%', md: 240 } }}
          >
            {showSearch && (
              <TextField
                size="small"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={searchPlaceholder}
                sx={{ minWidth: { xs: '100%', sm: 220 }, flex: '1 1 220px' }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: query ? (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setQuery('')} aria-label="Clear table search">
                          <ClearIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />
            )}
            {toolbarFilters}
          </Stack>
        )}
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Chip
            label={`${sortedRows.length} records`}
            size="small"
            variant="outlined"
            sx={{ fontWeight: 600 }}
          />
          <Button
            size="small"
            variant="outlined"
            startIcon={<ViewColumnIcon fontSize="small" />}
            onClick={(e) => setColAnchor(e.currentTarget)}
          >
            Columns ({visibleColumns.length}/{orderedColumns.length})
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<DownloadIcon fontSize="small" />}
            onClick={(e) => setExportAnchor(e.currentTarget)}
          >
            Export
          </Button>
        </Stack>

        {/* Redesigned Customize Columns Popover */}
        <Popover
          open={Boolean(colAnchor)}
          anchorEl={colAnchor}
          onClose={() => setColAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          PaperProps={{ sx: { width: 300, borderRadius: '12px', mt: 0.5 } }}
        >
          <Box sx={{ px: 2, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="subtitle2" fontWeight={700}>
                Customize Columns
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {visibleColumns.length} of {orderedColumns.length} visible
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.5}>
              <Button size="small" onClick={showAllColumns} sx={{ minWidth: 0, px: 1, fontSize: '0.75rem' }}>
                Show All
              </Button>
              <Button size="small" onClick={resetColumns} sx={{ minWidth: 0, px: 1, fontSize: '0.75rem' }}>
                Reset
              </Button>
            </Stack>
          </Box>
          <Divider />
          <Box sx={{ maxHeight: 300, overflowY: 'auto', py: 0.5 }}>
            {orderedColumns.map((col, idx) => {
              const isVisible = !hiddenCols[col.id];
              const isLastVisible = isVisible && visibleColumns.length <= 1;
              return (
                <Box
                  key={col.id}
                  sx={{
                    px: 1.5,
                    py: 0.4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box
                    onClick={() => !isLastVisible && toggleColumn(col.id)}
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1, cursor: isLastVisible ? 'not-allowed' : 'pointer' }}
                  >
                    <Checkbox size="small" checked={isVisible} disabled={isLastVisible} />
                    <Typography variant="body2" fontWeight={isVisible ? 600 : 400}>
                      {col.label}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.25}>
                    <Tooltip title="Move Up">
                      <span>
                        <IconButton size="small" disabled={idx === 0} onClick={() => moveColumn(col.id, -1)}>
                          <ArrowUpwardIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="Move Down">
                      <span>
                        <IconButton size="small" disabled={idx === orderedColumns.length - 1} onClick={() => moveColumn(col.id, 1)}>
                          <ArrowDownwardIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </Box>
              );
            })}
          </Box>
        </Popover>

        <Menu anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)}>
          <MenuItem onClick={() => { exportToCsv(exportFileName, buildExportCols(), sortedRows); setExportAnchor(null); }}>
            Export CSV (.csv)
          </MenuItem>
          <MenuItem onClick={() => { exportToExcel(exportFileName, 'Inventory', buildExportCols(), sortedRows); setExportAnchor(null); }}>
            Export Excel (.xlsx)
          </MenuItem>
        </Menu>
      </Box>

      {sortedRows.length === 0 ? (
        <Box sx={{ py: 6, px: 2, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {emptyMessage}
          </Typography>
        </Box>
      ) : (
        <>
          <TableContainer>
            <Table size="small" sx={{ whiteSpace: 'nowrap' }}>
              <TableHead>
                <TableRow>
                  {visibleColumns.map((col) => (
                    <TableCell key={col.id} align={col.align || 'left'} sx={{ py: 1.4, fontWeight: 600 }}>
                      {col.sortable !== false ? (
                        <TableSortLabel active={orderBy === col.id} direction={orderBy === col.id ? orderDir : 'asc'} onClick={() => handleSort(col.id)}>
                          {col.label}
                        </TableSortLabel>
                      ) : (
                        col.label
                      )}
                    </TableCell>
                  ))}
                  {renderActions && (
                    <TableCell
                      align="right"
                      sx={{
                        py: 1.4,
                        fontWeight: 600,
                        position: 'sticky',
                        right: 0,
                        backgroundColor: stickyActionHeadBg,
                        borderLeft: '1px solid',
                        borderColor: 'divider',
                        zIndex: 2,
                      }}
                    >
                      Actions
                    </TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedRows.map((row) => (
                  <TableRow key={getRowId(row)} hover>
                    {visibleColumns.map((col) => (
                      <TableCell key={col.id} align={col.align || 'left'} sx={{ py: 1.4 }}>
                        {col.render(row)}
                      </TableCell>
                    ))}
                    {renderActions && (
                      <TableCell
                        align="right"
                        sx={{
                          py: 1.15,
                          position: 'sticky',
                          right: 0,
                          backgroundColor: stickyActionBg,
                          borderLeft: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        {renderActions(row)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={sortedRows.length}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10));
              setPage(0);
            }}
            rowsPerPageOptions={[5, 10, 25, 50]}
          />
        </>
      )}
    </Card>
  );
}

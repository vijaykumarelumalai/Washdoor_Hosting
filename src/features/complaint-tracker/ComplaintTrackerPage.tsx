import React, { useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Typography,
  createTheme,
} from '@mui/material';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import AddIcon from '@mui/icons-material/Add';
import AssignmentLateOutlinedIcon from '@mui/icons-material/AssignmentLateOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ClearIcon from '@mui/icons-material/Clear';
import CloseIcon from '@mui/icons-material/Close';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import { useStaff } from '../staff-management/staffStore';
import {
  createComplaintType,
  downloadComplaintDocument,
  fetchComplaints,
  fetchComplaintSummary,
  fetchComplaintTypes,
  saveComplaintRecord,
  validateComplaintFile,
} from './services/complaintService';
import type {
  ComplaintDocument,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  ComplaintSummary,
  ComplaintTypeMaster,
} from './types/complaint.types';

export interface ComplaintTrackerPageProps {
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

const StatusPill: React.FC<{ label: string; tone: 'open' | 'progress' | 'resolved' | 'high' | 'medium' | 'low' }> = ({
  label,
  tone,
}) => {
  const palette = {
    open: { bg: '#fff5e2', fg: '#a86a0b' },
    progress: { bg: '#eff6ff', fg: '#2563eb' },
    resolved: { bg: '#ecfdf5', fg: '#059669' },
    high: { bg: '#fef2f2', fg: '#dc2626' },
    medium: { bg: '#fff5e2', fg: '#a86a0b' },
    low: { bg: '#f1f5f9', fg: '#475569' },
  }[tone];

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        px: 1.25,
        py: 0.35,
        borderRadius: '999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        bgcolor: palette.bg,
        color: palette.fg,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Box>
  );
};

const statusTone = (s: ComplaintStatus) =>
  s === 'Resolved' ? 'resolved' : s === 'In Progress' ? 'progress' : 'open';

const priorityTone = (p: ComplaintPriority) =>
  p === 'High' ? 'high' : p === 'Low' ? 'low' : 'medium';

export const ComplaintTrackerPage: React.FC<ComplaintTrackerPageProps> = ({ showToast }) => {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    const sync = () =>
      setMode(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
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

  // Staff Management Integration
  const { staff, loading: staffLoading } = useStaff();
  const activeStaff = useMemo(() => {
    const active = staff.filter((s) => s.status === 'Active');
    return active.length > 0 ? active : staff;
  }, [staff]);

  const resolveStaffName = (staffId: string, storedName?: string): string => {
    if (!staffId) return storedName || '—';
    return staff.find((s) => s.id === staffId)?.name || storedName || '—';
  };

  // Data State
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [complaintTypes, setComplaintTypes] = useState<ComplaintTypeMaster[]>([]);
  const [summary, setSummary] = useState<ComplaintSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  // Drawer & Form State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRowVersion, setEditingRowVersion] = useState<number | undefined>(undefined);
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [orderId, setOrderId] = useState('');
  const [complaintType, setComplaintType] = useState('');
  const [attendingStaffId, setAttendingStaffId] = useState('');
  const [details, setDetails] = useState('');
  const [documents, setDocuments] = useState<ComplaintDocument[]>([]);
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');
  const [status, setStatus] = useState<ComplaintStatus>('Open');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    customerName?: string;
    phoneNumber?: string;
    complaintType?: string;
    details?: string;
  }>({});
  const [fileError, setFileError] = useState('');
  const [saving, setSaving] = useState(false);

  // Dynamic Type Creator State
  const [showTypeEditor, setShowTypeEditor] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [typeError, setTypeError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchComplaints(), fetchComplaintTypes(), fetchComplaintSummary()])
      .then(([loadedComplaints, loadedTypes, loadedSummary]) => {
        if (!active) return;
        setComplaints(loadedComplaints);
        setComplaintTypes(loadedTypes);
        setSummary(loadedSummary);
      })
      .catch(() => {
        if (active) showToast?.('Failed to load complaint tracker data', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const metrics = useMemo(
    () =>
      summary ?? {
        total: complaints.length,
        open: complaints.filter((c) => c.status === 'Open').length,
        inProgress: complaints.filter((c) => c.status === 'In Progress').length,
        resolved: complaints.filter((c) => c.status === 'Resolved').length,
      },
    [summary, complaints]
  );

  const filteredComplaints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (typeFilter && c.complaintType !== typeFilter) return false;
      if (!q) return true;
      const staffNm = resolveStaffName(c.attendingStaffId, c.attendingStaffName);
      return [
        c.complaintNumber,
        c.id,
        c.customerName,
        c.phoneNumber,
        c.orderId,
        c.complaintType,
        c.details,
        staffNm,
        ...c.documents.map((d) => d.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [complaints, search, statusFilter, typeFilter, staff]);

  const openDrawer = (record?: ComplaintRecord) => {
    setEditingId(record?.id ?? null);
    setEditingRowVersion(record?.rowVersion);
    setCustomerName(record?.customerName ?? '');
    setPhoneNumber(record?.phoneNumber ?? '');
    setOrderId(record?.orderId ?? '');
    setComplaintType(record?.complaintType ?? '');
    setAttendingStaffId(record?.attendingStaffId ?? '');
    setDetails(record?.details ?? '');
    setDocuments(record?.documents ? [...record.documents] : []);
    setRemovedDocumentIds([]);
    setPriority(record?.priority ?? 'Medium');
    setStatus(record?.status ?? 'Open');
    setFormError('');
    setFieldErrors({});
    setFileError('');
    setShowTypeEditor(false);
    setNewTypeName('');
    setTypeError('');
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingId(null);
  };

  const handleAddType = async () => {
    setTypeError('');
    try {
      const res = await createComplaintType(newTypeName);
      setComplaintTypes(res.allTypes);
      setComplaintType(res.type.name);
      setShowTypeEditor(false);
      setNewTypeName('');
      showToast?.(
        res.created ? 'Complaint type added and selected.' : 'Existing complaint type selected.',
        'success'
      );
    } catch (err) {
      setTypeError((err as Error).message);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFileError('');
    const errors: string[] = [];
    const added: ComplaintDocument[] = [];

    for (const file of Array.from(files)) {
      if (documents.some((d) => d.name === file.name && d.size === file.size)) continue;
      try {
        const doc = validateComplaintFile(file);
        added.push(doc);
      } catch (err) {
        errors.push((err as Error).message);
      }
    }

    if (added.length > 0) setDocuments((prev) => [...prev, ...added]);
    if (errors.length > 0) setFileError(errors.join(' · '));
    e.target.value = '';
  };

  const validateForm = () => {
    const errs: typeof fieldErrors = {};
    if (!customerName.trim() || customerName.trim().length < 2) {
      errs.customerName = 'Customer name must be at least 2 characters.';
    }
    if (phoneNumber.trim()) {
      const digits = phoneNumber.replace(/\D/g, '');
      if (digits.length !== 10) {
        errs.phoneNumber = 'Phone number must be exactly 10 digits.';
      }
    }
    if (!complaintType.trim()) {
      errs.complaintType = 'Please select a complaint type.';
    }
    if (!details.trim() || details.trim().length < 5) {
      errs.details = 'Complaint details must be at least 5 characters.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!validateForm()) return;
    setSaving(true);
    try {
      const selectedStaff = staff.find((s) => s.id === attendingStaffId);
      const selectedType = complaintTypes.find(
        (t) => t.name.toLowerCase() === complaintType.trim().toLowerCase()
      );
      const saved = await saveComplaintRecord(
        {
          customerName,
          phoneNumber,
          orderId,
          complaintTypeId: selectedType?.id,
          complaintType,
          attendingStaffId,
          attendingStaffName: selectedStaff?.name,
          details,
          documents,
          removedDocumentIds,
          priority,
          status,
          rowVersion: editingRowVersion,
        },
        editingId
      );
      setComplaints((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
      });
      fetchComplaintSummary().then(setSummary).catch(() => {});
      closeDrawer();
      showToast?.(editingId ? 'Complaint updated successfully.' : 'Complaint registered successfully.', 'success');
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
  };

  return (
    <ThemeProvider theme={muiTheme}>
      <Box sx={{ p: { xs: 1.5, sm: 2.5, md: 3 }, width: '100%', minWidth: 0 }}>
        {/* Header matching Staff Management & Inventory */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
          }}
        >
          <Box>
            <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.015em', lineHeight: 1.2 }}>
              Complaint Tracker
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35, fontSize: '13.5px' }}>
              Manage customer complaints, assign attending staff, attach documents, and track resolution.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip
              icon={<CalendarTodayOutlinedIcon sx={{ fontSize: '14px !important' }} />}
              label={new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
              variant="outlined"
              size="small"
              sx={{ bgcolor: 'background.paper', fontWeight: 500, px: 0.75, height: 34 }}
            />
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => openDrawer()}
              sx={{ whiteSpace: 'nowrap', height: 34 }}
            >
              New Complaint
            </Button>
          </Stack>
        </Box>

        {/* Staff Management-style Filter Bar */}
        <Card
          variant="outlined"
          sx={{
            borderRadius: '14px',
            p: 2,
            mb: 2.25,
            boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1.5,
              alignItems: 'flex-end',
            }}
          >
            <Box sx={{ flex: { xs: '1 1 100%', md: '1.6 1 260px' }, minWidth: { xs: '100%', sm: 220 } }}>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.5 }}>
                Search
              </Typography>
              <TextField
                size="small"
                fullWidth
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search complaint ID, customer, phone, order, or staff..."
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: search ? (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setSearch('')} aria-label="Clear search">
                          <ClearIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />
            </Box>

            <Box sx={{ flex: { xs: '1 1 calc(50% - 6px)', sm: '1 1 180px' }, minWidth: 140 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.5 }}>
                Complaint Type
              </Typography>
              <Select
                size="small"
                fullWidth
                displayEmpty
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <MenuItem value="">All complaint types</MenuItem>
                {complaintTypes.map((ct) => (
                  <MenuItem key={ct.id} value={ct.name}>
                    {ct.name}
                  </MenuItem>
                ))}
              </Select>
            </Box>

            <Box sx={{ flex: { xs: '1 1 calc(50% - 6px)', sm: '1 1 150px' }, minWidth: 130 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.5 }}>
                Status
              </Typography>
              <Select
                size="small"
                fullWidth
                displayEmpty
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">All statuses</MenuItem>
                <MenuItem value="Open">Open</MenuItem>
                <MenuItem value="In Progress">In Progress</MenuItem>
                <MenuItem value="Resolved">Resolved</MenuItem>
              </Select>
            </Box>

            <Button
              size="small"
              variant="outlined"
              startIcon={<RestartAltIcon />}
              onClick={resetFilters}
              sx={{ height: 38, whiteSpace: 'nowrap', width: { xs: '100%', sm: 'auto' } }}
            >
              Reset Filters
            </Button>
          </Box>
        </Card>

        {/* Dashboard KPIs (matching Staff Management Stat Cards) */}
        <Grid container spacing={2} sx={{ mb: 2.25 }}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: 'action.hover', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
                  <ReportProblemOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    Total Complaints
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
                    {String(metrics.total).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#fff5e2', color: '#a86a0b', display: 'grid', placeItems: 'center' }}>
                  <AssignmentLateOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    Open
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#a86a0b' }}>
                    {String(metrics.open).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#eff6ff', color: '#2563eb', display: 'grid', placeItems: 'center' }}>
                  <AutorenewIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    In Progress
                  </Typography>
                  <Typography variant="h5" color="primary" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
                    {String(metrics.inProgress).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#ecfdf5', color: '#059669', display: 'grid', placeItems: 'center' }}>
                  <CheckCircleOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    Resolved
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#059669' }}>
                    {String(metrics.resolved).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Complaint List */}
        <Card
          variant="outlined"
          sx={{
            borderRadius: '14px',
            overflow: 'hidden',
            boxShadow: mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)',
          }}
        >
          <Box
            sx={{
              px: 2.5,
              py: 1.75,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography variant="subtitle1" fontWeight={700}>
              All Complaints
            </Typography>
            <Chip label={`${filteredComplaints.length} records`} size="small" variant="outlined" sx={{ fontWeight: 600 }} />
          </Box>

          {loading ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <CircularProgress size={28} />
            </Box>
          ) : filteredComplaints.length === 0 ? (
            <Box sx={{ py: 6, px: 2, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {complaints.length === 0
                  ? 'No complaints recorded yet. Click "+ New Complaint" to register one.'
                  : 'No complaints match your search or filter criteria.'}
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ whiteSpace: 'nowrap', minWidth: 920 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Complaint ID</TableCell>
                    <TableCell>Customer Name</TableCell>
                    <TableCell>Phone Number</TableCell>
                    <TableCell>Complaint Type</TableCell>
                    <TableCell>Order ID</TableCell>
                    <TableCell>Customer Attending</TableCell>
                    <TableCell>Documents</TableCell>
                    <TableCell>Complaint Date</TableCell>
                    <TableCell>Priority</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredComplaints.map((c) => (
                    <TableRow key={c.id} hover>
                      <TableCell>
                        <strong>#{c.complaintNumber}</strong>
                      </TableCell>
                      <TableCell>
                        <strong>{c.customerName}</strong>
                      </TableCell>
                      <TableCell>{c.phoneNumber || '—'}</TableCell>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            {c.complaintType}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}
                            title={c.details}
                          >
                            {c.details}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{c.orderId || '—'}</TableCell>
                      <TableCell>{resolveStaffName(c.attendingStaffId, c.attendingStaffName)}</TableCell>
                      <TableCell>
                        {c.documents.length > 0 ? (
                          <Chip label={`${c.documents.length} attached`} size="small" color="primary" variant="outlined" />
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{c.complaintDate}</TableCell>
                      <TableCell>
                        <StatusPill label={c.priority} tone={priorityTone(c.priority)} />
                      </TableCell>
                      <TableCell>
                        <StatusPill label={c.status} tone={statusTone(c.status)} />
                      </TableCell>
                      <TableCell align="right">
                        <Button size="small" onClick={() => openDrawer(c)}>
                          View / Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          <Box
            sx={{
              px: 2.5,
              py: 1.5,
              borderTop: '1px solid',
              borderColor: 'divider',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1,
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Showing {filteredComplaints.length} of {complaints.length} complaints
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Staff synced from Staff Management ({activeStaff.length} active)
            </Typography>
          </Box>
        </Card>

        {/* Right-Side Add / Edit Complaint Drawer */}
        <Drawer
          anchor="right"
          open={drawerOpen}
          onClose={closeDrawer}
          PaperProps={{ sx: { width: { xs: '100%', sm: 460 }, display: 'flex', flexDirection: 'column', height: '100%' } }}
        >
          <Box sx={{ px: 3, py: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box>
              <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
                {editingId ? `Complaint Details (#${editingId})` : 'New Complaint'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {editingId ? 'Update complaint status, staff assignment, or attachments' : 'Register a new customer complaint'}
              </Typography>
            </Box>
            <IconButton size="small" onClick={closeDrawer} aria-label="Close drawer">
              <CloseIcon />
            </IconButton>
          </Box>

          <Box
            component="form"
            noValidate
            onSubmit={handleSubmit}
            sx={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
          >
            <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {formError && (
                <Typography variant="caption" color="error" fontWeight={600}>
                  {formError}
                </Typography>
              )}

              <TextField
                label="Customer Name"
                size="small"
                fullWidth
                required
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (fieldErrors.customerName) setFieldErrors((p) => ({ ...p, customerName: undefined }));
                }}
                error={Boolean(fieldErrors.customerName)}
                helperText={fieldErrors.customerName}
                placeholder="Enter customer name"
              />

              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Phone Number"
                    size="small"
                    fullWidth
                    value={phoneNumber}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setPhoneNumber(digitsOnly);
                      if (fieldErrors.phoneNumber) setFieldErrors((p) => ({ ...p, phoneNumber: undefined }));
                    }}
                    error={Boolean(fieldErrors.phoneNumber)}
                    helperText={fieldErrors.phoneNumber || '10-digit mobile number'}
                    placeholder="e.g. 9876543210"
                    inputProps={{ maxLength: 10, inputMode: 'numeric' }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label="Order ID"
                    size="small"
                    fullWidth
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="e.g. ORD-2082"
                  />
                </Grid>
              </Grid>

              {/* Dynamic Complaint Type + Add Type */}
              <Box>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    gap: 2,
                    mb: 1,
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Complaint Type *
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon fontSize="small" />}
                    onClick={() => {
                      setShowTypeEditor((v) => !v);
                      setTypeError('');
                    }}
                    sx={{ py: 0.35, px: 1.25, fontSize: '0.75rem' }}
                  >
                    Add Type
                  </Button>
                </Box>

                <Autocomplete
                  size="small"
                  fullWidth
                  options={complaintTypes.map((ct) => ct.name)}
                  value={complaintType || null}
                  onChange={(_, newValue) => {
                    setComplaintType(newValue || '');
                    if (fieldErrors.complaintType) setFieldErrors((p) => ({ ...p, complaintType: undefined }));
                  }}
                  noOptionsText={
                    complaintTypes.length === 0
                      ? 'No types yet — click + Add Type'
                      : 'No matching complaint type'
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      required
                      placeholder="Search or select complaint type..."
                      error={Boolean(fieldErrors.complaintType)}
                      helperText={fieldErrors.complaintType}
                    />
                  )}
                />

                {showTypeEditor && (
                  <Box
                    sx={{
                      mt: 1.5,
                      p: 2,
                      borderRadius: '10px',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'action.hover',
                    }}
                  >
                    <Typography variant="caption" fontWeight={600} display="block" mb={1}>
                      New Complaint Type
                    </Typography>
                    <TextField
                      size="small"
                      fullWidth
                      value={newTypeName}
                      onChange={(e) => setNewTypeName(e.target.value)}
                      placeholder="e.g. Colour fading"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddType();
                        }
                      }}
                    />
                    {typeError && (
                      <Typography variant="caption" color="error" display="block" mt={0.75}>
                        {typeError}
                      </Typography>
                    )}
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 2 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                          setShowTypeEditor(false);
                          setTypeError('');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button size="small" variant="contained" onClick={() => void handleAddType()}>
                        Save Type
                      </Button>
                    </Box>
                  </Box>
                )}
              </Box>

              {/* Customer Attending — Staff Management Integration */}
              <TextField
                select
                label="Customer Attending"
                size="small"
                fullWidth
                value={attendingStaffId}
                onChange={(e) => setAttendingStaffId(e.target.value)}
                SelectProps={{ displayEmpty: true }}
                slotProps={{ inputLabel: { shrink: true } }}
                helperText={
                  staffLoading
                    ? 'Loading active staff...'
                    : `Synced with Staff Management (${activeStaff.length} active employees)`
                }
              >
                <MenuItem value="">Select staff member</MenuItem>
                {activeStaff.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 2 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {s.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {s.code}{s.dept ? ` · ${s.dept}` : ''}
                      </Typography>
                    </Box>
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Complaint Details"
                size="small"
                fullWidth
                required
                multiline
                minRows={1}
                maxRows={2}
                value={details}
                onChange={(e) => {
                  setDetails(e.target.value);
                  if (fieldErrors.details) setFieldErrors((p) => ({ ...p, details: undefined }));
                }}
                error={Boolean(fieldErrors.details)}
                helperText={fieldErrors.details}
                placeholder="Describe the issue..."
              />

              {/* Upload Documents */}
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" mb={0.75}>
                  Upload Documents
                </Typography>
                <Box
                  component="label"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    p: 1.5,
                    borderRadius: '10px',
                    border: '1px dashed',
                    borderColor: 'primary.main',
                    bgcolor: 'action.hover',
                    cursor: 'pointer',
                  }}
                >
                  <CloudUploadOutlinedIcon color="primary" />
                  <Box>
                    <Typography variant="body2" fontWeight={600} color="primary">
                      Click to upload documents
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      PDF, JPG, PNG, WEBP, Word, Excel · Multiple files allowed
                    </Typography>
                  </Box>
                  <input
                    type="file"
                    hidden
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                    onChange={(e) => void handleFileChange(e)}
                  />
                </Box>
                {fileError && (
                  <Typography variant="caption" color="error" display="block" mt={0.5}>
                    {fileError}
                  </Typography>
                )}

                {documents.length > 0 && (
                  <Stack spacing={0.75} mt={1.25}>
                    {documents.map((doc) => (
                      <Box
                        key={doc.id}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          px: 1.25,
                          py: 0.75,
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: '8px',
                        }}
                      >
                        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                          <DescriptionOutlinedIcon fontSize="small" color="primary" />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="caption" fontWeight={600} noWrap display="block">
                              {doc.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {Math.max(1, Math.round(doc.size / 1024))} KB
                            </Typography>
                          </Box>
                        </Stack>
                        <Stack direction="row" spacing={0.5}>
                          <IconButton
                            size="small"
                            onClick={() => downloadComplaintDocument(doc, editingId ?? undefined)}
                            aria-label={`Download ${doc.name}`}
                          >
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => {
                              if (!doc.file) {
                                setRemovedDocumentIds((prev) => [...prev, doc.id]);
                              }
                              setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
                            }}
                            aria-label={`Remove ${doc.name}`}
                          >
                            <CloseIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>

              <Grid container spacing={1.5}>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    select
                    label="Priority"
                    size="small"
                    fullWidth
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  >
                    <MenuItem value="Low">Low</MenuItem>
                    <MenuItem value="Medium">Medium</MenuItem>
                    <MenuItem value="High">High</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    select
                    label="Status"
                    size="small"
                    fullWidth
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                  >
                    <MenuItem value="Open">Open</MenuItem>
                    <MenuItem value="In Progress">In Progress</MenuItem>
                    <MenuItem value="Resolved">Resolved</MenuItem>
                  </TextField>
                </Grid>
              </Grid>
            </Box>

            <Box
              sx={{
                px: 3,
                py: 2,
                borderTop: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 1.25,
                bgcolor: 'background.paper',
              }}
            >
              <Button variant="outlined" onClick={closeDrawer}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={saving}>
                {saving ? 'Saving...' : 'Save Complaint'}
              </Button>
            </Box>
          </Box>
        </Drawer>
      </Box>
    </ThemeProvider>
  );
};

export default ComplaintTrackerPage;

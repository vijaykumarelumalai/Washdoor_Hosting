import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Collapse,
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
import AddIcon from '@mui/icons-material/Add';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ClearIcon from '@mui/icons-material/Clear';
import CloseIcon from '@mui/icons-material/Close';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import RemoveIcon from '@mui/icons-material/Remove';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import { useStaff } from '../staff-management/staffStore';
import {
  createPendingTaskDocument,
  downloadTaskDocument,
  fetchTasks,
  fetchTaskSummary,
  saveTaskRecord,
  validateTaskFile,
} from './services/taskService';
import type { TaskDocument, TaskPriority, TaskRecord, TaskStatus, TaskSummary } from './types/task.types';

export interface TaskManagementPageProps {
  showToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

const StatusPill: React.FC<{ label: string; tone: 'todo' | 'progress' | 'done' | 'high' | 'medium' | 'low' }> = ({
  label,
  tone,
}) => {
  const palette = {
    todo: { bg: '#fff5e2', fg: '#a86a0b' },
    progress: { bg: '#eff6ff', fg: '#2563eb' },
    done: { bg: '#ecfdf5', fg: '#059669' },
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

const statusTone = (s: TaskStatus) =>
  s === 'Completed' ? 'done' : s === 'In progress' ? 'progress' : 'todo';

const priorityTone = (p: TaskPriority) =>
  p === 'High' ? 'high' : p === 'Low' ? 'low' : 'medium';

const formatDueDate = (iso: string): string => {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const TaskManagementPage: React.FC<TaskManagementPageProps> = ({ showToast }) => {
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

  const cardShadow = mode === 'dark' ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)';

  // Staff Management Integration
  const { staff, loading: staffLoading } = useStaff();
  const activeStaff = useMemo(() => {
    const active = staff.filter((s) => s.status === 'Active');
    return active.length > 0 ? active : staff;
  }, [staff]);

  const resolveStaffName = (staffId: string, storedName?: string): string => {
    if (!staffId) return storedName || '—';
    const match = staff.find((s) => s.id === staffId);
    return match ? match.name : storedName || '—';
  };

  // Data state
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  // Inline dropdown panel state ('new' | 'edit' | null)
  const [panelMode, setPanelMode] = useState<'new' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRowVersion, setEditingRowVersion] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [taskName, setTaskName] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To do');
  const [documents, setDocuments] = useState<TaskDocument[]>([]);
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([]);
  const [fileError, setFileError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    taskName?: string;
    assigneeId?: string;
    dueDate?: string;
  }>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [list, sum] = await Promise.all([fetchTasks(), fetchTaskSummary()]);
        if (active) {
          setTasks(list);
          setSummary(sum);
        }
      } catch {
        showToast?.('Failed to load tasks.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [showToast]);

  const metrics = useMemo(
    () =>
      summary ?? {
        total: tasks.length,
        todo: tasks.filter((t) => t.status === 'To do').length,
        inProgress: tasks.filter((t) => t.status === 'In progress').length,
        completed: tasks.filter((t) => t.status === 'Completed').length,
      },
    [summary, tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const resolvedStaff = resolveStaffName(t.assigneeId, t.assigneeName);
      const docNames = t.documents.map((d) => d.name).join(' ');
      const matchesQ =
        !q ||
        [t.taskNumber, t.id, t.name, t.description, resolvedStaff, docNames].some((v) =>
          String(v || '').toLowerCase().includes(q)
        );
      const matchesStatus = !statusFilter || t.status === statusFilter;
      const matchesPriority = !priorityFilter || t.priority === priorityFilter;
      return matchesQ && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter, staff]);

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
  };

  const openPanel = (record?: TaskRecord) => {
    setFormError('');
    setFieldErrors({});
    setFileError('');
    if (record) {
      if (panelMode === 'edit' && editingId === record.id) {
        closePanel();
        return;
      }
      setPanelMode('edit');
      setEditingId(record.id);
      setEditingRowVersion(record.rowVersion);
      setTaskName(record.name);
      setDescription(record.description);
      setAssigneeId(record.assigneeId);
      setDueDate(record.dueDate);
      setPriority(record.priority);
      setStatus(record.status);
      setDocuments(record.documents || []);
      setRemovedDocumentIds([]);
    } else {
      if (panelMode === 'new') {
        closePanel();
        return;
      }
      setPanelMode('new');
      setEditingId(null);
      setEditingRowVersion(undefined);
      setTaskName('');
      setDescription('');
      setAssigneeId('');
      setDueDate(new Date().toISOString().slice(0, 10));
      setPriority('Medium');
      setStatus('To do');
      setDocuments([]);
      setRemovedDocumentIds([]);
    }
  };

  const closePanel = () => {
    setPanelMode(null);
    setEditingId(null);
    setFormError('');
    setFieldErrors({});
    setFileError('');
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const errors: string[] = [];
    const added: TaskDocument[] = [];

    for (const file of files) {
      const err = validateTaskFile(file);
      if (err) {
        errors.push(err);
        continue;
      }
      const duplicate = documents.some((d) => d.name === file.name && d.size === file.size);
      if (duplicate) continue;
      added.push(createPendingTaskDocument(file));
    }

    setFileError(errors.join(' '));
    if (added.length > 0) {
      setDocuments((prev) => [...prev, ...added]);
    }
  };

  const removeDocument = (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    if (target && !target.file) {
      setRemovedDocumentIds((prev) => [...prev, docId]);
    }
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const nextErrors: { taskName?: string; assigneeId?: string; dueDate?: string } = {};

    if (!taskName.trim()) nextErrors.taskName = 'Task name is required.';
    if (!assigneeId) nextErrors.assigneeId = 'Please select an employee to assign.';
    if (!dueDate) nextErrors.dueDate = 'Due date is required.';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Please complete all required fields marked with *.');
      showToast?.('Complete all required fields.', 'warning');
      return;
    }
    setFieldErrors({});

    setSaving(true);
    try {
      const staffMember = staff.find((s) => s.id === assigneeId);
      const saved = await saveTaskRecord({
        id: editingId || undefined,
        name: taskName,
        description,
        assigneeId,
        assigneeName: staffMember?.name || '',
        dueDate,
        priority,
        status,
        documents,
        removedDocumentIds,
        rowVersion: editingRowVersion,
      });

      setTasks((prev) => {
        const exists = prev.some((t) => t.id === saved.id);
        return exists ? prev.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...prev];
      });
      fetchTaskSummary().then(setSummary).catch(() => {});
      closePanel();
      showToast?.(editingId ? `Task #${saved.taskNumber} updated.` : `Task #${saved.taskNumber} created.`, 'success');
    } catch (err) {
      const msg = (err as Error)?.message || 'Unable to save task. Please try again.';
      setFormError(msg);
      showToast?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectedStaffObj = useMemo(
    () => activeStaff.find((s) => s.id === assigneeId) || null,
    [activeStaff, assigneeId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const renderInlineTaskForm = () => (
    <Card
      variant="outlined"
      sx={{
        borderRadius: '14px',
        overflow: 'hidden',
        borderColor: mode === 'dark' ? 'primary.dark' : '#c7d7fe',
        bgcolor: mode === 'dark' ? 'rgba(30, 41, 59, 0.96)' : '#f9fbff',
        boxShadow: cardShadow,
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 1.5,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          bgcolor: mode === 'dark' ? 'rgba(59, 130, 246, 0.12)' : '#eef4ff',
          borderBottom: '1px solid',
          borderColor: mode === 'dark' ? 'rgba(59, 130, 246, 0.25)' : '#dbe6fe',
        }}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
            {editingId ? `Edit Task · #${editingId}` : 'New Task'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {editingId ? 'Update task details, assignee, or attached documents' : 'Create and assign a new task'}
          </Typography>
        </Box>
        <IconButton size="small" onClick={closePanel} aria-label="Close task form" sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ p: { xs: 2, sm: 2.5 } }}>
        {formError && (
          <Alert severity="error" sx={{ mb: 2, py: 0.5, borderRadius: '10px' }}>
            {formError}
          </Alert>
        )}

        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Task Name *
            </Typography>
            <TextField
              size="small"
              fullWidth
              required
              value={taskName}
              onChange={(e) => {
                setTaskName(e.target.value);
                if (fieldErrors.taskName) setFieldErrors((prev) => ({ ...prev, taskName: undefined }));
              }}
              error={Boolean(fieldErrors.taskName)}
              helperText={fieldErrors.taskName}
              placeholder="Enter task title (e.g. Collect pending customer orders)"
              sx={{ bgcolor: 'background.paper' }}
            />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Description
            </Typography>
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              maxRows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add task instructions or operational notes..."
              sx={{ bgcolor: 'background.paper' }}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Assign To *
            </Typography>
            <Autocomplete
              size="small"
              options={activeStaff}
              loading={staffLoading}
              value={selectedStaffObj}
              onChange={(_, val) => {
                setAssigneeId(val?.id || '');
                if (fieldErrors.assigneeId) setFieldErrors((prev) => ({ ...prev, assigneeId: undefined }));
              }}
              getOptionLabel={(opt) => `${opt.name} (${opt.employeeCode})`}
              isOptionEqualToValue={(opt, val) => opt.id === val.id}
              renderOption={(props, opt) => (
                <li {...props} key={opt.id}>
                  <Box>
                    <Typography variant="body2" fontWeight={600}>
                      {opt.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {opt.employeeCode} · {opt.department || opt.role}
                    </Typography>
                  </Box>
                </li>
              )}
              renderInput={(params) => (
                <TextField
                  {...params}
                  required
                  placeholder={staffLoading ? 'Loading staff...' : 'Search employee...'}
                  error={Boolean(fieldErrors.assigneeId)}
                  helperText={fieldErrors.assigneeId}
                  sx={{ bgcolor: 'background.paper' }}
                />
              )}
              noOptionsText="No active staff found"
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Due Date *
            </Typography>
            <TextField
              type="date"
              size="small"
              fullWidth
              required
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                if (fieldErrors.dueDate) setFieldErrors((prev) => ({ ...prev, dueDate: undefined }));
              }}
              error={Boolean(fieldErrors.dueDate)}
              helperText={fieldErrors.dueDate}
              sx={{ bgcolor: 'background.paper' }}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Priority
            </Typography>
            <Select
              size="small"
              fullWidth
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              sx={{ bgcolor: 'background.paper' }}
            >
              <MenuItem value="Low">Low</MenuItem>
              <MenuItem value="Medium">Medium</MenuItem>
              <MenuItem value="High">High</MenuItem>
            </Select>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Status
            </Typography>
            <Select
              size="small"
              fullWidth
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              sx={{ bgcolor: 'background.paper' }}
            >
              <MenuItem value="To do">To do</MenuItem>
              <MenuItem value="In progress">In progress</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
            </Select>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.6 }}>
              Upload Documents
            </Typography>
            <Box
              component="label"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                border: '1px dashed',
                borderColor: 'primary.light',
                borderRadius: '10px',
                p: 1.5,
                cursor: 'pointer',
                bgcolor: 'background.paper',
                '&:hover': { borderColor: 'primary.main', bgcolor: mode === 'dark' ? 'rgba(59,130,246,0.06)' : '#f5f8ff' },
              }}
            >
              <Box sx={{ width: 36, height: 36, borderRadius: '8px', bgcolor: mode === 'dark' ? 'rgba(59,130,246,0.16)' : '#eef4ff', color: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <CloudUploadOutlinedIcon fontSize="small" />
              </Box>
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
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
                onChange={handleFilesSelected}
              />
            </Box>

            {fileError && (
              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.75 }}>
                {fileError}
              </Typography>
            )}

            {documents.length > 0 && (
              <Grid container spacing={1} sx={{ mt: 1 }}>
                {documents.map((doc) => (
                  <Grid key={doc.id} size={{ xs: 12, sm: 6, md: 4 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        p: 1,
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'background.paper',
                      }}
                    >
                      <DescriptionOutlinedIcon fontSize="small" color="primary" />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="caption" fontWeight={600} noWrap sx={{ display: 'block' }}>
                          {doc.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {Math.max(1, Math.round(doc.size / 1024))} KB
                        </Typography>
                      </Box>
                      <IconButton size="small" onClick={() => downloadTaskDocument(doc, editingId ?? undefined)} title="Download">
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" color="error" onClick={() => removeDocument(doc.id)} title="Remove">
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            )}
          </Grid>
        </Grid>

        <Box
          sx={{
            mt: 2.25,
            pt: 1.75,
            borderTop: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 1.25,
          }}
        >
          <Button variant="outlined" onClick={closePanel}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Saving...' : 'Save Task'}
          </Button>
        </Box>
      </Box>
    </Card>
  );

  return (
    <ThemeProvider theme={muiTheme}>
      <Box sx={{ p: { xs: 1.5, sm: 2.5, md: 3 }, width: '100%', minWidth: 0 }}>
        {/* Header matching Staff Management & Complaint Tracker */}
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
              Task Management
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35, fontSize: '13.5px' }}>
              Assign tasks, monitor progress, attach documents, and keep daily operations on track.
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
              variant={panelMode === 'new' ? 'outlined' : 'contained'}
              startIcon={panelMode === 'new' ? <RemoveIcon /> : <AddIcon />}
              onClick={() => openPanel()}
              aria-expanded={panelMode === 'new'}
              sx={{ whiteSpace: 'nowrap', height: 34 }}
            >
              {panelMode === 'new' ? 'Close New Task' : 'New Task'}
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
            boxShadow: cardShadow,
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
                placeholder="Search task ID, title, description, or assignee..."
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

            <Box sx={{ flex: { xs: '1 1 calc(50% - 6px)', sm: '1 1 170px' }, minWidth: 140 }}>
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
                <MenuItem value="To do">To do</MenuItem>
                <MenuItem value="In progress">In progress</MenuItem>
                <MenuItem value="Completed">Completed</MenuItem>
              </Select>
            </Box>

            <Box sx={{ flex: { xs: '1 1 calc(50% - 6px)', sm: '1 1 160px' }, minWidth: 130 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.5 }}>
                Priority
              </Typography>
              <Select
                size="small"
                fullWidth
                displayEmpty
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <MenuItem value="">All priorities</MenuItem>
                <MenuItem value="High">High</MenuItem>
                <MenuItem value="Medium">Medium</MenuItem>
                <MenuItem value="Low">Low</MenuItem>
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
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: cardShadow }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: 'action.hover', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
                  <AssignmentOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    Total Tasks
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
                    {String(metrics.total).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: cardShadow }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#fff5e2', color: '#a86a0b', display: 'grid', placeItems: 'center' }}>
                  <PendingActionsOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    To Do
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#a86a0b' }}>
                    {String(metrics.todo).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: cardShadow }}>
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
            <Card variant="outlined" sx={{ borderRadius: '14px', boxShadow: cardShadow }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.75, px: 2 }}>
                <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#ecfdf5', color: '#059669', display: 'grid', placeItems: 'center' }}>
                  <CheckCircleOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    Completed
                  </Typography>
                  <Typography variant="h5" sx={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em', color: '#059669' }}>
                    {String(metrics.completed).padStart(2, '0')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Inline Dropdown Panel for New Task */}
        <Collapse in={panelMode === 'new'} unmountOnExit>
          <Box sx={{ mb: 2.25 }}>{renderInlineTaskForm()}</Box>
        </Collapse>

        {/* Task List */}
        <Card
          variant="outlined"
          sx={{
            borderRadius: '14px',
            overflow: 'hidden',
            boxShadow: cardShadow,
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
              All Tasks
            </Typography>
            <Chip label={`${filteredTasks.length} records`} size="small" variant="outlined" sx={{ fontWeight: 600 }} />
          </Box>

          {loading ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <CircularProgress size={28} />
            </Box>
          ) : filteredTasks.length === 0 ? (
            <Box sx={{ py: 6, px: 2, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {tasks.length === 0
                  ? 'No tasks created yet. Click "+ New Task" to assign one.'
                  : 'No tasks match your search or filter criteria.'}
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ whiteSpace: 'nowrap', minWidth: 820 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Task</TableCell>
                    <TableCell>Assigned To</TableCell>
                    <TableCell>Due Date</TableCell>
                    <TableCell>Documents</TableCell>
                    <TableCell>Priority</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredTasks.map((t) => {
                    const isOverdue = t.status !== 'Completed' && Boolean(t.dueDate) && t.dueDate < todayIso;
                    const isExpanded = panelMode === 'edit' && editingId === t.id;
                    return (
                      <React.Fragment key={t.id}>
                        <TableRow
                          hover
                          sx={{
                            bgcolor: isExpanded
                              ? mode === 'dark'
                                ? 'rgba(59,130,246,0.08)'
                                : '#f5f8ff'
                              : undefined,
                          }}
                        >
                          <TableCell>
                            <Box>
                              <Typography variant="body2" fontWeight={600}>
                                {t.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                #{t.taskNumber}
                                {t.description ? ` · ${t.description.slice(0, 48)}${t.description.length > 48 ? '…' : ''}` : ''}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell>{resolveStaffName(t.assigneeId, t.assigneeName)}</TableCell>
                          <TableCell>
                            <Typography
                              variant="body2"
                              sx={{
                                color: isOverdue ? 'error.main' : 'text.primary',
                                fontWeight: isOverdue ? 700 : 400,
                              }}
                            >
                              {formatDueDate(t.dueDate)}
                              {isOverdue ? ' · Overdue' : ''}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {t.documents.length > 0 ? (
                              <Chip label={`${t.documents.length} attached`} size="small" color="primary" variant="outlined" />
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusPill label={t.priority} tone={priorityTone(t.priority)} />
                          </TableCell>
                          <TableCell>
                            <StatusPill label={t.status} tone={statusTone(t.status)} />
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant={isExpanded ? 'contained' : 'outlined'}
                              endIcon={isExpanded ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                              onClick={() => openPanel(t)}
                              aria-expanded={isExpanded}
                            >
                              {isExpanded ? 'Collapse' : 'View / Edit'}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow>
                            <TableCell colSpan={7} sx={{ p: 2, whiteSpace: 'normal', bgcolor: mode === 'dark' ? 'rgba(15, 23, 42, 0.35)' : '#fafbfe' }}>
                              {renderInlineTaskForm()}
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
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
              Showing {filteredTasks.length} of {tasks.length} tasks
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Staff synced from Staff Management ({activeStaff.length} active)
            </Typography>
          </Box>
        </Card>
      </Box>
    </ThemeProvider>
  );
};

export default TaskManagementPage;

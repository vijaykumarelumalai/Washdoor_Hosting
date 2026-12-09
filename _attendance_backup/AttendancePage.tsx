import * as React from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Typography, Card, CardContent, CardHeader, Chip, CircularProgress,
  Tab, Tabs, TabList, TabPanel, Button, Select, Input, Grid, Link,
  Alert, Dialog, DialogContent, DialogTitle, DialogActions, Avatar,
  Fab, SpeedDial, SpeedDialAction, SpeedDialIcon, MenuItem,
  ToggleButton, ToggleButtonGroup, ToggleButtonGroupContext, Badge
} from '@mui/material';
import { AppButton } from '@/components/ui/AppButton';
import { StatusChip } from '@/components/ui/StatusChip';
import { theme } from '@/theme/theme';

const statusColors = {
  Present: { bg: '#dcfce7', color: '#15803d' },
  Absent: { bg: '#fee2e2', color: '#b91c1c' },
  Late: { bg: '#fef3c7', color: '#b45309' },
  'On Leave': { bg: '#e2e8f0', color: '#64748b' },
  'Weekly Off': { bg: '#e0f7fa', color: '#0284c7' },
  Holiday: { bg: '#f3e8ff', color: '#8b5cf6' },
  'Half Day': { bg: '#f1f5f9', color: '#475569' },
};

export const AttendancePage = () => {
  const [value, setValue] = React.useState<'dashboard' | 'employee' | 'tracking' | 'shift' | 'leave' | 'reports' | 'settings'>('dashboard');
  const [dateFilter, setDateFilter] = React.useState<string>('');
  const [searchQuery, setSearchQuery] = React.useState<string>('');

  const stats = [
    { label: 'Total Employees', value: '128', subtitle: 'Active', color: '#3b82f6' },
    { label: 'Present Today', value: '87', subtitle: '68%', color: '#10b981' },
    { label: 'Absent', value: '15', subtitle: '12%', color: '#ef4444' },
    { label: 'Late Arrival', value: '12', subtitle: '9.4%', color: '#f59e0b' },
    { label: 'On Leave', value: '8', subtitle: '6.3%', color: '#8b5cf6' },
  ];

  const employeeRows = [
    { id: 1, name: 'John Doe', empId: 'EMP-001', department: 'Housekeeping', status: 'Present', checkIn: '09:00', checkOut: '18:00', lateMinutes: 0 },
    { id: 2, name: 'Jane Smith', empId: 'EMP-002', department: 'Front Office', status: 'Absent', checkIn: '-', checkOut: '-', lateMinutes: 0 },
    { id: 3, name: 'Bob Wilson', empId: 'EMP-003', department: 'Kitchen', status: 'Late', checkIn: '10:15', checkOut: '18:00', lateMinutes: 25 },
    { id: 4, name: 'Alice Brown', empId: 'EMP-004', department: 'Housekeeping', status: 'Present', checkIn: '08:55', checkOut: '17:50', lateMinutes: 0 },
    { id: 5, name: 'Charlie Davis', empId: 'EMP-005', department: 'Front Office', status: 'On Leave', checkIn: '-', checkOut: '-', lateMinutes: 0 },
  ];

  const lateArrivalNotifications = [
    { employee: 'Bob Wilson', time: '10:15', severity: 'warning' },
    { employee: 'Alice Brown', time: '10:45', severity: 'info' },
  ];

  const leaveBalances = [
    { type: 'Casual', used: 2, total: 12, remaining: 10 },
    { type: 'Sick', used: 1, total: 15, remaining: 14 },
    { type: 'Medical', used: 0, total: 8, remaining: 8 },
    { type: 'Vacation', used: 5, total: 20, remaining: 15 },
  ];

  const shiftConfigs = [
    { id: 1, name: 'Day Shift', start: '08:00', end: '16:00', employees: 45 },
    { id: 2, name: 'Night Shift', start: '20:00', end: '04:00', employees: 22 },
    { id: 3, name: 'Morning Shift', start: '07:00', end: '15:00', employees: 38 },
  ];

  const reportsData = [
    { period: 'This Month', attendanceRate: '94.5%', late: '87', absent: '12' },
    { period: 'Last Month', attendanceRate: '92.3%', late: '95', absent: '18' },
    { period: 'This Year', attendanceRate: '91.8%', late: '842', absent: '420' },
  ];

  return (
    <Box sx={{ px: 3, py: 4 }}>
      <Typography variant="h4" sx={{ mb: 4, display: 'flex', alignItems: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 6v6l4 2"></path>
        </svg>
        Attendance Dashboard
      </Typography>

      <Tabs
        value={value}
        onChange={(e, v) => setValue(v)}
        sx={{ mb: 4, borderRadius: 12 }}
        indicatorColor="primary"
        textColor="primary"
        variant="fullWidth"
      >
        <Tab label="Dashboard" />
        <Tab label="Employee Attendance" />
        <Tab label="Attendance Tracking" />
        <Tab label="Shift Management" />
        <Tab label="Leave Management" />
        <Tab label="Reports" />
        <Tab label="Settings" />
      </Tabs>

      {/* ---- TAB 1: DASHBOARD ---- */}
      {value === 'dashboard' && (
        <Box sx={{ mb: 4 }}>
          <Grid container spacing={3}>
            {stats.map((stat, i) => (
              <Grid item xs={12} sm={6} md={4} key={i}>
                <Card sx={{ borderRadius: 12, padding: 3, textAlign: 'center', background: '#f8fafc' }}>
                  <CardHeader sx={{ display: 'flex', alignItems: 'center', justifyContent: 'between', mb: 2, borderRadius: 8 }}>
                    <Box sx={{ flexGrow: 1 }}>
                      <Typography variant="subtitle2" color="text.secondary">{stat.label}</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 600, color: stat.color }}>{stat.value}</Typography>
                    </Box>
                    <Chip label={stat.label.split(' ')[0]} sx={{ bg: '#64748b', color: '#64748b' }} />
                  </CardHeader>
                  <CardContent>
                    <Box sx={{ pt: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        {stat.label === 'Total Employees' ? 'Active employees' : stat.label.toLowerCase()}
                      </Typography>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>

          <Box sx={{ mt: 4, borderRadius: 12, background: '#f8fafc', p: 3 }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 600, display: 'flex', alignItems: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M12 6v6l4 2"></path>
              </svg>
              Attendance Overview
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={4}>
                <Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#e2e8f0', textAlign: 'center' }}>
                  <Typography variant="body1" fontWeight={600}>Present Rate</Typography>
                  <Typography variant="h5" sx={{ color: '#10b981', fontWeight: 700 }}>68%</Typography>
                </Box>
              </Grid>
              <Grid item xs={12} md={4}>
                <Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#fef3c7', textAlign: 'center' }}>
                  <Typography variant="body1" fontWeight={600}>Late Arrivals</Typography>
                  <Typography variant="h5" sx={{ color: '#b45309', fontWeight: 700 }}>9.4%</Typography>
                </Box>
              </Grid>
              <Grid item xs={12} md={4}>
                <Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#fee2e2', textAlign: 'center' }}>
                  <Typography variant="body1" fontWeight={600}>On Leave</Typography>
                  <Typography variant="h5" sx={{ color: '#b91c1c', fontWeight: 700 }}>6.3%</Typography>
                </Box>
              </Grid>
            </Grid>
          </Box>
        </Box>
      )}

      {/* ---- TAB 2: EMPLOYEE ATTENDANCE ---- */}
      {value === 'employee' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="20 6 9 17 20 22"/>
            </svg>
            Employee Attendance Register
          </Typography>

          <Box sx={{ mb: 3 }}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={3}>
                <Input
                  placeholder="Search employee name or ID"
                  sx={{ borderRadius: 6, height: 40 }}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </Grid>
              <Grid item xs={12} sm={3}>
                <Select
                  native
                  sx={{ borderRadius: 6, height: 40, width: '100%' }}
                >
                  <option value="All">All Departments</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="Front Office">Front Office</option>
                  <option value="Kitchen">Kitchen</option>
                  <option value="Admin">Admin</option>
                </Select>
              </Grid>
              <Grid item xs={12} sm={2}>
                <Select
                  native
                  sx={{ borderRadius: 6, height: 40, width: '100%' }}
                >
                  <option value="All">All Status</option>
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Late">Late</option>
                </Select>
              </Grid>
              <Grid item xs={12} sm={2} sx={{ pt: 2, alignSelf: 'flex-end' }}>
                <AppButton variant="outlined" size="small">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14"/>
                  </svg>
                  Export CSV
                </AppButton>
              </Grid>
            </Grid>
          </Box>

          <TableContainer component={Box} sx={{ borderRadius: 12, overflow: 'auto' }}>
            <Table sx={{ minWidth: 700 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Employee Name</TableCell>
                  <TableCell align="center">Employee ID</TableCell>
                  <TableCell align="center">Department</TableCell>
                  <TableCell align="center">Status</TableCell>
                  <TableCell align="center">Check-in</TableCell>
                  <TableCell align="center">Check-out</TableCell>
                  <TableCell align="center">Late (min)</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {employeeRows.map((row) => (
                  <TableRow key={row.id} sx={{ borderBottom: '1px solid #eee', background: row.status === 'Present' ? '#f0fdfa' : row.status === 'Absent' ? '#fef2f2' : '#fef3c7' }}>
                    <TableCell>{row.name}</TableCell>
                    <TableCell align="center">{row.empId}</TableCell>
                    <TableCell align="center">{row.department}</TableCell>
                    <TableCell align="center"><StatusChip status={row.status} /></TableCell>
                    <TableCell align="center">{row.checkIn}</TableCell>
                    <TableCell align="center">{row.checkOut}</TableCell>
                    <TableCell align="center">{row.lateMinutes}</TableCell>
                    <TableCell align="center">Actions</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* ---- TAB 3: ATTENDANCE TRACKING ---- */}
      {value === 'tracking' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v4m0 12-8-8m8-8 8 8M4.93 4.93l2.83 2.83m8.98 1.06l-2.83 2.83M12 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4"/>
              <line x1="12" y1="10" x2="12" y2="14"/>
              <line x1="12" y1="6" x2="12" y2="10"/>
            </svg>
            Attendance Tracking
          </Typography>

          <Card sx={{ borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Today's Working Hours</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item><Typography variant="h5" sx={{ fontWeight: 700, color: '#3b82f6' }}>8 hours 45 min</Typography><Typography variant="caption" color="text.secondary">Scheduled</Typography></Grid>
                <Grid item><Typography variant="h5" sx={{ fontWeight: 700, color: '#10b981' }}>8 hours 20 min</Typography><Typography variant="caption" color="text.secondary">Completed</Typography></Grid>
                <Grid item><Typography variant="h5" sx={{ fontWeight: 700, color: '#f59e0b' }}>25 min</Typography><Typography variant="caption" color="text.secondary">Break Time</Typography></Grid>
              </Grid>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3, borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Punctuality Summary</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} md={4}><Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#dcfce7' }}><Typography variant="body1" fontWeight={600}>On Time</Typography><Typography variant="h5" sx={{ color: '#15803d', fontWeight: 700 }}>78%</Typography></Box></Grid>
                <Grid item xs={12} md={4}><Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#fef3c7' }}><Typography variant="body1" fontWeight={600}>Late</Typography><Typography variant="h5" sx={{ color: '#b45309', fontWeight: 700 }}>15%</Typography></Box></Grid>
                <Grid item xs={12} md={4}><Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#fee2e2' }}><Typography variant="body1" fontWeight={600}>Early Departure</Typography><Typography variant="h5" sx={{ color: '#b91c1c', fontWeight: 700 }}>7%</Typography></Box></Grid>
              </Grid>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3, borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Late Arrivals Today</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                {lateArrivalNotifications.map((notif) => (
                  <Box key={notif.employee} sx={{ px: 3, py: 2, borderRadius: 8, background: notif.severity === 'warning' ? '#fef3c7' : '#e0f7fa', display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Chip label={notif.employee} sx={{ color: notif.severity === 'warning' ? '#b45309' : '#059669' }} />
                    <Typography variant="subtitle2" color="text.primary">{notif.time}</Typography>
                    <Typography variant="caption" color="text.secondary">{notif.severity}</Typography>
                  </Box>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ---- TAB 4: SHIFT MANAGEMENT ---- */}
      {value === 'shift' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2"/>
              <line x1="7" y1="9" x2="17" y2="9"/>
              <line x1="7" y1="13" x2="13" y2="13"/>
            </svg>
            Shift Management
          </Typography>

          <Card sx={{ borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Create Shift</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} sm={6}><Input placeholder="Shift name" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Start time (HH:MM)" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="End time (HH:MM)" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40 }}><option value="">Department</option><option value="Housekeeping">Housekeeping</option><option value="Front Office">Front Office</option><option value="Kitchen">Kitchen</option></Select></Grid>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40 }}><option value="">Employee</option><option value="John Doe">John Doe</option><option value="Jane Smith">Jane Smith</option></Select></Grid>
                <Grid item xs={12} sm={6} sx={{ pt: 2, alignSelf: 'flex-end' }}><AppButton variant="contained" sx={{ width: '100%' }}>Create Shift</AppButton></Grid>
              </Grid>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3, borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Active Shifts</Typography></CardHeader>
            <CardContent>
              <TableContainer component={Box} sx={{ borderRadius: 8 }}>
                <Table sx={{ minWidth: 500 }}>
                  <TableHead><TableRow><TableCell>Shift</TableCell><TableCell>Timing</TableCell><TableCell>Assigned Employees</TableCell><TableCell>Actions</TableCell></TableRow></TableHead>
                  <TableBody>{shiftConfigs.map((shift) => (
                    <TableRow key={shift.id} sx={{ borderBottom: '1px solid #eee' }}>
                      <TableCell>{shift.name}</TableCell>
                      <TableCell>{shift.start} - {shift.end}</TableCell>
                      <TableCell>{shift.employees}</TableCell>
                      <TableCell><AppButton size="small">Edit</AppButton></TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ---- TAB 5: LEAVE MANAGEMENT ---- */}
      {value === 'leave' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 12a8 8 0 0 0 8 8v4a2 2 0 0 1-2 2 2 2 0 0 1-2 2h-4"/>
              <path d="M18 15l-3-3l-2-2l-2 2l-2-2l-3 3"/>
            </svg>
            Leave Management
          </Typography>

          <Card sx={{ borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Apply Leave</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40, width: '100%' }}><option value="Casual">Casual Leave</option><option value="Sick">Sick Leave</option><option value="Medical">Medical</option><option value="Vacation">Vacation</option></Select></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Number of days" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40, width: '100%' }}><option value="">Reason</option><option value="Personal">Personal</option><option value="Medical">Medical</option><option value="Vacation">Vacation</option></Select></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Start date" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="End date" sx={{ borderRadius: 6, height: 40 }} /></Grid>
                <Grid item xs={12} sm={6} sx={{ pt: 2, alignSelf: 'flex-end' }}><AppButton variant="contained" sx={{ width: '100%' }}>Submit Application</AppButton></Grid>
              </Grid>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3, borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Leave Balances</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>{leaveBalances.map((balance) => (
                <Grid item xs={12} md={3} key={balance.type}><Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#e0f7fa', textAlign: 'center' }}><Typography variant="h5" sx={{ color: '#0284c7', fontWeight: 700 }}>{balance.remaining}</Typography><Typography variant="caption" color="text.secondary">{balance.type}</Typography></Box></Grid>
              ))}</Grid>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ---- TAB 6: REPORTS ---- */}
      {value === 'reports' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            Attendance Reports
          </Typography>

          <Box sx={{ mb: 3 }}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={4}><Select native sx={{ borderRadius: 6, height: 40, width: '100%' }}><option value="daily">Daily Report</option><option value="weekly">Weekly Report</option><option value="monthly">Monthly Report</option><option value="employee">Employee-wise</option><option value="branch">Branch-wise</option></Select></Grid>
              <Grid item xs={12} sm={4}><Select native sx={{ borderRadius: 6, height: 40, width: '100%' }}><option value="all">All Branches</option><option value="ranch1">Ranipet</option><option value="ranch2">Chennai</option><option value="ranch3">Bangalore</option></Select></Grid>
              <Grid item xs={12} sm={4} sx={{ pt: 2, alignSelf: 'flex-end' }}><AppButton variant="contained" sx={{ width: '100%' }}>Generate Report</AppButton></Grid>
            </Grid>
          </Box>

          <Card sx={{ borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Monthly Attendance Summary</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>{reportsData.map((report) => (
                <Grid item xs={12} md={3} key={report.period}><Box sx={{ px: 3, py: 2, borderRadius: 8, background: '#dcfce7', textAlign: 'center' }}><Typography variant="h5" sx={{ color: '#10b981', fontWeight: 700 }}>{report.attendanceRate}</Typography><Typography variant="caption" color="text.secondary">Attendance Rate</Typography></Box></Grid>
              ))}</Grid>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ---- TAB 7: SETTINGS ---- */}
      {value === 'settings' && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
            System Settings
          </Typography>

          <Card sx={{ borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Working Hours & Rules</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} sm={6}><Input placeholder="Standard working hours" sx={{ borderRadius: 6, height: 40 }} defaultValue="8 hours" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Grace period (minutes)" sx={{ borderRadius: 6, height: 40 }} defaultValue="15" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Late arrival threshold" sx={{ borderRadius: 6, height: 40 }} defaultValue="15 minutes" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Early departure threshold" sx={{ borderRadius: 6, height: 40 }} defaultValue="15 minutes" /></Grid>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40 }}><option value="present">Standard</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option></Select></Grid>
                <Grid item xs={12} sm={6}><Select native sx={{ borderRadius: 6, height: 40 }}><option value="strict">Strict</option><option value="flexible">Flexible</option><option value="lenient">Lenient</option></Select></Grid>
              </Grid>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3, borderRadius: 12, p: 3 }}>
            <CardHeader><Typography variant="subtitle1" fontWeight={600}>Leave Policies</Typography></CardHeader>
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} sm={6}><Input placeholder="Max casual leave per year" sx={{ borderRadius: 6, height: 40 }} defaultValue="18" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Sick leave limit per month" sx={{ borderRadius: 6, height: 40 }} defaultValue="3" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Leave approval days" sx={{ borderRadius: 6, height: 40 }} defaultValue="2" /></Grid>
                <Grid item xs={12} sm={6}><Input placeholder="Half-day limit per month" sx={{ borderRadius: 6, height: 40 }} defaultValue="8" /></Grid>
              </Grid>
            </CardContent>
          </Card>
        </Box>
      )}
    </Box>
  );
};
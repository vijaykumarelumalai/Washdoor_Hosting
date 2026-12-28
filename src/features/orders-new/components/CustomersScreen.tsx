import React, { useMemo, useState } from 'react';
import {
  Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, InputAdornment, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { CustomerFormDialog } from './CustomerFormDialog';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PosCustomer } from '../types/orderTypes';

export interface CustomersScreenProps {
  store: OrdersNewStore;
}

const fullAddress = (c: PosCustomer): string =>
  [c.address, c.city, c.pincode].filter(Boolean).join(', ');

export const CustomersScreen: React.FC<CustomersScreenProps> = ({ store }) => {
  const [query, setQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<PosCustomer | null>(null);
  const [viewing, setViewing] = useState<PosCustomer | null>(null);
  const [deleting, setDeleting] = useState<PosCustomer | null>(null);

  const [widths, setWidths] = useState([250, 130, 300, 130, 290]);

  const startResize = (i: number) => (e: React.MouseEvent): void => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = widths[i];
    const move = (ev: MouseEvent): void =>
      setWidths((prev) =>
        prev.map((w, k) => (k === i ? Math.max(90, startWidth + ev.clientX - startX) : w))
      );
    const up = (): void => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.customers.filter((c) =>
      `${c.name} ${c.phone} ${fullAddress(c)} ${c.membershipId ?? ''}`.toLowerCase().includes(q)
    );
  }, [query, store.customers]);

  const openForm = (customer: PosCustomer | null): void => {
    setEditing(customer);
    setIsFormOpen(true);
  };

  const details: [string, string | number | undefined][] = viewing
    ? [
        ['Mobile', viewing.phone],
        ['Alternative phone', viewing.altPhone],
        ['Email', viewing.email],
        ['Date of birth', viewing.dob],
        ['Customer type', viewing.customerType],
        ['Address', fullAddress(viewing)],
        ...(viewing.additionalAddresses ?? []).map(
          (a): [string, string] => [a.label, [a.addressLine, a.city, a.pincode].filter(Boolean).join(', ')]
        ),
        ['Company', viewing.companyName],
        ['GST number', viewing.gstNumber],
        ['Communication', viewing.communicationPreference],
        ['Language', viewing.preferredLanguage],
        ['Classification', viewing.classification],
        ['Status', viewing.customerStatus],
        ['Service zone', viewing.serviceZone],
        ['Membership ID', viewing.membershipId],
        ['Price list', viewing.priceList],
        ['Order preference', viewing.orderPreference],
        ['Discount (%)', viewing.defaultDiscountPercent],
        ['Credit limit', viewing.creditLimit],
        ['Internal comments', viewing.internalComments],
      ]
    : [];

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.5} sx={{ mb: 2 }}>
        <Typography variant="h5" fontWeight={700}>
          Customers
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <TextField
            size="small"
            placeholder="Search name, mobile or address"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => openForm(null)}>
            Add customer
          </Button>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer>
          <Table aria-label="Customers list" sx={{ tableLayout: 'fixed', minWidth: 1000 }}>
            <TableHead sx={{ bgcolor: '#f5f9ff' }}>
              <TableRow>
                {['Customer', 'Type', 'Address', 'Status', 'Actions'].map((label, i) => (
                  <TableCell
                    key={label}
                    align={label === 'Actions' ? 'center' : 'left'}
                    sx={{ width: widths[i], position: 'relative', fontWeight: 700 }}
                  >
                    {label}
                    {i < 4 && (
                      <Box
                        onMouseDown={startResize(i)}
                        sx={{ position: 'absolute', right: 0, top: 8, bottom: 8, width: 6, cursor: 'col-resize', borderRight: '2px solid #d0d7e2', '&:hover': { borderColor: '#1976D2' } }}
                      />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.phone} hover>
                  <TableCell>
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      <Avatar sx={{ width: 36, height: 36, bgcolor: '#eef4ff', color: '#1976D2', fontWeight: 700 }}>
                        {c.name.charAt(0).toUpperCase()}
                      </Avatar>
                      <Box>
                        <Typography variant="body2" fontWeight={700}>{c.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{c.phone}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" color="primary" variant="outlined" label={c.customerType ?? 'Regular'} />
                  </TableCell>
                  <TableCell sx={{ maxWidth: 260 }}>
                    <Typography variant="body2" color="text.secondary" noWrap title={fullAddress(c)}>
                      {fullAddress(c) || '-'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={c.customerStatus === 'Blocked' ? 'error' : c.customerStatus === 'Inactive' ? 'default' : 'success'}
                      label={c.customerStatus ?? 'Active'}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center', alignItems: 'center' }}>
                      <Tooltip title="View">
                        <IconButton size="small" color="primary" aria-label="View" onClick={() => setViewing(c)}>
                          <VisibilityOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit">
                        <IconButton size="small" aria-label="Edit" onClick={() => openForm(c)}>
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton size="small" color="error" aria-label="Delete" onClick={() => setDeleting(c)}>
                          <DeleteOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Button
                        size="small"
                        variant="contained"
                        sx={{ whiteSpace: 'nowrap' }}
                        onClick={() => {
                          store.selectCustomerForOrder(c);
                          store.setActiveScreen('new-order');
                        }}
                      >
                        Use in order
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                    {store.customers.length === 0 ? 'No saved customers' : 'No matching customers'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} fullWidth maxWidth="sm">
        <DialogTitle fontWeight={700}>{viewing?.name}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={1.5}>
            {details.map(([label, value], i) => (
              <Grid key={i} size={{ xs: 6 }}>
                <Typography variant="caption" color="text.secondary">{label}</Typography>
                <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                  {value === undefined || value === '' ? '-' : value}
                </Typography>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewing(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete customer?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {deleting?.name} ({deleting?.phone}) will be removed.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              if (deleting) store.deleteCustomer(deleting.phone);
              setDeleting(null);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <CustomerFormDialog
        open={isFormOpen}
        initialCustomer={editing}
        onClose={() => {
          setIsFormOpen(false);
          setEditing(null);
        }}
        onSave={(customer) =>
          editing ? store.updateCustomer(editing.phone, customer) : store.addCustomer(customer)
        }
      />
    </Box>
  );
};
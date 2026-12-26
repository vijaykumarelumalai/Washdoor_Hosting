import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import SearchIcon from '@mui/icons-material/Search';
import { CustomerFormDialog } from './CustomerFormDialog';
import type { OrdersNewStore } from '../hooks/useOrdersNewStore';
import type { PosCustomer } from '../types/orderTypes';

export interface CustomersScreenProps {
  store: OrdersNewStore;
}

export const CustomersScreen: React.FC<CustomersScreenProps> = ({ store }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<PosCustomer | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return store.customers;
    return store.customers.filter((c) =>
      `${c.name} ${c.phone} ${c.address ?? ''} ${c.city ?? ''} ${c.membershipId ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [searchQuery, store.customers]);

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <Typography variant="h5" fontWeight={700}>
          Customers
        </Typography>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <TextField
            size="small"
            placeholder="Search name, mobile or address"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
          <Button
            variant="contained"
            startIcon={<PersonAddIcon />}
            onClick={() => {
              setEditingCustomer(null);
              setIsAddOpen(true);
            }}
          >
            Add customer
          </Button>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        {filteredCustomers.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 5, textAlign: 'center' }}
          >
            {store.customers.length === 0
              ? 'No saved customers'
              : 'No matching customers'}
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" aria-label="Customers list">
              <TableHead>
                <TableRow>
                  <TableCell>Name & Type</TableCell>
                  <TableCell>Mobile</TableCell>
                  <TableCell>Addresses</TableCell>
                  <TableCell>Classification & Zone</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCustomers.map((customer) => {
                  const extraCount = customer.additionalAddresses?.length ?? 0;
                  return (
                    <TableRow key={customer.phone} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={700}>
                          {customer.name}
                        </Typography>
                        <Stack direction="row" spacing={0.5} sx={{ mt: 0.25 }}>
                          <Chip
                            label={customer.customerType ?? 'Regular'}
                            size="small"
                            variant="outlined"
                          />
                          {customer.membershipId && (
                            <Chip
                              label={customer.membershipId}
                              size="small"
                              color="primary"
                              variant="outlined"
                            />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{customer.phone}</Typography>
                        {customer.altPhone && (
                          <Typography variant="caption" color="text.secondary">
                            Alt: {customer.altPhone}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {[customer.address, customer.city, customer.pincode]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </Typography>
                        {extraCount > 0 && (
                          <Chip
                            label={`+${extraCount} additional`}
                            size="small"
                            sx={{ mt: 0.5 }}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {customer.classification ?? 'Regular Customer'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {customer.serviceZone || customer.customerStatus || 'Active'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<EditOutlinedIcon fontSize="small" />}
                            onClick={() => {
                              setEditingCustomer(customer);
                              setIsAddOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            onClick={() => {
                              store.selectCustomerForOrder(customer);
                              store.setActiveScreen('new-order');
                            }}
                          >
                            Use in order
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <CustomerFormDialog
        open={isAddOpen}
        initialCustomer={editingCustomer}
        onClose={() => {
          setIsAddOpen(false);
          setEditingCustomer(null);
        }}
        onSave={(customer) =>
          editingCustomer
            ? store.updateCustomer(editingCustomer.phone, customer)
            : store.addCustomer(customer)
        }
      />
    </Box>
  );
};

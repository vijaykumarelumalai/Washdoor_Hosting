import React, { useState } from 'react';
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AssignmentIcon from '@mui/icons-material/Assignment';
import GroupIcon from '@mui/icons-material/Group';
import SettingsIcon from '@mui/icons-material/Settings';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import { useLanguage } from '@/context/LanguageContext';
import { useOrdersNewStore } from '../hooks/useOrdersNewStore';
import type { OrdersNewScreenId } from '../types/orderTypes';
import { CustomersScreen } from './CustomersScreen';
import { NewOrderScreen } from './NewOrderScreen';
import { OrdersListScreen } from './OrdersListScreen';
import { ServiceRatesScreen } from './ServiceRatesScreen';
import '../styles/ordersNewPrint.css';

export interface OrdersNewModuleProps {
  currencySymbol?: string;
}

const SCREEN_TABS: ReadonlyArray<{
  id: OrdersNewScreenId;
  labelKey: string;
  fallback: string;
  icon: React.ReactElement;
}> = [
  {
    id: 'new-order',
    labelKey: 'btn_new_order',
    fallback: 'New Order',
    icon: <ShoppingBagIcon fontSize="small" />,
  },
  {
    id: 'orders-pos',
    labelKey: 'nav_orders_pos',
    fallback: 'Orders & POS',
    icon: <AssignmentIcon fontSize="small" />,
  },
  {
    id: 'customers',
    labelKey: 'customers',
    fallback: 'Customers',
    icon: <GroupIcon fontSize="small" />,
  },
  {
    id: 'service-rates',
    labelKey: 'service_rates',
    fallback: 'Service Rates',
    icon: <SettingsIcon fontSize="small" />,
  },
];

export const OrdersNewModule: React.FC<OrdersNewModuleProps> = ({
  currencySymbol = '₹',
}) => {
  const { t } = useLanguage();
  const store = useOrdersNewStore();
  const [customItemSignal, setCustomItemSignal] = useState(0);

  const getBadgeCount = (id: OrdersNewScreenId): number | null => {
    if (id === 'new-order' && store.cart.length > 0) {
      return store.cart.reduce((sum, l) => sum + l.qty, 0);
    }
    if (id === 'orders-pos' && store.orders.length > 0) {
      return store.orders.length;
    }
    if (id === 'customers' && store.customers.length > 0) {
      return store.customers.length;
    }
    return null;
  };

  return (
    <Box sx={{ px: { xs: 1, sm: 2 }, pb: 4 }}>
      <Paper
        variant="outlined"
        sx={{
          p: 1.25,
          mb: 2.5,
          borderRadius: 2.5,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          bgcolor: 'background.paper',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{
            p: 0.5,
            borderRadius: 2,
            bgcolor: '#f1f5f9',
          }}
        >
          {SCREEN_TABS.map((tab) => {
            const isActive = store.activeScreen === tab.id;
            const count = getBadgeCount(tab.id);
            return (
              <Button
                key={tab.id}
                variant={isActive ? 'contained' : 'text'}
                startIcon={tab.icon}
                onClick={() => store.setActiveScreen(tab.id)}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  borderRadius: 1.5,
                  px: 2,
                  py: 0.85,
                  color: isActive ? 'primary.contrastText' : 'text.primary',
                  boxShadow: isActive ? 1 : 0,
                }}
              >
                <Typography component="span" variant="body2" fontWeight={700}>
                  {t(tab.labelKey, tab.fallback)}
                </Typography>
                {count !== null && (
                  <Chip
                    label={count}
                    size="small"
                    sx={{
                      ml: 1,
                      height: 20,
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      bgcolor: isActive ? 'rgba(255,255,255,0.22)' : 'background.paper',
                      color: isActive ? 'primary.contrastText' : 'primary.main',
                    }}
                  />
                )}
              </Button>
            );
          })}
        </Stack>

        {store.activeScreen === 'new-order' && (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 1.25,
              ml: 'auto',
            }}
          >
            <Button
              variant="text"
              onClick={() => store.setActiveScreen('new-order')}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                color: 'text.primary',
              }}
            >
              New order
            </Button>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => setCustomItemSignal((n) => n + 1)}
              sx={{ fontWeight: 700 }}
            >
              Custom item
            </Button>
          </Box>
        )}
      </Paper>

      {store.activeScreen === 'new-order' && (
        <NewOrderScreen
          store={store}
          currencySymbol={currencySymbol}
          customItemSignal={customItemSignal}
        />
      )}
      {store.activeScreen === 'orders-pos' && (
        <OrdersListScreen store={store} currencySymbol={currencySymbol} />
      )}
      {store.activeScreen === 'customers' && (
        <CustomersScreen store={store} />
      )}
      {store.activeScreen === 'service-rates' && (
        <ServiceRatesScreen store={store} currencySymbol={currencySymbol} />
      )}
    </Box>
  );
};

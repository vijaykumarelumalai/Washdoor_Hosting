import { ThemeProvider } from '@mui/material/styles';
import { modernTheme } from '../styles/modernTheme';
import React from 'react';
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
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
  editingOrder?: any | null;
  embeddedEditOnly?: boolean;
  onSaveEditedOrder?: (updatedOrder: any) => void;
  onCloseEdit?: () => void;
  showToast?: (msg: string) => void;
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
  editingOrder = null,
  embeddedEditOnly = false,
  onSaveEditedOrder,
  onCloseEdit,
  showToast,
}) => {
  const { t } = useLanguage();
  const store = useOrdersNewStore();

  if (embeddedEditOnly) {
    return (
      <ThemeProvider theme={modernTheme}>
        <Box sx={{ p: { xs: 1, sm: 2 } }}>
          <NewOrderScreen
            store={store}
            currencySymbol={currencySymbol}
            editingOrder={editingOrder}
            onSaveEditedOrder={onSaveEditedOrder}
            onCloseEdit={onCloseEdit}
            showToast={showToast}
          />
        </Box>
      </ThemeProvider>
    );
  }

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
    <ThemeProvider theme={modernTheme}><Box sx={{ px: { xs: 1, sm: 2 }, pb: 4 }}>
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
                sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '999px', px: 2.5, py: 1, border: '1px solid', borderColor: isActive ? 'transparent' : '#e2e8f0', background: isActive ? 'linear-gradient(135deg, #1d4ed8, #0ea5e9)' : '#ffffff', color: isActive ? '#ffffff' : '#64748b', boxShadow: isActive ? '0 6px 14px rgba(29, 78, 216, 0.35)' : 'none', transform: isActive ? 'translateY(-2px)' : 'none', transition: 'transform 0.2s ease, box-shadow 0.2s ease', '& .MuiButton-startIcon': { animation: isActive ? 'tabIcon 1.2s ease-in-out infinite' : 'none', transition: 'transform 0.25s ease' }, '&:hover:not(:active)': { transform: 'translateY(-2px)' }, '&:hover .MuiButton-startIcon': { transform: isActive ? 'none' : 'rotate(-12deg) scale(1.2)' }, '&:active': { transform: 'scale(0.95)' }, '@keyframes tabIcon': { '0%, 100%': { transform: 'translateY(0) scale(1)' }, '50%': { transform: 'translateY(-3px) scale(1.15)' } }, position: 'relative', overflow: 'hidden', '&::after': { content: '""', position: 'absolute', top: 0, bottom: 0, left: 0, width: '35%', pointerEvents: 'none', display: isActive ? 'block' : 'none', background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.55), transparent)', animation: 'tabShine 1.8s ease-in-out infinite', '@media (prefers-reduced-motion: reduce)': { display: 'none' } }, '@keyframes tabShine': { from: { transform: 'translateX(-120%)' }, to: { transform: 'translateX(320%)' } }, animation: isActive ? 'tabPop 0.45s ease' : 'none', '@keyframes tabPop': { '0%': { transform: 'scale(0.85)' }, '60%': { transform: 'translateY(-4px) scale(1.08)' }, '100%': { transform: 'translateY(-2px) scale(1)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' }, '&:hover': { background: isActive ? 'linear-gradient(135deg, #1e40af, #0284c7)' : '#eff6ff', color: isActive ? '#ffffff' : '#1d4ed8' } }}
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
                      bgcolor: isActive ? '#ffffff' : '#f1f5f9',
                      color: isActive ? '#1d4ed8' : '#64748b',
                    }}
                  />
                )}
              </Button>
            );
          })}
        </Stack>

      </Paper>

      {store.activeScreen === 'new-order' && (
        <NewOrderScreen
          store={store}
          currencySymbol={currencySymbol}
          editingOrder={editingOrder}
          onSaveEditedOrder={onSaveEditedOrder}
          onCloseEdit={onCloseEdit}
          showToast={showToast}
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
    </Box></ThemeProvider>
  );
};

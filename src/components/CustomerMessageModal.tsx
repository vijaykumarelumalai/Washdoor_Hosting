import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  TextField,
  MenuItem,
  Button,
  Chip,
  Stack,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import {
  loadCustomerTemplates,
  upsertCustomerTemplate,
  formatCustomerTemplateMessage,
  CustomerMessageTemplate,
} from '@/utils/customerMessageTemplates';

interface CustomerMessageModalProps {
  isOpen: boolean;
  order: any;
  currencySymbol?: string;
  onClose: () => void;
  showToast?: (msg: string) => void;
}

export default function CustomerMessageModal({
  isOpen,
  order,
  currencySymbol = '₹',
  onClose,
  showToast,
}: CustomerMessageModalProps) {
  const [templates, setTemplates] = useState<CustomerMessageTemplate[]>(() => loadCustomerTemplates());
  const [selectedTplId, setSelectedTplId] = useState<string>('');
  const [messageText, setMessageText] = useState<string>('');

  const orderNum = order?.order_number || order?.order_id || order?.work_number || order?.id || 'ORDER';
  const customerName = order?.customer_name || order?.customer?.customer_name || 'Walk-in Customer';
  const mobileNumber = String(order?.mobile_number || order?.phone || order?.customer?.phone_number || '').trim();
  const deliveryAddress = String(order?.delivery_address || order?.customer?.address || 'Counter Walk-In').trim();
  const status = String(order?.status || order?.order_status || 'Order Received');
  const weightKg = String(order?.weight_kg ?? order?.weight ?? '5');
  const grandTotal = Number(order?.total_amount || order?.grand_total || order?.bill_amount || order?.amount || 0);

  useEffect(() => {
    if (!isOpen || !order) return;
    const loaded = loadCustomerTemplates();
    setTemplates(loaded);
    const matchingTpl =
      loaded.find((t) => t.statusKey.toLowerCase() === status.toLowerCase()) || loaded[0];
    if (matchingTpl) {
      setSelectedTplId(matchingTpl.id);
      setMessageText(
        formatCustomerTemplateMessage(matchingTpl.body, {
          orderId: orderNum,
          customerName,
          weightKg,
          amount: `${currencySymbol}${grandTotal.toFixed(2)}`,
          status,
        })
      );
    }
  }, [isOpen, order, orderNum, customerName, weightKg, grandTotal, currencySymbol, status]);

  if (!isOpen || !order) return null;

  const handleOpenWhatsApp = () => {
    const cleanPhone = mobileNumber.replace(/\D/g, '');
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showToast?.(`✅ WhatsApp alert ready for ${customerName}!`);
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      sx={{
        '& .MuiDialog-paper': {
          m: { xs: 1, sm: 2.5 },
          width: { xs: 'calc(100% - 16px)', sm: '100%' },
          maxHeight: { xs: '92vh', sm: '90vh' },
          borderRadius: { xs: 2, sm: 3 },
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      <DialogTitle
        sx={{
          px: { xs: 2, sm: 3 },
          py: { xs: 1.5, sm: 2 },
          borderBottom: '1px solid #e2e8f0',
          bgcolor: '#ffffff',
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography
            variant="subtitle1"
            fontWeight={800}
            sx={{ fontSize: { xs: '0.98rem', sm: '1.1rem' }, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            💬 Customer Message
          </Typography>
          <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ flexShrink: 0 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          <Chip label={orderNum} size="small" color="primary" variant="outlined" sx={{ fontWeight: 700, height: 22 }} />
          <Chip label={`● ${status}`} size="small" variant="outlined" sx={{ fontWeight: 600, height: 22 }} />
        </Stack>
      </DialogTitle>

      <DialogContent
        sx={{
          px: { xs: 2, sm: 3 },
          pt: { xs: '16px !important', sm: '20px !important' },
          pb: { xs: '18px !important', sm: '22px !important' },
          bgcolor: '#f8fafc',
          overflowY: 'auto',
          flex: 1,
        }}
      >
        <Stack spacing={2.25}>
          {/* Customer Info Strip */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', sm: 'center' },
              gap: 1.5,
              p: 2,
              borderRadius: 2,
              bgcolor: '#ffffff',
              border: '1px solid #e2e8f0',
            }}
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 0.25 }}>
                {customerName}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', wordBreak: 'break-word', lineHeight: 1.5 }}
              >
                📱 {mobileNumber || 'Not provided'} • {deliveryAddress}
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              color="success"
              onClick={handleOpenWhatsApp}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                flexShrink: 0,
                whiteSpace: 'nowrap',
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              💬 WhatsApp Customer
            </Button>
          </Box>

          {/* Message Template Selector */}
          <Box sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2, bgcolor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <Stack spacing={2.25}>
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}
                >
                  Message Template
                </Typography>
                <TextField
                  fullWidth
                  select
                  size="small"
                  value={selectedTplId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedTplId(id);
                    const tpl = templates.find((t) => t.id === id);
                    if (tpl) {
                      setMessageText(
                        formatCustomerTemplateMessage(tpl.body, {
                          orderId: orderNum,
                          customerName,
                          weightKg,
                          amount: `${currencySymbol}${grandTotal.toFixed(2)}`,
                          status,
                        })
                      );
                    }
                  }}
                >
                  {templates.map((t) => (
                    <MenuItem key={t.id} value={t.id}>
                      {t.name}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>

              {/* Editable Message Body */}
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}
                >
                  Automated WhatsApp &amp; SMS Template
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={4}
                  size="small"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Type or customize customer message..."
                  sx={{
                    '& .MuiInputBase-root': { p: 1.5 },
                    '& textarea': {
                      minHeight: '88px !important',
                      border: 'none !important',
                      boxShadow: 'none !important',
                      outline: 'none !important',
                      p: '0 !important',
                    },
                  }}
                />
              </Box>
            </Stack>
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: { xs: 2, sm: 3 },
          py: { xs: 1.5, sm: 2 },
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', sm: 'center' },
          gap: 1.25,
          borderTop: '1px solid #e2e8f0',
          bgcolor: '#ffffff',
          flexShrink: 0,
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, auto)' },
            gap: 1,
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          <Button
            size="small"
            variant="contained"
            color="success"
            onClick={() => {
              handleOpenWhatsApp();
              onClose();
            }}
            sx={{ textTransform: 'none', fontWeight: 700, minHeight: { xs: 40, sm: 34 } }}
          >
            Send WhatsApp Alert
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              showToast?.(`📱 SMS alert sent to ${customerName}!`);
              onClose();
            }}
            sx={{ textTransform: 'none', fontWeight: 700, minHeight: { xs: 40, sm: 34 } }}
          >
            Send SMS Alert
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              if (!messageText.trim()) return;
              const updated = upsertCustomerTemplate({
                name: `Custom (${status})`,
                statusKey: status,
                body: messageText.trim(),
              });
              setTemplates(updated);
              showToast?.('✅ Saved as reusable customer message template!');
            }}
            sx={{ textTransform: 'none', fontWeight: 700, minHeight: { xs: 40, sm: 34 } }}
          >
            + Save as Template
          </Button>
        </Box>

        <Button
          size="small"
          onClick={onClose}
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            minHeight: { xs: 38, sm: 34 },
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

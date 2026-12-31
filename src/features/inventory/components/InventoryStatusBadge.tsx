import React from 'react';
import { Box, Typography, useTheme } from '@mui/material';

export const InventoryStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const getColors = () => {
    if (/Out of Stock|Expired|Damaged|Rejected|Written Off|Inactive/i.test(status)) {
      return { bg: isDark ? 'rgba(248, 113, 113, 0.16)' : '#fce5e4', fg: isDark ? '#fca5a5' : '#ad403d' };
    }
    if (/Low|Pending|Near Expiry|Partial|Reorder Due/i.test(status)) {
      return { bg: isDark ? 'rgba(251, 191, 36, 0.16)' : '#fff1d7', fg: isDark ? '#fcd34d' : '#a4680b' };
    }
    if (/Completed|Active|In Stock|Approved|Verified|Received/i.test(status)) {
      return { bg: isDark ? 'rgba(74, 222, 128, 0.16)' : '#e2f4eb', fg: isDark ? '#86efac' : '#22704d' };
    }
    if (/Dispatched|Request|Transfer|Inward|Purchase/i.test(status)) {
      return { bg: isDark ? 'rgba(96, 165, 250, 0.16)' : '#e3f0fb', fg: isDark ? '#93c5fd' : '#2c6b99' };
    }
    return { bg: isDark ? 'rgba(148, 163, 184, 0.16)' : '#edf1f4', fg: isDark ? '#cbd5e1' : '#617482' };
  };

  const { bg, fg } = getColors();

  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, borderRadius: '20px', px: 1.25, py: 0.35, backgroundColor: bg, color: fg, whiteSpace: 'nowrap' }}>
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'currentColor', flexShrink: 0 }} />
      <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.74rem', lineHeight: 1.2 }}>{status}</Typography>
    </Box>
  );
};

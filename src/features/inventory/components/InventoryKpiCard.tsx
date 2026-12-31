import React from 'react';
import { Box, Card, Typography, useTheme } from '@mui/material';

interface InventoryKpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  tone?: 'default' | 'warning' | 'error' | 'success';
  onClick?: () => void;
}

export const InventoryKpiCard: React.FC<InventoryKpiCardProps> = ({
  label,
  value,
  icon,
  tone = 'default',
  onClick,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const tones = {
    default: { bg: isDark ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff', fg: isDark ? '#60a5fa' : '#2563eb' },
    warning: { bg: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fffbeb', fg: isDark ? '#fbbf24' : '#d97706' },
    error: { bg: isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2', fg: isDark ? '#f87171' : '#dc2626' },
    success: { bg: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5', fg: isDark ? '#34d399' : '#059669' },
  }[tone];

  return (
    <Card
      variant="outlined"
      onClick={onClick}
      sx={{
        px: 2,
        py: 1.65,
        borderRadius: '14px',
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        cursor: onClick ? 'pointer' : 'default',
        boxShadow: isDark ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)',
        transition: 'border-color 0.15s ease, transform 0.15s ease',
        '&:hover': onClick ? { borderColor: 'primary.main', transform: 'translateY(-1px)' } : undefined,
      }}
    >
      <Box
        sx={{
          width: 40,
          height: 40,
          borderRadius: '12px',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
          bgcolor: tones.bg,
          color: tones.fg,
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="caption"
          color="text.secondary"
          fontWeight={500}
          sx={{ display: 'block', lineHeight: 1.2, mb: 0.35 }}
        >
          {label}
        </Typography>
        <Typography
          variant="h6"
          fontWeight={800}
          sx={{
            lineHeight: 1.15,
            fontSize: '1.35rem',
            color:
              tone === 'success'
                ? tones.fg
                : tone === 'error'
                  ? tones.fg
                  : tone === 'warning'
                    ? tones.fg
                    : 'text.primary',
          }}
        >
          {value}
        </Typography>
      </Box>
    </Card>
  );
};

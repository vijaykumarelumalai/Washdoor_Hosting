import React from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';

export interface QuantityStepperProps {
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
}

export const QuantityStepper: React.FC<QuantityStepperProps> = ({
  value,
  onChange,
  min = 0,
  max = 999,
}) => {
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '999px', p: '2px',
        bgcolor: 'background.paper',
      }}
    >
      <IconButton aria-label="Decrease" size="small" sx={{ width: 26, height: 26 }}
        disabled={value <= min}
        onClick={(e) => {
          e.stopPropagation();
          onChange(Math.max(min, value - 1));
        }}
      >
        <RemoveIcon sx={{ fontSize: 16 }} />
      </IconButton>
      <Typography
        variant="body2"
        sx={{ minWidth: 22, textAlign: 'center', fontWeight: 600, fontSize: '0.82rem' }}
      >
        {value}
      </Typography>
      <IconButton aria-label="Increase" size="small" sx={{ width: 26, height: 26, bgcolor: '#1d4ed8', color: '#ffffff', '&:hover': { bgcolor: '#1e40af' } }}
        disabled={value >= max}
        onClick={(e) => {
          e.stopPropagation();
          onChange(Math.min(max, value + 1));
        }}
      >
        <AddIcon sx={{ fontSize: 16 }} />
      </IconButton>
    </Box>
  );
};

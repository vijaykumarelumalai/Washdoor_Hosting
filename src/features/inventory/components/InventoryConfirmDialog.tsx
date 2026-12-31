import React from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

interface InventoryConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmColor?: 'primary' | 'error' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export const InventoryConfirmDialog: React.FC<InventoryConfirmDialogProps> = ({
  open, title, message, confirmLabel = 'Confirm', confirmColor = 'primary', onConfirm, onCancel,
}) => (
  <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
    <DialogTitle>{title}</DialogTitle>
    <DialogContent><DialogContentText>{message}</DialogContentText></DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button variant="outlined" onClick={onCancel}>Cancel</Button>
      <Button variant="contained" color={confirmColor} onClick={onConfirm}>{confirmLabel}</Button>
    </DialogActions>
  </Dialog>
);

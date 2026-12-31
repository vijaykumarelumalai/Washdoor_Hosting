import React, { useState } from 'react';
import { Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { InventoryConfirmDialog } from '../components/InventoryConfirmDialog';
import { InventoryStatusBadge } from '../components/InventoryStatusBadge';
import { useInventory } from '../services/inventoryStore';
import type { InventoryCategory } from '../types/inventory.types';

export const CategoriesPage: React.FC = () => {
  const { categories, items, selectedBranch, permissions, saveCategory, deleteCategory, notify } = useInventory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryCategory | null>(null);
  const [selectedCatName, setSelectedCatName] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryCategory | null>(null);
  const [form, setForm] = useState({ name: '', description: '', status: 'Active' as 'Active' | 'Inactive' });

  const openCreate = () => { setEditing(null); setForm({ name: '', description: '', status: 'Active' }); setDialogOpen(true); };
  const openEdit = (cat: InventoryCategory) => { setEditing(cat); setForm({ name: cat.name, description: cat.description, status: cat.status }); setDialogOpen(true); };
  const handleSave = (e: React.FormEvent) => { e.preventDefault(); try { saveCategory(form, editing?.id); setDialogOpen(false); } catch (err) { notify((err as Error).message, 'error'); } };

  const catItems = selectedCatName ? items.filter((i) => i.category === selectedCatName && (!selectedBranch || i.branch === selectedBranch)) : [];

  return (
    <Box>
      {permissions.canCreateItem && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Add Category</Button></Box>}
      <Grid container spacing={2}>
        {categories.map((cat) => {
          const count = items.filter((i) => i.category === cat.name && (!selectedBranch || i.branch === selectedBranch)).length;
          return (
            <Grid key={cat.id} size={{ xs: 12, sm: 6, md: 4 }}>
              <Card variant="outlined" sx={{ borderRadius: '14px', height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardContent sx={{ flex: 1 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={1.5}>
                    <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: 'action.hover', color: 'primary.main', display: 'grid', placeItems: 'center' }}><CategoryOutlinedIcon fontSize="small" /></Box>
                    <InventoryStatusBadge status={cat.status} />
                  </Stack>
                  <Typography variant="subtitle1" fontWeight={700} gutterBottom>{cat.name}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{cat.description}</Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>{count} {count === 1 ? 'item' : 'items'} in scope</Typography>
                </CardContent>
                <Divider />
                <Box sx={{ px: 2, py: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Button size="small" onClick={() => setSelectedCatName(cat.name)}>View Items</Button>
                  <Stack direction="row" spacing={0.5}>
                    {permissions.canEditItem && <IconButton size="small" onClick={() => openEdit(cat)}><EditOutlinedIcon fontSize="small" /></IconButton>}
                    {permissions.canDeleteItem && <IconButton size="small" color="error" onClick={() => setDeleteTarget(cat)}><DeleteOutlinedIcon fontSize="small" /></IconButton>}
                  </Stack>
                </Box>
              </Card>
            </Grid>
          );
        })}
      </Grid>
      <Dialog open={Boolean(selectedCatName)} onClose={() => setSelectedCatName(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Items in "{selectedCatName}"</DialogTitle>
        <DialogContent dividers>
          {catItems.length === 0 ? <Typography variant="body2" color="text.secondary">No items assigned to this category in the selected branch.</Typography> : (
            <Stack spacing={1.25}>{catItems.map((i) => <Box key={i.id} sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Box><Typography variant="body2" fontWeight={600}>{i.name}</Typography><Typography variant="caption" color="text.secondary">{i.sku} · {i.branch}</Typography></Box><Typography variant="body2" fontWeight={700}>{i.stock} {i.unit}</Typography></Box>)}</Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setSelectedCatName(null)}>Close</Button></DialogActions>
      </Dialog>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editing ? 'Edit Category' : 'Create Category'}</DialogTitle>
        <form onSubmit={handleSave}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField label="Category Name" required fullWidth size="small" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <TextField label="Description" required fullWidth multiline rows={3} size="small" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <TextField select label="Status" fullWidth size="small" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}><MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem></TextField>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}><Button variant="outlined" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Save</Button></DialogActions>
        </form>
      </Dialog>
      <InventoryConfirmDialog open={Boolean(deleteTarget)} title="Delete Category" message={`Delete category "${deleteTarget?.name}"?`} confirmLabel="Delete" confirmColor="error" onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) deleteCategory(deleteTarget.id); setDeleteTarget(null); }} />
    </Box>
  );
};

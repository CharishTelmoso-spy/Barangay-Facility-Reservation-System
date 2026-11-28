import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, IconButton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper as MuiPaper, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField as MuiTextField,
} from '@mui/material';
import {
  Add as AddIcon, Edit as EditIcon, Delete as DeleteIcon, Search as SearchIcon,
  LocalShipping as ShippingIcon, CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { MOCK_EQUIPMENT } from '../../mockData';

const EquipmentList = () => {
  const [equipment, setEquipment] = useState(MOCK_EQUIPMENT);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', type: '', qty: '', rate: '' });

  const filtered = equipment.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    e.type.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = () => { setEditing(null); setForm({ name: '', type: '', qty: '', rate: '' }); setOpen(true); };
  const handleEdit = (e) => { setEditing(e); setForm({ name: e.name, type: e.type, qty: e.qty, rate: e.rate }); setOpen(true); };
  const handleDelete = (id) => { setEquipment(equipment.filter(e => e.id !== id)); };

  const handleSave = () => {
    if (editing) {
      setEquipment(equipment.map(e => e.id === editing.id ? { ...e, ...form } : e));
    } else {
      const newId = Math.max(...equipment.map(e => e.id), 0) + 1;
      setEquipment([...equipment, { ...form, id: newId, available: true }]);
    }
    setOpen(false);
  };

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Equipment Management</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            placeholder="Search equipment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            InputProps={{ startAdornment: <SearchIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
            sx={{ width: 300 }}
          />
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Add Equipment
          </Button>
        </Box>
      </Box>

      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 750 }}>
          <TableHead>
            <TableRow>
              <TableCell>Image</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Qty Available</TableCell>
              <TableCell>Rate (per unit)</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((e) => (
              <TableRow key={e.id} hover>
                <TableCell component="th" scope="row">
                  <img src={e.image} alt={e.name} sx={{ width: 48, height: 48, borderRadius: 2, objectFit: 'cover' }} />
                </TableCell>
                <TableCell>{e.name}</TableCell>
                <TableCell>{e.type}</TableCell>
                <TableCell>{e.qty}</TableCell>
                <TableCell>₱{e.rate}</TableCell>
                <TableCell>
                  <IconButton size="small" onClick={() => handleEdit(e)}><EditIcon /></IconButton>
                  <IconButton size="small" color="error" onClick={() => handleDelete(e.id)}><DeleteIcon /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                  No equipment found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ py: 2 }}>{editing ? 'Edit Equipment' : 'Add Equipment'}</DialogTitle>
        <DialogContent sx={{ py: 1 }}>
          <MuiTextField
            fullWidth label="Equipment Name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} margin="normal" />
          <MuiTextField
            fullWidth label="Type (e.g. Furniture, Audio)" value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })} margin="normal" />
          <MuiTextField
            fullWidth label="Quantity" type="number" value={form.qty}
            onChange={(e) => setForm({ ...form, qty: e.target.value })} margin="normal" />
          <MuiTextField
            fullWidth label="Rate (per unit)" type="number" value={form.rate}
            onChange={(e) => setForm({ ...form, rate: e.target.value })} margin="normal" />
        </DialogContent>
        <DialogActions sx={{ py: 1 }}>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default EquipmentList;

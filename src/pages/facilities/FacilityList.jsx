import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, IconButton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper as MuiPaper, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField as MuiTextField,
} from '@mui/material';
import {
  Add as AddIcon, Edit as EditIcon, Delete as DeleteIcon, Search as SearchIcon,
  Visibility as VisibilityIcon, CalendarMonth as CalendarIcon, CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { Link } from 'react-router-dom';
import { MOCK_FACILITIES } from '../../mockData';
import { StatusBadge } from '../../components/common';

const FacilityList = () => {
  const [facilities, setFacilities] = useState(MOCK_FACILITIES);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', type: '', capacity: '', rate: '' });

  const filtered = facilities.filter(f =>
    f.name.toLowerCase().includes(search.toLowerCase()) ||
    f.type.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = () => { setEditing(null); setForm({ name: '', type: '', capacity: '', rate: '' }); setOpen(true); };
  const handleEdit = (f) => { setEditing(f); setForm({ name: f.name, type: f.type, capacity: f.capacity, rate: f.rate }); setOpen(true); };
  const handleDelete = (id) => { setFacilities(facilities.filter(f => f.id !== id)); };

  const handleSave = () => {
    if (editing) {
      setFacilities(facilities.map(f => f.id === editing.id ? { ...f, ...form } : f));
    } else {
      const newId = Math.max(...facilities.map(f => f.id), 0) + 1;
      setFacilities([...facilities, { ...form, id: newId, available: true }]);
    }
    setOpen(false);
  };

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Facility Management</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            placeholder="Search facilities..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            InputProps={{ startAdornment: <SearchIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
            sx={{ width: 300 }}
          />
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd} disabled={editing?.role !== 'admin' && editing?.role !== 'staff' ? false : false}>
            Add Facility
          </Button>
        </Box>
      </Box>

      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 700 }}>
          <TableHead>
            <TableRow>
              <TableCell>Image</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Capacity</TableCell>
              <TableCell>Rate (per use)</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((f) => (
              <TableRow key={f.id} hover>
                <TableCell component="th" scope="row">
                  <img src={f.image} alt={f.name} sx={{ width: 48, height: 48, borderRadius: 2, objectFit: 'cover' }} />
                </TableCell>
                <TableCell>{f.name}</TableCell>
                <TableCell>{f.type}</TableCell>
                <TableCell>{f.capacity}</TableCell>
                <TableCell>₱{f.rate}</TableCell>
                <TableCell><StatusBadge status={f.available ? 'Confirmed' : 'Cancelled'} /></TableCell>
                <TableCell>
                  <IconButton size="small" onClick={() => handleEdit(f)}><EditIcon /></IconButton>
                  <IconButton size="small" color="error" onClick={() => handleDelete(f.id)}><DeleteIcon /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                  No facilities found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ py: 2 }}>{editing ? 'Edit Facility' : 'Add Facility'}</DialogTitle>
        <DialogContent sx={{ py: 1 }}>
          <MuiTextField
            fullWidth
            label="Facility Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            margin="normal"
          />
          <MuiTextField
            fullWidth
            label="Type (e.g. Function Hall, Basketball Court)"
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            margin="normal"
          />
          <MuiTextField
            fullWidth
            label="Capacity"
            type="number"
            value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: e.target.value })}
            margin="normal"
          />
          <MuiTextField
            fullWidth
            label="Rate (per use)"
            type="number"
            value={form.rate}
            onChange={(e) => setForm({ ...form, rate: e.target.value })}
            margin="normal"
          />
        </DialogContent>
        <DialogActions sx={{ py: 1 }}>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default FacilityList;

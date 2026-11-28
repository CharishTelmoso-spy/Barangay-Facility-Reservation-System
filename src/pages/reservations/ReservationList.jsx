import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, IconButton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper as MuiPaper, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField as MuiTextField, Alert, Link as MuiLink,
} from '@mui/material';
import {
  Add as AddIcon, Edit as EditIcon, Delete as DeleteIcon, Search as SearchIcon,
  Visibility as VisibilityIcon, CalendarMonth as CalendarIcon, CheckCircle as CheckCircleIcon,
  Warning as WarningIcon, AttachMoney as MoneyIcon,
} from '@mui/icons-material';
import { Link } from 'react-router-dom';
import { MOCK_RESERVATIONS } from '../../mockData';
import { StatusBadge } from '../../components/common';

const ReservationList = () => {
  const [reservations, setReservations] = useState(MOCK_RESERVATIONS);
  const [search, setSearch] = useState('');

  const filtered = reservations.filter(r =>
    r.facilityName.toLowerCase().includes(search.toLowerCase()) ||
    r.purpose.toLowerCase().includes(search.toLowerCase()) ||
    r.status.toLowerCase().includes(search.toLowerCase())
  );

  const handleConfirm = (id) => {
    setReservations(reservations.map(r => r.id === id ? { ...r, status: 'Confirmed', orNumber: `OR-2026-${String(id).padStart(3, '0')}` } : r));
  };

  const handleCancel = (id) => {
    setReservations(reservations.map(r => r.id === id ? { ...r, status: 'Cancelled' } : r));
  };

  const canConfirm = (r) => r.status === 'Pending Payment';

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Reservation Management</Typography>
        <TextField
          placeholder="Search reservations..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          InputProps={{ startAdornment: <SearchIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          sx={{ width: 300 }}
        />
      </Box>

      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 850 }}>
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Facility</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Time Slot</TableCell>
              <TableCell>Purpose</TableCell>
              <TableCell>Payment</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell component="th" scope="row">#{r.id}</TableCell>
                <TableCell>{r.facilityName}</TableCell>
                <TableCell>{r.date}</TableCell>
                <TableCell>{r.timeSlot}</TableCell>
                <TableCell>{r.purpose}</TableCell>
                <TableCell>₱{r.payment}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell>
                  <IconButton size="small" component={Link} to={`/reservations/${r.id}`}><VisibilityIcon /></IconButton>
                  {canConfirm(r) && (
                    <IconButton size="small" color="success" onClick={() => handleConfirm(r.id)} title="Confirm Payment"><CheckCircleIcon /></IconButton>
                  )}
                  {r.status !== 'Cancelled' && (
                    <IconButton size="small" color="error" onClick={() => handleCancel(r.id)} title="Cancel"><DeleteIcon /></IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                  No reservations found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default ReservationList;

import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Select, MenuItem, Chip, Stack,
  Alert, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper as MuiPaper,
} from '@mui/material';
import { CalendarMonth as CalendarIcon, LocalShipping as ShippingIcon, AttachMoney as MoneyIcon, AssignmentIcon } from '@mui/icons-material';
import { MOCK_EQUIPMENT, MOCK_FACILITIES } from '../../mockData';

const EquipmentRental = () => {
  const [reservationId, setReservationId] = useState('');
  const [rentals, setRentals] = useState([]);
  const [error, setError] = useState(null);

  const handleAdd = () => {
    if (!reservationId) { setError('Please enter a reservation ID.'); return; }
    setError(null);
  };

  return (
    <Box sx={{ my: 2, maxWidth: 800, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Record Equipment Rental</Typography>
        <Chip label="Staff only" size="small" color="info" />
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box component="form" onSubmit={(e) => { e.preventDefault(); handleAdd(); }} noValidate sx={{ mb: 4 }}>
        <TextField
          fullWidth
          label="Reservation ID"
          value={reservationId}
          onChange={(e) => setReservationId(e.target.value)}
          InputProps={{ startAdornment: <AssignmentIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          sx={{ mb: 2 }}
        />
        <Button type="submit" variant="contained" startIcon={<ShippingIcon />}>
          Link Equipment to Reservation
        </Button>
      </Box>

      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 2 }}>Available Equipment</Typography>
      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 650 }}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Qty Available</TableCell>
              <TableCell>Rate (per unit)</TableCell>
              <TableCell>Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {MOCK_EQUIPMENT.map((e) => (
              <TableRow key={e.id} hover>
                <TableCell component="th" scope="row">{e.name}</TableCell>
                <TableCell>{e.type}</TableCell>
                <TableCell>{e.qty}</TableCell>
                <TableCell>₱{e.rate}</TableCell>
                <TableCell>
                  <Button size="small" variant="outlined" startIcon={<ShippingIcon />}>
                    Rent
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default EquipmentRental;

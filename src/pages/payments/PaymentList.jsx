import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, IconButton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper as MuiPaper, Chip, Select, MenuItem,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, AttachMoney as MoneyIcon, CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';

const PaymentList = () => {
  const [payments, setPayments] = useState([
    { id: 1, reservationId: 101, orNumber: 'OR-2026-001', amount: 1000, type: 'Facility Fee', status: 'Paid', date: '2026-12-05' },
    { id: 2, reservationId: 102, orNumber: 'OR-2026-002', amount: 1500, type: 'Facility Fee', status: 'Pending', date: '2026-12-07' },
    { id: 3, reservationId: 101, orNumber: 'DEP-2026-001', amount: 500, type: 'Security Deposit', status: 'Paid', date: '2026-12-05' },
  ]);
  const [search, setSearch] = useState('');

  const filtered = payments.filter(p =>
    p.orNumber.toLowerCase().includes(search.toLowerCase()) ||
    p.type.toLowerCase().includes(search.toLowerCase()) ||
    p.reservationId.toString().includes(search)
  );

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Payments & Security Deposits</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            placeholder="Search payments..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            InputProps={{ startAdornment: <SearchIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
            sx={{ width: 300 }}
          />
          <Button variant="contained" startIcon={<AddIcon />}>Record Payment</Button>
        </Box>
      </Box>

      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 750 }}>
          <TableHead>
            <TableRow>
              <TableCell>OR / Deposit No.</TableCell>
              <TableCell>Reservation</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell component="th" scope="row">{p.orNumber}</TableCell>
                <TableCell>#{p.reservationId}</TableCell>
                <TableCell>{p.type}</TableCell>
                <TableCell>₱{p.amount}</TableCell>
                <TableCell>{p.date}</TableCell>
                <TableCell><Chip label={p.status} size="small" color={p.status === 'Paid' ? 'success' : 'warning'} /></TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                  No payment records found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default PaymentList;

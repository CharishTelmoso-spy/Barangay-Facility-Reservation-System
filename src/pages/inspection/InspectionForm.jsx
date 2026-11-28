import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Select, MenuItem, Stack, Alert,
  Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper as MuiPaper,
} from '@mui/material';
import { CheckCircle as CheckCircleIcon, LocalShipping as ShippingIcon, Warning as WarningIcon, AttachMoney as MoneyIcon, AssignmentIcon } from '@mui/icons-material';

const InspectionForm = () => {
  const [form, setForm] = useState({
    reservationId: '', facilityCondition: '', equipmentCondition: '',
    missingItems: '', damagedItems: '', depositRefund: 'full',
  });
  const [error, setError] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.reservationId || !form.facilityCondition || !form.equipmentCondition) {
      setError('Please fill in all required fields.');
      return;
    }
    setError(null);
    alert('Inspection report recorded successfully.');
  };

  return (
    <Box sx={{ my: 2, maxWidth: 700, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Facility & Equipment Inspection</Typography>
        <Chip label="Staff action" size="small" color="info" />
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <form onSubmit={handleSubmit} noValidate>
        <Stack spacing={2}>
          <TextField
            required
            fullWidth
            label="Reservation ID"
            value={form.reservationId}
            onChange={(e) => setForm({ ...form, reservationId: e.target.value })}
            InputProps={{ startAdornment: <AssignmentIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          />
          <TextField
            required
            fullWidth
            label="Facility Condition After Event"
            multiline
            rows={3}
            value={form.facilityCondition}
            onChange={(e) => setForm({ ...form, facilityCondition: e.target.value })}
          />
          <TextField
            required
            fullWidth
            label="Equipment Condition After Event"
            multiline
            rows={3}
            value={form.equipmentCondition}
            onChange={(e) => setForm({ ...form, equipmentCondition: e.target.value })}
          />
          <TextField
            fullWidth
            label="Missing Items (if any)"
            value={form.missingItems}
            onChange={(e) => setForm({ ...form, missingItems: e.target.value })}
          />
          <TextField
            fullWidth
            label="Damaged Items (if any)"
            value={form.damagedItems}
            onChange={(e) => setForm({ ...form, damagedItems: e.target.value })}
          />
          <TextField
            select
            fullWidth
            label="Deposit Refund Decision"
            value={form.depositRefund}
            onChange={(e) => setForm({ ...form, depositRefund: e.target.value })}
          >
            <MenuItem value="full">Full Refund (no damage)</MenuItem>
            <MenuItem value="partial">Partial Refund (damage deduction)</MenuItem>
            <MenuItem value="none">No Refund (major damage/loss)</MenuItem>
          </TextField>

          <Button type="submit" variant="contained" fullWidth size="large" startIcon={<CheckCircleIcon />}>
            Record Inspection Report
          </Button>
        </Stack>
      </form>

      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>Refund Outcomes</Typography>
        <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
          <Table sx={{ minWidth: 500 }}>
            <TableHead>
              <TableRow>
                <TableCell>Condition</TableCell>
                <TableCell>Refund</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell>Facility & equipment intact</TableCell>
                <TableCell><Chip label="Full refund" color="success" size="small" /></TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Minor damage</TableCell>
                <TableCell><Chip label="Partial refund" color="warning" size="small" /></TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Missing / major damage</TableCell>
                <TableCell><Chip label="No refund" color="error" size="small" /></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
};

export default InspectionForm;

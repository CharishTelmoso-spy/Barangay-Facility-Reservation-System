import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Select, MenuItem, Stack, Alert, Chip,
} from '@mui/material';
import { Assignment as AssignmentIcon, CheckCircle as CheckCircleIcon, Person as PersonIcon, CloudUpload as CloudUploadIcon } from '@mui/icons-material';

const ResidencyUpload = () => {
  const [form, setForm] = useState({ name: '', address: '', idType: '', idNumber: '', file: null });
  const [error, setError] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name || !form.address || !form.idType || !form.idNumber || !form.file) {
      setError('Please complete all fields and upload proof of residency.');
      return;
    }
    setError(null);
    alert('Proof of residency submitted for verification.');
  };

  return (
    <Box sx={{ my: 2, maxWidth: 600, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Upload Proof of Residency</Typography>
        <Chip label="Resident" size="small" color="info" />
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <form onSubmit={handleSubmit} noValidate>
        <Stack spacing={2}>
          <TextField
            required fullWidth label="Full Name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            InputProps={{ startAdornment: <PersonIcon sx={{ color: 'text.disabled', mr: 1 }} /> }} />
          <TextField
            required fullWidth label="Barangay Address" value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Select
            required fullWidth label="ID Type" value={form.idType}
            onChange={(e) => setForm({ ...form, idType: e.target.value })}
          >
            <MenuItem value="">-- Select ID Type --</MenuItem>
            <MenuItem value="Barangay Clearance">Barangay Clearance</MenuItem>
            <MenuItem value="Voter's ID">Voter's ID</MenuItem>
            <MenuItem value="Utility Bill">Utility Bill</MenuItem>
            <MenuItem value="Other Government ID">Other Government ID</MenuItem>
          </Select>
          <TextField
            required fullWidth label="ID Number" value={form.idNumber}
            onChange={(e) => setForm({ ...form, idNumber: e.target.value })} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1 }}>
            <CloudUploadIcon sx={{ fontSize: 32, color: 'primary.main' }} />
            <Typography variant="body2">Upload scanned/photo copy of ID</Typography>
          </Box>
          <Button type="submit" variant="contained" fullWidth size="large" startIcon={<CheckCircleIcon />}>
            Submit for Verification
          </Button>
        </Stack>
      </form>
    </Box>
  );
};

export default ResidencyUpload;

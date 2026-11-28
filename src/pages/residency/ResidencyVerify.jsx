import React, { useState } from 'react';
import {
  Box, Paper, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper as MuiPaper, Chip, Button, TextField,
} from '@mui/material';
import { Search as SearchIcon, CheckCircle as CheckCircleIcon, Person as PersonIcon } from '@mui/icons-material';

const ResidencyVerify = () => {
  const [search, setSearch] = useState('');
  const records = [
    { id: 1, name: 'Juan Dela Cruz', address: 'Poblacion, Barangay X', idType: 'Barangay Clearance', status: 'Verified', date: '2026-11-20' },
    { id: 2, name: 'Maria Santos', address: 'Sitio Y, Barangay X', idType: "Voter's ID", status: 'Pending', date: '2026-11-25' },
    { id: 3, name: 'Pedro Reyes', address: 'Zone 3, Barangay X', idType: 'Utility Bill', status: 'Rejected', date: '2026-11-22' },
  ];
  const filtered = records.filter(r => r.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Verify Proof of Residency</Typography>
        <TextField
          placeholder="Search by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          InputProps={{ startAdornment: <SearchIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          sx={{ width: 300 }}
        />
      </Box>

      <TableContainer component={MuiPaper} sx={{ borderRadius: 2 }}>
        <Table sx={{ minWidth: 700 }}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Address</TableCell>
              <TableCell>ID Type</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Date Submitted</TableCell>
              <TableCell>Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell component="th" scope="row">{r.name}</TableCell>
                <TableCell>{r.address}</TableCell>
                <TableCell>{r.idType}</TableCell>
                <TableCell><Chip label={r.status} size="small" color={r.status === 'Verified' ? 'success' : r.status === 'Pending' ? 'warning' : 'error'} /></TableCell>
                <TableCell>{r.date}</TableCell>
                <TableCell>
                  <Button size="small" variant="outlined" startIcon={<CheckCircleIcon />}>
                    {r.status === 'Pending' ? 'Verify' : 'View'}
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

export default ResidencyVerify;

import React from 'react';
import { Box, Typography, Button, Chip } from '@mui/material';

const NotFound = () => (
  <Box sx={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
    <Typography variant="h4">404</Typography>
    <Typography variant="h6" sx={{ mt: 1, color: 'text.secondary' }}>Page not found</Typography>
    <Box sx={{ mt: 3 }}>
      <Button variant="contained" component="a" href="/dashboard">Return to Dashboard</Button>
    </Box>
  </Box>
);

export default NotFound;

import React from 'react';
import { Box, Typography } from '@mui/material';

const ResidencyStatus = () => (
  <Box sx={{ my: 2, maxWidth: 600, mx: 'auto' }}>
    <Typography variant="h4" component="h1">Residency Verification Status</Typography>
    <Typography color="text.secondary">View whether your submitted proof of residency has been checked and approved.</Typography>
  </Box>
);

export default ResidencyStatus;

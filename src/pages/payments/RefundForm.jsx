import React from 'react';
import { Box, Typography } from '@mui/material';

const RefundForm = () => (
  <Box sx={{ my: 2, maxWidth: 600, mx: 'auto' }}>
    <Typography variant="h4" component="h1">Security Deposit Refund</Typography>
    <Typography color="text.secondary">Record the cash refund of the security deposit after post-event inspection and applicable damage deductions.</Typography>
  </Box>
);

export default RefundForm;

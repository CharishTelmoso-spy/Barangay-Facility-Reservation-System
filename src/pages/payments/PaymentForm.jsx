import React from 'react';
import { Box, Typography } from '@mui/material';

const PaymentForm = () => (
  <Box sx={{ my: 2, maxWidth: 600, mx: 'auto' }}>
    <Typography variant="h4" component="h1">Record Payment</Typography>
    <Typography color="text.secondary">Record over-the-counter cash payment and Official Receipt number issued at the Barangay Hall.</Typography>
  </Box>
);

export default PaymentForm;

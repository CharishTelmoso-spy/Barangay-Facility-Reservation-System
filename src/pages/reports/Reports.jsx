import React from 'react';
import {
  Box, Paper, Typography, Grid, Card, CardContent, Chip, Button,
} from '@mui/material';
import { BarChart as BarChartIcon, AttachMoney as MoneyIcon, CalendarMonth as CalendarIcon } from '@mui/icons-material';

const Reports = () => (
  <Box sx={{ my: 2 }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
      <Typography variant="h4" component="h1">Reports</Typography>
      <Chip label="Administrator only" size="small" color="info" />
    </Box>

    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <Card sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
          <CardContent>
            <Box sx={{ p: 1.5, bgcolor: 'info.light', borderRadius: 2, mb: 2 }}><BarChartIcon /></Box>
            <Typography variant="h6" component="h3" sx={{ mb: 1 }}>Facility Usage Report</Typography>
            <Typography variant="body2" color="text.secondary" component="p" sx={{ mb: 2, flexGrow: 1 }}>
              View how often each facility is booked and used over time.
            </Typography>
            <Button size="small" variant="outlined" startIcon={<CalendarMonth />}>Generate Report</Button>
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12} md={6}>
        <Card sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
          <CardContent>
            <Box sx={{ p: 1.5, bgcolor: 'success.light', borderRadius: 2, mb: 2 }}><AttachMoney /></Box>
            <Typography variant="h6" component="h3" sx={{ mb: 1 }}>Rental Earnings Report</Typography>
            <Typography variant="body2" color="text.secondary" component="p" sx={{ mb: 2, flexGrow: 1 }}>
              View income from facility rentals and equipment rentals.
            </Typography>
            <Button size="small" variant="outlined" startIcon={<AttachMoney />}>Generate Report</Button>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  </Box>
);

export default Reports;

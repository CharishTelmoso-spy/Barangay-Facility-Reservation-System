import React from 'react';
import { Box, Typography, Button, Chip, Grid, Card, CardContent, Avatar } from '@mui/material';
import { CalendarMonth as CalendarIcon, CheckCircle as CheckCircleIcon, Warning as WarningIcon } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import { MOCK_FACILITIES } from '../../mockData';

const FacilityAvailability = () => {
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Check Facility Availability</Typography>
        <Box>
          <Typography variant="body2" color="text.secondary">
            Select a date to view available facilities and time slots.
          </Typography>
        </Box>
      </Box>

      <Box>
        <input
          type="date"
          defaultValue={new Date().toISOString().split('T')[0]}
          onChange={(e) => setDate(e.target.value)}
          sx={{ mb: 3 }}
        />
      </Box>

      <Grid container spacing={2}>
        {MOCK_FACILITIES.map((facility) => (
          <Grid item xs={12} sm={6} md={4} key={facility.id}>
            <Card sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent>
                <Box sx={{ mb: 2 }}>
                  <img src={facility.image} alt={facility.name} sx={{ width: '100%', height: 160, borderRadius: 2, objectFit: 'cover' }} />
                </Box>
                <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
                  {facility.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" component="p" sx={{ mb: 2 }}>
                  {facility.type} &bull; Capacity: {facility.capacity}
                </Typography>
                <Box sx={{ mb: 2 }}>
                  <Chip label={`₱${facility.rate} / use`} size="small" color="primary" />
                </Box>
                <Box sx={{ mt: 'auto' }}>
                  <Chip label={facility.available ? 'Available' : 'Unavailable'} size="small" color={facility.available ? 'success' : 'error'} />
                </Box>
              </CardContent>
              <Box sx={{ pt: 1 }}>
                <Button
                  fullWidth
                  variant="contained"
                  startIcon={<CalendarIcon />}
                  disabled={!facility.available}
                  component={Link}
                  to={`/reservations/add?facilityId=${facility.id}&date=${date}`}
                  sx={{ mt: 1 }}
                >
                  Reserve
                </Button>
              </Box>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Box sx={{ mt: 4, textAlign: 'center' }}>
        <Typography color="text.disabled" variant="body2">
          Available time slots: 8:00 AM - 12:00 PM, 1:00 PM - 5:00 PM
        </Typography>
      </Box>
    </Box>
  );
};

export default FacilityAvailability;

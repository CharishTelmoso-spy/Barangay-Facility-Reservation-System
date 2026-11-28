import React from 'react';
import {
  Box, Paper, Typography, Chip, Button, Grid, Card, CardContent, Divider,
  List, ListItem, ListItemIcon, ListItemText, IconButton,
} from '@mui/material';
import {
  CalendarMonth as CalendarIcon, AccessTime as AccessTimeIcon, Assignment as AssignmentIcon,
  AttachMoney as MoneyIcon, CheckCircle as CheckCircleIcon, Warning as WarningIcon,
  LocalShipping as ShippingIcon,
} from '@mui/icons-material';
import { Link, useParams } from 'react-router-dom';
import { MOCK_RESERVATIONS } from '../../mockData';
import { StatusBadge } from '../../components/common';

const ReservationDetail = () => {
  const { id } = useParams();
  const reservation = MOCK_RESERVATIONS.find(r => r.id === Number(id));

  if (!reservation) return (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <Typography variant="h6">Reservation not found</Typography>
      <Button component={Link} href="/reservations">Back to Reservations</Button>
    </Box>
  );

  return (
    <Box sx={{ my: 2, maxWidth: 700, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Reservation #{reservation.id}</Typography>
        <StatusBadge status={reservation.status} />
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <List>
                <ListItem>
                  <ListItemIcon><CalendarMonth /></ListItemIcon>
                  <ListItemText primary="Facility" secondary={reservation.facilityName} />
                </ListItem>
                <ListItem>
                  <ListItemIcon><CalendarMonth /></ListItemIcon>
                  <ListItemText primary="Date" secondary={reservation.date} />
                </ListItem>
                <ListItem>
                  <ListItemIcon><AccessTime /></ListItemIcon>
                  <ListItemText primary="Time Slot" secondary={reservation.timeSlot} />
                </ListItem>
                <ListItem>
                  <ListItemIcon><Assignment /></ListItemIcon>
                  <ListItemText primary="Purpose" secondary={reservation.purpose} />
                </ListItem>
              </List>
            </Grid>
            <Grid item xs={12} md={6}>
              <List>
                <ListItem>
                  <ListItemIcon><AttachMoney /></ListItemIcon>
                  <ListItemText primary="Facility Fee" secondary={`₱${reservation.payment}`} />
                </ListItem>
                {reservation.deposit && (
                  <ListItem>
                    <ListItemIcon><AttachMoney /></ListItemIcon>
                    <ListItemText primary="Security Deposit" secondary={`₱${reservation.deposit}`} />
                  </ListItem>
                )}
                <ListItem>
                  <ListItemIcon><CheckCircle /></ListItemIcon>
                  <ListItemText primary="Status" secondary={reservation.status} />
                </ListItem>
                {reservation.orNumber && (
                  <ListItem>
                    <ListItemIcon><CheckCircle /></ListItemIcon>
                    <ListItemText primary="Official Receipt" secondary={reservation.orNumber} />
                  </ListItem>
                )}
                {reservation.deadline && (
                  <ListItem>
                    <ListItemIcon><Warning /></ListItemIcon>
                    <ListItemText primary="Payment Deadline" secondary={reservation.deadline} />
                  </ListItem>
                )}
              </List>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Box sx={{ display: 'flex', gap: 2 }}>
        <Button variant="outlined" component={Link} href="/reservations">Back to List</Button>
        {reservation.status === 'Pending Payment' && (
          <Button variant="contained" color="error" onClick={() => {}}>Cancel Reservation</Button>
        )}
      </Box>
    </Box>
  );
};

export default ReservationDetail;

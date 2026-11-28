import React from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Chip,
} from '@mui/material';
import {
  CalendarMonth as CalendarIcon,
  Assignment as AssignmentIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  People as PeopleIcon,
  AttachMoney as MoneyIcon,
  BarChart as BarChartIcon,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';

const statusColor = {
  'Pending Payment': 'warning',
  Confirmed: 'success',
  Cancelled: 'default',
};

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role || 'resident';

  const cards = role === 'resident'
    ? [
        { title: 'Upcoming Reservations', value: '2', icon: <CalendarMonth />, color: 'info', path: '/reservations' },
        { title: 'Pending Payments', value: '1', icon: <Assignment />, color: 'warning', path: '/reservations' },
        { title: 'Rented Equipment', value: '0', icon: <Shipping />, color: 'secondary', path: '/equipment' },
      ]
    : role === 'staff'
      ? [
          { title: 'Pending Inspections', value: '3', icon: <CheckCircle />, color: 'warning', path: '/inspection' },
          { title: 'Today\'s Reservations', value: '5', icon: <CalendarMonth />, color: 'info', path: '/reservations' },
          { title: 'Equipment Check-outs', value: '12', icon: <Shipping />, color: 'secondary', path: '/equipment' },
        ]
      : [
          { title: 'Total Revenue', value: '₱48,500', icon: <MoneyIcon />, color: 'success', path: '/payments' },
          { title: 'Pending Refunds', value: '2', icon: <Warning />, color: 'warning', path: '/payments/refund' },
          { title: 'Facility Utilization', value: '78%', icon: <BarChartIcon />, color: 'info', path: '/reports' },
        ];

  const quickLinks =
    role === 'resident'
      ? [
          { label: 'Check Facility Availability', icon: <CalendarMonth />, path: '/facilities/availability' },
          { label: 'Submit New Reservation', icon: <CalendarMonth />, path: '/reservations/add' },
          { label: 'Rent Event Equipment', icon: <Shipping />, path: '/equipment' },
          { label: 'Upload Proof of Residency', icon: <People />, path: '/residency/upload' },
        ]
      : role === 'staff'
        ? [
            { label: 'Manage Facilities', icon: <Building />, path: '/facilities' },
            { label: 'View Reservations', icon: <Assignment />, path: '/reservations' },
            { label: 'Record Inspection', icon: <CheckCircle />, path: '/inspection' },
            { label: 'Equipment Management', icon: <Shipping />, path: '/equipment' },
          ]
        : [
            { label: 'Facility Management', icon: <Building />, path: '/facilities' },
            { label: 'Confirm Reservations', icon: <Assignment />, path: '/reservations' },
            { label: 'Record Payments', icon: <MoneyIcon />, path: '/payments/add' },
            { label: 'Verify Residency', icon: <People />, path: '/residency/verify' },
            { label: 'Generate Reports', icon: <BarChartIcon />, path: '/reports' },
          ];

  const Building = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M2 13h20M14 3v4l-5 5-5-5V3z"/></svg>;
  const CalendarMonth = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
  const Assignment = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m6 0h1m-6 0v1m6 0v1"/></svg>;
  const CheckCircle = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>;
  const Shipping = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="1" y1="4" x2="23" y2="4"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="5" y1="19" x2="9" y2="19"/><polyline points="2 6 2 22"/><polyline points="22 6 22 22"/></svg>;
  const Warning = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17"/></svg>;
  const People = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
  const MoneyIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0-7H6"/><path d="M3 17v-5l7-7 7 7v5"/></svg>;
  const BarChartIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>;

  return (
    <Box sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">Dashboard</Typography>
        <Typography variant="body2" color="text.secondary">
          Welcome back, {user?.name || 'User'} ({roleLabels[role]})
        </Typography>
      </Box>

      <Grid container spacing={2} sx={{ mb: 4 }}>
        {cards.map((card) => (
          <Grid item xs={12} sm={6} md={4} key={card.title}>
            <Card sx={{ p: 2, height: '100%' }}>
              <CardContent sx={{ py: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box>
                    <Typography variant="body2" color="text.secondary" component="p">{card.title}</Typography>
                    <Typography variant="h3" component="p" sx={{ fontWeight: 700, mt: 1 }}>{card.value}</Typography>
                  </Box>
                  <Box sx={{ p: 1.5, bgcolor: `${card.color}.light`, borderRadius: 2 }}>{card.icon}</Box>
                </Box>
              </CardContent>
              <Box sx={{ pt: 1 }}>
                <Link href={card.path} underline="none" sx={{ textDecoration: 'none' }}>
                  <Typography variant="body2" color="primary" sx={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    View details
                  </Typography>
                </Link>
              </Box>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Box sx={{ mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Quick Actions</Typography>
        <Grid container spacing={2}>
          {quickLinks.map((link) => (
            <Grid item xs={12} sm={6} md={3} key={link.label}>
              <Card sx={{ p: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }} onClick={() => navigate(link.path)}>
                <CardContent>
                  <Box sx={{ p: 1, bgcolor: 'primary.light', borderRadius: 2, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{link.icon}</Box>
                  <Typography variant="subtitle2" sx={{ mt: 1, fontWeight: 600 }}>{link.label}</Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>

      <Box sx={{ height: 300, border: 1, borderStyle: 'dashed', borderColor: 'divider', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.paper' }}>
        <Typography color="text.disabled">Facility availability calendar preview</Typography>
      </Box>
    </Box>
  );
};

const roleLabels = { resident: 'Resident', staff: 'Barangay Staff', admin: 'Administrator' };

export default Dashboard;

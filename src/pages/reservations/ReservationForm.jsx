import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Select, MenuItem, Checkbox, FormControlLabel,
  Alert, Stack, Chip,
} from '@mui/material';
import { CalendarMonth as CalendarIcon, AccessTime as AccessTimeIcon, Assignment as AssignmentIcon, AttachMoney as MoneyIcon, Warning as WarningIcon } from '@mui/icons-material';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MOCK_FACILITIES, MOCK_EQUIPMENT } from '../../mockData';

const ReservationForm = () => {
  const [form, setForm] = useState({
    facilityId: '', date: '', timeSlot: '', purpose: '', residentName: '', residentAddress: '',
    equipment: [], residencyProof: false, terms: false,
  });
  const [error, setError] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  const facility = MOCK_FACILITIES.find(f => f.id === Number(location.query?.facilityId));
  const defaultDate = location.query?.date || new Date().toISOString().split('T')[0];

  React.useEffect(() => {
    if (facility) setForm({ ...form, facilityId: String(facility.id) });
    if (defaultDate) setForm({ ...form, date: defaultDate });
  }, [facility, defaultDate]);

  const timeSlots = ['8:00 AM - 12:00 PM', '1:00 PM - 5:00 PM', '6:00 PM - 10:00 PM'];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.facilityId || !form.date || !form.timeSlot || !form.purpose || !form.residentName || !form.terms) {
      setError('Please fill in all required fields and accept the terms.');
      return;
    }
    const payment = Number(MOCK_FACILITIES.find(f => f.id === Number(form.facilityId))?.rate || 0);
    const deadline = new Date(form.date);
    deadline.setDate(deadline.getDate() + 3);
    setError(null);
    navigate(`/reservations/new?confirmed=1&payment=${payment}&deadline=${deadline.toISOString().split('T')[0]}`);
  };

  const toggleEquipment = (id) => {
    setForm({ ...form, equipment: form.equipment.includes(id)
      ? form.equipment.filter(e => e !== id)
      : [...form.equipment, id] });
  };

  return (
    <Box sx={{ my: 2, maxWidth: 700, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">New Reservation</Typography>
        <Chip label="3-day payment deadline" size="small" color="warning" />
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <form onSubmit={handleSubmit} noValidate>
        <Stack spacing={2}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Facility Details</Typography>
          <TextField
            required
            fullWidth
            label="Facility"
            value={form.facilityId}
            select
            onChange={(e) => setForm({ ...form, facilityId: e.target.value })}
          >
            <MenuItem value="">-- Select Facility --</MenuItem>
            {MOCK_FACILITIES.map(f => (
              <MenuItem key={f.id} value={String(f.id)}>{f.name} (₱{f.rate}/use)</MenuItem>
            ))}
          </TextField>

          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              required
              fullWidth
              type="date"
              label="Reservation Date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              InputLabelProps={{ shrink: true }}
            />
            <Select
              fullWidth
              label="Time Slot"
              value={form.timeSlot}
              onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
              displayEmpty
            >
              <MenuItem value="">-- Select Time Slot --</MenuItem>
              {timeSlots.map(slot => <MenuItem key={slot} value={slot}>{slot}</MenuItem>)}
            </Select>
          </Box>

          <TextField
            required
            fullWidth
            label="Purpose of Event"
            multiline
            rows={2}
            value={form.purpose}
            onChange={(e) => setForm({ ...form, purpose: e.target.value })}
          />

          <Typography variant="subtitle2" sx={{ fontWeight: 600, mt: 1 }}>Resident Information</Typography>
          <TextField
            required
            fullWidth
            label="Full Name"
            value={form.residentName}
            onChange={(e) => setForm({ ...form, residentName: e.target.value })}
          />
          <TextField
            fullWidth
            label="Address (for residency verification)"
            value={form.residentAddress}
            onChange={(e) => setForm({ ...form, residentAddress: e.target.value })}
          />

          <Typography variant="subtitle2" sx={{ fontWeight: 600, mt: 1 }}>Equipment Rental (Optional)</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {MOCK_EQUIPMENT.map(eq => (
              <FormControlLabel
                key={eq.id}
                control={<Checkbox checked={form.equipment.includes(eq.id)} onChange={() => toggleEquipment(eq.id)} />}
                label={`${eq.name} (₱${eq.rate}/unit) x available: ${eq.qty}`}
                labelPlacement="end"
              />
            ))}
          </Box>

          <FormControlLabel
            control={<Checkbox checked={form.residencyProof} onChange={(e) => setForm({ ...form, residencyProof: e.target.checked })} />}
            label="I have proof of residency for local discount"
            labelPlacement="end"
          />

          <FormControlLabel
            required
            control={<Checkbox checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />}
            label="I understand payment must be settled in person at the Barangay Treasurer's Office within 3 days, otherwise the reservation will be automatically cancelled."
            labelPlacement="end"
          />

          <Button type="submit" variant="contained" fullWidth size="large" startIcon={<CalendarIcon />}>
            Submit Reservation Request
          </Button>
        </Stack>
      </form>

      <Box sx={{ mt: 3, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          Already have a facility in mind?{' '}
          <Link component={MuiLink} href="/facilities/availability" underline="hover">Check availability first</Link>
        </Typography>
      </Box>
    </Box>
  );
};

export default ReservationForm;

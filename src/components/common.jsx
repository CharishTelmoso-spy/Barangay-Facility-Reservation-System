import React from 'react';
import { Box, Typography, Button, Chip } from '@mui/material';
import { useNavigate } from 'react-router-dom';

export function StatusBadge({ status }) {
  const colors = {
    'Pending Payment': { chip: 'warning', text: 'Pending Payment' },
    Confirmed: { chip: 'success', text: 'Confirmed' },
    Cancelled: { chip: 'default', text: 'Cancelled' },
    Returned: { chip: 'success', text: 'Returned' },
    'Missing/Damaged': { chip: 'error', text: 'Missing/Damaged' },
  };
  const c = colors[status] || { chip: 'default', text: status };
  return <Chip label={c.text} color={c.chip} size="small" />;
}

export function EmptyState({ title, subtitle, actionLabel, onAction }) {
  const navigate = useNavigate();
  return (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <Typography variant="h6" sx={{ color: 'text.secondary', mb: 1 }}>{title}</Typography>
      <Typography variant="body2" color="text.disabled" sx={{ mb: 3 }}>{subtitle}</Typography>
      {actionLabel && (
        <Button variant="contained" onClick={() => onAction ? onAction() : navigate('/dashboard')}>
          {actionLabel}
        </Button>
      )}
    </Box>
  );
}

export default function NotFound() {
  return (
    <Box sx={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <Typography variant="h4">404</Typography>
      <Typography variant="h6" sx={{ mt: 1, color: 'text.secondary' }}>Page not found</Typography>
      <Box sx={{ mt: 3 }}>
        <Button variant="contained" component="a" href="/dashboard">Return to Dashboard</Button>
      </Box>
    </Box>
  );
}

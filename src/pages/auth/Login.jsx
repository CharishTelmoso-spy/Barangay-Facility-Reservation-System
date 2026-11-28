import React, { useState } from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  Link,
  Avatar,
} from '@mui/material';
import { Lock as LockIcon, Person as PersonIcon, Email as EmailIcon, Building as BuildingIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const roles = [
  { value: 'resident', label: 'Resident', icon: <PersonIcon /> },
  { value: 'staff', label: 'Barangay Staff', icon: <BuildingIcon /> },
  { value: 'admin', label: 'Administrator', icon: <LockIcon /> },
];

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('resident');
  const [name, setName] = useState('');
  const [error, setError] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email || !password || !name) {
      setError('Please fill in all fields.');
      return;
    }
    const user = { name, email, role };
    login(user);
    navigate('/dashboard');
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
      <Paper sx={{ p: 4, width: { md: 420 }, borderRadius: 3, boxShadow: 24 }}>
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <Avatar sx={{ m: 'auto', bgcolor: 'primary.main', width: 60, height: 60 }}>B</Avatar>
          <Typography variant="h4" component="h1" sx={{ mt: 2, mb: 1 }}>
            Barangay Facility Reservation
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Sign in to access the reservation system
          </Typography>
        </Box>

        {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

        <form onSubmit={handleSubmit} noValidate>
          <TextField
            required
            fullWidth
            name="name"
            label="Full Name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            sx={{ mb: 2 }}
            InputProps={{ startAdornment: <PersonIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          />
          <TextField
            required
            fullWidth
            name="email"
            label="Email Address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            sx={{ mb: 2 }}
            InputProps={{ startAdornment: <EmailIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          />
          <TextField
            required
            fullWidth
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            sx={{ mb: 3 }}
            InputProps={{ startAdornment: <LockIcon sx={{ color: 'text.disabled', mr: 1 }} /> }}
          />
          <TextField
            select
            fullWidth
            name="role"
            label="Register as"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            sx={{ mb: 3 }}
            SelectProps={{
              native: false,
              displayEmpty: true,
              renderValue: (val) => {
                const r = roles.find((x) => x.value === val);
                return r ? <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{r.icon}<Typography>{r.label}</Typography></Box> : val;
              },
            }}
          >
            {roles.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </TextField>

          <Button type="submit" fullWidth variant="contained" size="large" sx={{ mt: 1, mb: 3 }}>
            Sign In
          </Button>
        </form>

        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            New to the barangay system?{' '}
            <Link component="a" href="#" color="primary" sx={{ cursor: 'pointer', fontWeight: 600 }}>
              Register as resident
            </Link>
          </Typography>
        </Box>
      </Paper>
    </Box>
  );
};

export default Login;

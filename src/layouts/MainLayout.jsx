import React, { useState } from 'react';
import {
  Box,
  AppBar,
  Toolbar,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  Divider,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Logout as LogoutIcon,
  Home as HomeIcon,
  CalendarMonth as CalendarIcon,
  Assignment as AssignmentIcon,
  AttachMoney as MoneyIcon,
  LocalShipping as ShippingIcon,
  CheckCircle as CheckCircleIcon,
  BarChart as BarChartIcon,
  People as PeopleIcon,
  Building as BuildingIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import brgyLogo from '../../brgyLogo.png';

const drawerWidth = 260;

const navItems = {
  resident: [
    { path: '/dashboard', label: 'Dashboard', icon: <HomeIcon /> },
    { path: '/facilities/availability', label: 'Check Availability', icon: <CalendarIcon /> },
    { path: '/reservations', label: 'My Reservations', icon: <AssignmentIcon /> },
    { path: '/reservations/add', label: 'New Reservation', icon: <CalendarIcon /> },
    { path: '/equipment', label: 'Rent Equipment', icon: <ShippingIcon /> },
    { path: '/residency/upload', label: 'Proof of Residency', icon: <AssignmentIcon /> },
    { path: '/residency/status', label: 'Residency Status', icon: <CheckCircleIcon /> },
  ],
  staff: [
    { path: '/dashboard', label: 'Dashboard', icon: <HomeIcon /> },
    { path: '/facilities', label: 'Facilities', icon: <BuildingIcon /> },
    { path: '/facilities/availability', label: 'Check Availability', icon: <CalendarIcon /> },
    { path: '/reservations', label: 'Reservations', icon: <AssignmentIcon /> },
    { path: '/equipment', label: 'Equipment', icon: <ShippingIcon /> },
    { path: '/inspection', label: 'Inspection Report', icon: <CheckCircleIcon /> },
  ],
  admin: [
    { path: '/dashboard', label: 'Dashboard', icon: <HomeIcon /> },
    { path: '/facilities', label: 'Facility Management', icon: <BuildingIcon /> },
    { path: '/reservations', label: 'Reservations', icon: <AssignmentIcon /> },
    { path: '/equipment', label: 'Equipment', icon: <ShippingIcon /> },
    { path: '/inspection', label: 'Inspection Report', icon: <CheckCircleIcon /> },
    { path: '/payments', label: 'Payments & Deposits', icon: <MoneyIcon /> },
    { path: '/payments/refund', label: 'Deposit Refunds', icon: <MoneyIcon /> },
    { path: '/residency/verify', label: 'Verify Residency', icon: <PeopleIcon /> },
    { path: '/reports', label: 'Reports', icon: <BarChartIcon /> },
  ],
};

const roleLabels = {
  resident: 'Resident',
  staff: 'Barangay Staff',
  admin: 'Administrator',
};

const MainLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);

  const role = user?.role || 'resident';
  const items = navItems[role] || navItems.resident;

  const handleMenu = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          zIndex: { xs: 1300, md: 'auto' },
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            size="large"
            edge="start"
            onClick={() => setMobileOpen((prev) => !prev)}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Box
            component="img"
            src={brgyLogo}
            alt="Barangay Logo"
            sx={{
              height: 40,
              width: 40,
              mr: 1,
              objectFit: 'contain',
              display: { xs: 'none', md: 'block' },
            }}
          />
          <Typography variant="h6" component="div" sx={{ flexGrow: 1, display: { xs: 'block', md: 'block' } }}>
            Barangay Facility Reservation System
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', display: { xs: 'none', md: 'block' } }}>
            {roleLabels[role]}
          </Typography>
          <IconButton color="inherit" onClick={handleMenu}>
            <Avatar sx={{ bgcolor: 'primary.main' }}>{user?.name?.[0] || 'U'}</Avatar>
          </IconButton>
          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
            <MenuItem onClick={() => { setAnchorEl(null); navigate('/dashboard'); }}>Profile</MenuItem>
            <Divider />
            <MenuItem onClick={handleLogout} endIcon={<LogoutIcon />}>Sign out</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{
          width: { md: drawerWidth },
          flexShrink: { md: 0 },
          position: { xs: 'absolute' },
          bgColor: 'background.paper',
        }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          <Toolbar>
            <Box component="img" src={brgyLogo} alt="Logo" sx={{ height: 32, width: 32, mr: 1, objectFit: 'contain' }} />
            <Typography variant="subtitle2" component="div" sx={{ flexGrow: 1 }}>
              Barangay Facility System
            </Typography>
          </Toolbar>
          <List>{renderNavItems(items)}</List>
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth, borderRight: 'none' },
          }}
          open
        >
          <Toolbar>
            <Box component="img" src={brgyLogo} alt="Logo" sx={{ height: 32, width: 32, mr: 1, objectFit: 'contain' }} />
            <Typography variant="subtitle2" component="div" sx={{ flexGrow: 1 }}>
              Barangay Facility System
            </Typography>
          </Toolbar>
          <Divider />
          <List>{renderNavItems(items)}</List>
          <Divider sx={{ my: 1 }} />
          <List>
            <ListItem disablePadding>
              <ListItemButton onClick={handleLogout}>
                <ListItemIcon><LogoutIcon /></ListItemIcon>
                <ListItemText primary="Sign out" />
              </ListItemButton>
            </ListItem>
          </List>
        </Drawer>
      </Box>
      <Box component="main" sx={{ flexGrow: 1, p: 3, pt: { md: 'auto' } }}>
        {children}
      </Box>
    </Box>
  );
};

const renderNavItems = (items) => (
  items.map((item) => (
    <ListItem key={item.path} component="a" sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
      <ListItemButton component="a" href={item.path} selected={window.location.pathname === item.path}>
        <ListItemIcon>{item.icon}</ListItemIcon>
        <ListItemText primary={item.label} />
      </ListItemButton>
    </ListItem>
  ))
);

export default MainLayout;

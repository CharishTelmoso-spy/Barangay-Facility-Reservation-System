import { createBrowserRouter } from 'react-router-dom';
import Login from './pages/auth/Login';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/dashboard/Dashboard';
import FacilityList from './pages/facilities/FacilityList';
import FacilityForm from './pages/facilities/FacilityForm';
import FacilityAvailability from './pages/facilities/FacilityAvailability';
import ReservationList from './pages/reservations/ReservationList';
import ReservationForm from './pages/reservations/ReservationForm';
import ReservationDetail from './pages/reservations/ReservationDetail';
import EquipmentList from './pages/equipment/EquipmentList';
import EquipmentForm from './pages/equipment/EquipmentForm';
import EquipmentRental from './pages/equipment/EquipmentRental';
import InspectionForm from './pages/inspection/InspectionForm';
import PaymentList from './pages/payments/PaymentList';
import PaymentForm from './pages/payments/PaymentForm';
import RefundForm from './pages/payments/RefundForm';
import ResidencyUpload from './pages/residency/ResidencyUpload';
import ResidencyVerify from './pages/residency/ResidencyVerify';
import ResidencyStatus from './pages/residency/ResidencyStatus';
import Reports from './pages/reports/Reports';
import NotFound from './pages/NotFound';
import { useAuth } from '../context/AuthContext';

const RoleGuard = ({ children, roles }) => {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) return null;
  return children;
};

const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'login', element: <Login /> },
      { path: 'facilities', element: <FacilityList /> },
      {
        path: 'facilities/add',
        element: (
          <RoleGuard roles={['admin', 'staff']}><FacilityForm /></RoleGuard>
        ),
      },
      {
        path: 'facilities/:id/edit',
        element: (
          <RoleGuard roles={['admin', 'staff']}><FacilityForm /></RoleGuard>
        ),
      },
      { path: 'facilities/availability', element: <FacilityAvailability /> },
      { path: 'reservations', element: <ReservationList /> },
      { path: 'reservations/add', element: <ReservationForm /> },
      { path: 'reservations/:id', element: <ReservationDetail /> },
      { path: 'equipment', element: <EquipmentList /> },
      {
        path: 'equipment/add',
        element: (
          <RoleGuard roles={['admin', 'staff']}><EquipmentForm /></RoleGuard>
        ),
      },
      { path: 'equipment/:id/edit', element: <EquipmentForm /> },
      { path: 'equipment/rental', element: <EquipmentRental /> },
      {
        path: 'inspection',
        element: (
          <RoleGuard roles={['staff', 'admin']}><InspectionForm /></RoleGuard>
        ),
      },
      { path: 'payments', element: <PaymentList /> },
      {
        path: 'payments/add',
        element: (
          <RoleGuard roles={['admin', 'staff']}><PaymentForm /></RoleGuard>
        ),
      },
      {
        path: 'payments/refund',
        element: (
          <RoleGuard roles={['admin']}><RefundForm /></RoleGuard>
        ),
      },
      { path: 'residency/upload', element: <ResidencyUpload /> },
      {
        path: 'residency/verify',
        element: (
          <RoleGuard roles={['admin', 'staff']}><ResidencyVerify /></RoleGuard>
        ),
      },
      { path: 'residency/status', element: <ResidencyStatus /> },
      {
        path: 'reports',
        element: (
          <RoleGuard roles={['admin']}><Reports /></RoleGuard>
        ),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/login', element: <Login /> },
]);

export default router;

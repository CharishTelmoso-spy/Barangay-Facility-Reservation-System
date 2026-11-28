export const MOCK_FACILITIES = [
  { id: 1, name: 'Barangay Hall Session Hall', type: 'Function Hall', capacity: 150, rate: 1500, image: '/sessionHall.jpg', available: true },
  { id: 2, name: 'Covered Court', type: 'Basketball Court', capacity: 200, rate: 1000, image: '/coveredcourt.jpg', available: true },
  { id: 3, name: 'Day Care Center', type: 'Multipurpose Hall', capacity: 60, rate: 800, image: '/daycareCenter.jpg', available: true },
  { id: 4, name: 'Brgy Hall Lobby', type: 'Multipurpose Hall', capacity: 80, rate: 600, image: '/BrgyHall.jpg', available: true },
];

export const MOCK_EQUIPMENT = [
  { id: 1, name: 'Monoblock Chairs', type: 'Furniture', qty: 100, rate: 10, image: '/chairs.jpg', available: true },
  { id: 2, name: 'Tables', type: 'Furniture', qty: 20, rate: 50, image: '/tables.jpg', available: true },
  { id: 3, name: 'Sound System', type: 'Audio', qty: 5, rate: 2000, image: '/soundSystem.jpg', available: true },
  { id: 4, name: 'Tent', type: 'Shelter', qty: 3, rate: 3000, image: '/tent.jpg', available: true },
];

export const MOCK_RESERVATIONS = [
  { id: 101, facilityId: 2, facilityName: 'Covered Court', date: '2026-12-05', timeSlot: '8:00 AM - 12:00 PM', purpose: 'Barangay Assembly', status: 'Confirmed', payment: 1000, orNumber: 'OR-2026-001', deposit: 500 },
  { id: 102, facilityId: 1, facilityName: 'Barangay Hall Session Hall', date: '2026-12-07', timeSlot: '1:00 PM - 5:00 PM', purpose: 'Birthday Celebration', status: 'Pending Payment', payment: 1500, deposit: 500, deadline: '2026-12-10' },
  { id: 103, facilityId: 3, facilityName: 'Day Care Center', date: '2026-12-10', timeSlot: '9:00 AM - 12:00 PM', purpose: 'Feeding Program', status: 'Cancelled', payment: 0, deposit: 0 },
];

export const ROLES = { RESIDENT: 'resident', STAFF: 'staff', ADMIN: 'admin' };

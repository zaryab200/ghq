import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, CalendarCheck, Star, UserCog, Building2, ClipboardList, MessageSquare, Users, ShieldCheck, Inbox, PlugZap, Settings2, Megaphone, X,
} from 'lucide-react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './components/DashboardLayout';
import { LoadingBlock } from './components/ui';
import { useMeta } from './hooks/useMeta';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';

const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const MapPage = lazy(() => import('./pages/MapPage'));
const StationDetails = lazy(() => import('./pages/StationDetails'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Profile = lazy(() => import('./pages/Profile'));
const DriverOverview = lazy(() => import('./pages/driver/DriverOverview'));
const DriverReservations = lazy(() => import('./pages/driver/DriverReservations'));
const DriverReviews = lazy(() => import('./pages/driver/DriverReviews'));
const OperatorOverview = lazy(() => import('./pages/operator/OperatorOverview'));
const OperatorStations = lazy(() => import('./pages/operator/OperatorStations'));
const OperatorStationEditor = lazy(() => import('./pages/operator/OperatorStationEditor'));
const OperatorBookings = lazy(() => import('./pages/operator/OperatorBookings'));
const OperatorReviews = lazy(() => import('./pages/operator/OperatorReviews'));
const OperatorGate = lazy(() => import('./pages/operator/OperatorGate'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminOperators = lazy(() => import('./pages/admin/AdminOperators'));
const AdminStations = lazy(() => import('./pages/admin/AdminStations'));
const AdminReservations = lazy(() => import('./pages/admin/AdminReservations'));
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'));
const AdminMessages = lazy(() => import('./pages/admin/AdminMessages'));
const AdminSystem = lazy(() => import('./pages/admin/AdminSystem'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function AnnouncementBar() {
  const { settings } = useMeta();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('cf_announcement_hidden'));
  if (!settings.announcement || hidden === settings.announcement) return null;
  return (
    <div className="relative z-[60] flex items-center justify-center gap-2 bg-volt-400 px-10 py-2 text-center text-sm font-semibold text-navy-950" role="status">
      <Megaphone className="h-4 w-4 flex-none" /> <span>{settings.announcement}</span>
      <button className="absolute right-3 rounded p-1 hover:bg-black/10" aria-label="Dismiss announcement"
        onClick={() => { sessionStorage.setItem('cf_announcement_hidden', settings.announcement); setHidden(settings.announcement); }}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function PublicLayout({ transparentNav = false, footer = true }) {
  return (
    <div className="flex min-h-screen flex-col">
      <AnnouncementBar />
      <Navbar transparent={transparentNav} />
      <main className="flex-1"><Outlet /></main>
      {footer && <Footer />}
    </div>
  );
}

const driverNav = [
  { to: '/driver', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/driver/reservations', label: 'My reservations', icon: CalendarCheck },
  { to: '/driver/reviews', label: 'My reviews', icon: Star },
  { to: '/driver/profile', label: 'Profile', icon: UserCog },
];
const operatorNav = [
  { to: '/operator', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/operator/stations', label: 'Stations & chargers', icon: PlugZap },
  { to: '/operator/bookings', label: 'Bookings', icon: ClipboardList },
  { to: '/operator/reviews', label: 'Reviews', icon: MessageSquare },
  { to: '/operator/profile', label: 'Business profile', icon: UserCog },
];
const adminNav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/operators', label: 'Operators', icon: ShieldCheck },
  { to: '/admin/stations', label: 'Stations', icon: Building2 },
  { to: '/admin/reservations', label: 'Reservations', icon: CalendarCheck },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/messages', label: 'Messages', icon: Inbox },
  { to: '/admin/system', label: 'System', icon: Settings2 },
  { to: '/admin/profile', label: 'Profile', icon: UserCog },
];

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<LoadingBlock />}>
        <Routes>
          <Route element={<PublicLayout transparentNav />}>
            <Route path="/" element={<Home />} />
          </Route>
          <Route element={<PublicLayout />}>
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/stations/:id" element={<StationDetails />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<PublicLayout footer={false} />}>
            <Route path="/map" element={<MapPage />} />
          </Route>

          <Route path="/driver" element={<ProtectedRoute roles={['driver']}><DashboardLayout nav={driverNav} title="Driver dashboard" /></ProtectedRoute>}>
            <Route index element={<DriverOverview />} />
            <Route path="reservations" element={<DriverReservations />} />
            <Route path="reviews" element={<DriverReviews />} />
            <Route path="profile" element={<Profile />} />
          </Route>

          <Route path="/operator" element={<ProtectedRoute roles={['operator']}><DashboardLayout nav={operatorNav} title="Operator dashboard" /></ProtectedRoute>}>
            <Route path="profile" element={<Profile />} />
            <Route element={<OperatorGate />}>
              <Route index element={<OperatorOverview />} />
              <Route path="stations" element={<OperatorStations />} />
              <Route path="stations/new" element={<OperatorStationEditor />} />
              <Route path="stations/:id" element={<OperatorStationEditor />} />
              <Route path="bookings" element={<OperatorBookings />} />
              <Route path="reviews" element={<OperatorReviews />} />
            </Route>
          </Route>

          <Route path="/admin" element={<ProtectedRoute roles={['admin']}><DashboardLayout nav={adminNav} title="Admin console" /></ProtectedRoute>}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="operators" element={<AdminOperators />} />
            <Route path="stations" element={<AdminStations />} />
            <Route path="reservations" element={<AdminReservations />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="messages" element={<AdminMessages />} />
            <Route path="system" element={<AdminSystem />} />
            <Route path="profile" element={<Profile />} />
          </Route>

          <Route element={<PublicLayout />}>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

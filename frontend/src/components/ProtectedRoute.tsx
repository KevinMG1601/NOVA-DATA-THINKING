import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { LoadingScreen } from '@/components/LoadingScreen';

export function ProtectedRoute() {
  const { loading, sessionActive } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!sessionActive) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

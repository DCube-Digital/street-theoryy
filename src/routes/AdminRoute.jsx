import { Navigate, useLocation } from 'react-router-dom';
import LoadingScreen from '../components/common/LoadingScreen';
import { useAuth } from '../context/AuthContext';

/**
 * Protects all `/admin/*` routes.
 * - While auth or role verification is in progress: shows LoadingScreen.
 * - Unauthenticated visitors: redirected to `/admin/login`.
 * - Non-admin authenticated users (Customers): denied and redirected to `/`.
 * - Verified active Admins: granted access.
 */
export default function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen message="Verifying administrator authorization..." tone="light" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  if (!isAdmin) {
    return (
      <Navigate
        to="/"
        state={{
          accessDenied: 'Access denied. Administrator permissions are required for /admin.',
        }}
        replace
      />
    );
  }

  return children;
}

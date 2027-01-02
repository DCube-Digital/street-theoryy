import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Protects all `/admin/*` routes.
 * - While auth or role verification is in progress: holds steady on dark canvas without splash animation.
 * - Unauthenticated visitors: redirected to `/admin/login`.
 * - Non-admin authenticated users (Customers): denied and redirected to `/`.
 * - Verified active Admins: granted access.
 */
export default function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="min-h-dvh bg-[#070709]" aria-busy="true" />;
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

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import AdminHeader from './AdminHeader';
import AdminSidebar from './AdminSidebar';

export default function AdminLayout({ title, subtitle = 'STREET.THEORYY Administration', actions = null, children }) {
  useDocumentTitle(title);
  const { logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="admin-theme min-h-dvh bg-[#070709] text-white flex">
      <AdminSidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
        signingOut={signingOut}
      />

      <div className="flex-1 min-w-0 flex flex-col bg-[#070709]">
        <AdminHeader
          title={title}
          subtitle={subtitle}
          mobileOpen={mobileOpen}
          onOpenSidebar={() => setMobileOpen(true)}
          actions={actions}
        />

        <main id="storefront" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

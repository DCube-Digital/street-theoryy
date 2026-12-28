import { NavLink } from 'react-router-dom';
import {
  Box,
  FolderTree,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';

const SIDEBAR_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Box },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/orders', label: 'Orders', icon: PackageCheck },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/profile', label: 'Admin Profile', icon: UserCog },
];

export default function AdminSidebar({
  mobileOpen = false,
  onCloseMobile = () => {},
  onLogout,
  signingOut = false,
}) {
  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 min-h-11 px-4 text-xs tracking-[0.16em] uppercase transition-colors ${
      isActive
        ? 'bg-neutral-800 text-white font-semibold'
        : 'text-white hover:bg-neutral-900'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-black text-white">
      <div>
        <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-5">
          <div className="space-y-1">
            <span className="block text-sm font-semibold tracking-[0.26em] uppercase text-white">
              STREET.THEORYY
            </span>
            <span className="block text-[10px] tracking-[0.22em] uppercase text-neutral-400">
              Admin Console
            </span>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center border border-neutral-700 text-white hover:border-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin Navigation" className="p-3 space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onCloseMobile}
                className={linkClass}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-neutral-800 p-3">
        <button
          type="button"
          onClick={onLogout}
          disabled={signingOut}
          className="w-full flex items-center gap-3 min-h-11 px-4 text-left text-xs tracking-[0.16em] uppercase text-white hover:bg-neutral-900 disabled:opacity-50 cursor-pointer transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-black bg-black">
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-black border-r border-neutral-800">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}

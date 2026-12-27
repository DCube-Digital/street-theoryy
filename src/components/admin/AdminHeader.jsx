import { Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AdminHeader({ title, subtitle = '', onOpenSidebar, actions = null }) {
  const { userProfile, firebaseUser } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center border border-black bg-white text-black hover:bg-neutral-100 cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div>
            {subtitle ? (
              <p className="text-[10px] tracking-[0.22em] uppercase text-neutral-500">{subtitle}</p>
            ) : null}
            <h1 className="text-xl sm:text-2xl font-light tracking-[0.08em] uppercase text-black">
              {title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {actions}
          <div className="hidden sm:block text-right border-l border-neutral-200 pl-3">
            <p className="text-xs font-medium text-black truncate max-w-44">
              {userProfile?.name || 'Administrator'}
            </p>
            <p className="text-[11px] text-neutral-600 truncate max-w-44">
              {userProfile?.email || firebaseUser?.email}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

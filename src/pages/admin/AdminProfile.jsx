import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { COLLECTIONS } from '../../utils/roles';

export default function AdminProfile() {
  const { firebaseUser, userProfile, role, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [adminRegistry, setAdminRegistry] = useState(null);
  const [draftName, setDraftName] = useState(null);
  const [draftPhone, setDraftPhone] = useState(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadAdminRecord() {
      if (!db || !firebaseUser?.uid) return;
      try {
        const snap = await getDoc(doc(db, COLLECTIONS.ADMINS, firebaseUser.uid));
        if (active && snap.exists()) {
          setAdminRegistry(snap.data());
        }
      } catch {
        // Admin may rely on Firebase Auth custom claims
      }
    }

    loadAdminRecord();

    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const name = draftName ?? userProfile?.name ?? '';
  const phone = draftPhone ?? userProfile?.phone ?? '';

  const handleSave = async (event) => {
    event.preventDefault();
    setSaveMessage('');
    setSaveError('');
    setSaving(true);

    try {
      await updateProfile({ name, phone });
      setDraftName(null);
      setDraftPhone(null);
      setSaveMessage('Admin profile updated successfully.');
    } catch (err) {
      setSaveError(getReadableFirebaseError(err, 'Unable to update admin profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const isActiveAccount =
    userProfile?.isActive !== false && (adminRegistry ? adminRegistry.isActive === true : true);

  return (
    <AdminLayout title="Admin Profile" subtitle="Account & Security">
      <div className="max-w-2xl space-y-6">
        <section className="border border-[#272730] bg-[#111115] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272730] pb-4">
            <div>
              <h2 className="text-sm font-semibold tracking-[0.16em] uppercase text-white">
                Account Information
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Trusted role verification is enforced via Firebase Auth and Firestore Security Rules.
              </p>
            </div>
            <span
              className={`border px-3 py-1 text-[10px] font-semibold tracking-[0.16em] uppercase ${
                isActiveAccount
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                  : 'border-red-500/60 bg-red-950/40 text-red-200'
              }`}
            >
              {isActiveAccount ? 'Active Admin' : 'Inactive'}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border border-[#272730] bg-[#18181F] p-4">
            <div>
              <dt className="uppercase tracking-[0.14em] text-neutral-400">Admin Email</dt>
              <dd className="mt-1 font-medium text-white break-all">
                {userProfile?.email || firebaseUser?.email}
              </dd>
            </div>
            <div>
              <dt className="uppercase tracking-[0.14em] text-neutral-400">Verified Role</dt>
              <dd className="mt-1 uppercase tracking-[0.14em] font-semibold text-[#D4AF37]">{role}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="uppercase tracking-[0.14em] text-neutral-400">Firebase UID</dt>
              <dd className="mt-1 font-mono text-white break-all">{firebaseUser?.uid}</dd>
            </div>
          </dl>

          {saveError ? (
            <div role="alert" className="border border-red-500/60 bg-red-950/40 p-3 text-xs text-red-200">
              {saveError}
            </div>
          ) : null}

          {saveMessage ? (
            <div role="status" className="border border-[#D4AF37]/50 bg-[#181610] p-3 text-xs text-[#E6C35A]">
              {saveMessage}
            </div>
          ) : null}

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-profile-name"
                className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
              >
                Admin Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="admin-profile-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  setSaveMessage('');
                }}
                className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-profile-phone"
                className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
              >
                Phone Number
              </label>
              <input
                id="admin-profile-phone"
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => {
                  setDraftPhone(e.target.value);
                  setSaveMessage('');
                }}
                placeholder="+91 98765 43210"
                className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>

              <button
                type="button"
                disabled={signingOut}
                onClick={handleLogout}
                className="inline-flex items-center gap-2 min-h-11 border border-[#383846] bg-[#18181F] text-white px-5 text-xs font-medium tracking-[0.16em] uppercase hover:border-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </AdminLayout>
  );
}

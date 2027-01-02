import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, MapPin } from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import CustomerOrdersSection from '../../components/store/CustomerOrdersSection';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function Profile() {
  useDocumentTitle('Profile & My Orders');
  const { userProfile, role, updateProfile } = useAuth();

  const [draftName, setDraftName] = useState(null);
  const [draftPhone, setDraftPhone] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  const name = draftName ?? userProfile?.name ?? '';
  const phone = draftPhone ?? userProfile?.mobileNumber ?? userProfile?.phone ?? '';
  const savedAddress = userProfile?.defaultAddress || null;

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setSaveMessage('');
    setSaveError('');
    setSaving(true);

    try {
      await updateProfile({ name, phone, mobileNumber: phone });
      setDraftName(null);
      setDraftPhone(null);
      setSaveMessage('Profile updated successfully.');
    } catch (err) {
      setSaveError(getReadableFirebaseError(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 min-h-11 text-xs tracking-[0.18em] uppercase text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Customer Identity & Contact Form */}
          <section className="lg:col-span-7 border border-line bg-surface p-4 sm:p-8 space-y-5 sm:space-y-6">
            <div className="space-y-2 border-b border-line pb-5">
              <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
                Account Settings
              </p>
              <h1 className="text-2xl sm:text-3xl font-light tracking-[0.1em] uppercase text-ink">
                Customer Profile
              </h1>
              <p className="text-sm text-ink-muted">
                Manage your contact details. Identity fields like Customer ID and Role are locked by
                Firestore Security Rules.
              </p>
            </div>

            <form onSubmit={handleProfileSave} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs border border-line bg-[#18181F] p-4">
                <div>
                  <span className="block tracking-[0.16em] uppercase text-ink-muted">Email</span>
                  <span className="mt-1 block text-ink break-all">{userProfile?.email}</span>
                </div>
                <div>
                  <span className="block tracking-[0.16em] uppercase text-ink-muted">
                    Customer ID
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 font-mono font-semibold text-[#D4AF37]">
                    <Lock className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                    {userProfile?.customerId || '—'}
                  </span>
                </div>
                <div>
                  <span className="block tracking-[0.16em] uppercase text-ink-muted">
                    Role
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 uppercase tracking-[0.16em] text-ink">
                    <Lock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                    {role}
                  </span>
                </div>
              </div>

              {saveError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border border-red-500/60 bg-red-950/40 p-3 text-sm text-red-100"
                >
                  <AlertCircle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{saveError}</span>
                </div>
              ) : null}

              {saveMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2.5 border border-[#D4AF37]/60 bg-[#181610] p-3 text-sm text-[#E6C35A]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                >
                  Full Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="profile-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setSaveMessage('');
                  }}
                  className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3.5 text-sm text-ink placeholder:text-neutral-500 focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                >
                  Mobile Number
                </label>
                <input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => {
                    setDraftPhone(e.target.value);
                    setSaveMessage('');
                  }}
                  placeholder="9876543210"
                  className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3.5 text-sm text-ink placeholder:text-neutral-500 focus:border-[#D4AF37]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-12 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] disabled:opacity-50 cursor-pointer transition-colors"
              >
                {saving ? 'Saving Profile...' : 'Save Changes'}
              </button>
            </form>
          </section>

          {/* Saved Delivery Address Snapshot */}
          <aside className="lg:col-span-5 border border-line bg-surface p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-ink flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                <span>Saved Delivery Address</span>
              </h2>
            </div>

            {savedAddress ? (
              <div className="space-y-1.5 text-xs">
                <p className="text-sm font-semibold text-ink">{savedAddress.fullName}</p>
                <p className="font-mono text-ink-muted">+91 {savedAddress.mobileNumber || savedAddress.phone}</p>
                <p className="text-ink-muted leading-relaxed">
                  {[savedAddress.houseAddress || savedAddress.line1, savedAddress.area]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="text-ink-muted">
                  {savedAddress.city}, {savedAddress.state} – {savedAddress.pincode}
                </p>
              </div>
            ) : (
              <p className="text-xs text-ink-muted leading-relaxed">
                No default delivery address saved yet. You can add and save your address during Checkout.
              </p>
            )}

            <div className="pt-2">
              <Link
                to="/checkout"
                className="inline-flex items-center min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-ink hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors"
              >
                {savedAddress ? 'Update at Checkout' : 'Add Address at Checkout'}
              </Link>
            </div>
          </aside>
        </div>

        {/* Embedded Customer My Orders Section (Section 12) */}
        <CustomerOrdersSection id="my-orders" compactHeading />
      </main>

      <Footer />
    </div>
  );
}

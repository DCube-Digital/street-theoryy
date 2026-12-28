import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import BrandWordmark from '../../components/common/BrandWordmark';
import FirebaseConfigNotice from '../../components/common/FirebaseConfigNotice';
import LoadingScreen from '../../components/common/LoadingScreen';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import { isFirebaseConfigured } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function AdminLogin() {
  useDocumentTitle('Admin Login');
  const {
    isAuthenticated,
    isAdmin,
    userProfile,
    loading,
    authError,
    clearAuthError,
    loginAdmin,
    loginAdminWithGoogle,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const errorBannerRef = useRef(null);

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/admin';

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  if (loading && !submitting && !googleSubmitting) {
    return <LoadingScreen message="Checking administrator session..." tone="light" />;
  }

  if (isAdmin) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleGoogleAdminSignIn = async () => {
    setFormError('');
    clearAuthError();
    setGoogleSubmitting(true);

    try {
      await loginAdminWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(
        getReadableFirebaseError(
          err,
          'Access denied. Verify that this Google account has active administrator privileges.',
        ),
      );
      requestAnimationFrame(() => {
        errorBannerRef.current?.focus();
      });
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFormError('Administrator email is required.');
      emailInputRef.current?.focus();
      return;
    }

    if (!password) {
      setFormError('Password is required.');
      passwordInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await loginAdmin(trimmedEmail, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(
        getReadableFirebaseError(
          err,
          'Access denied. Verify your administrator credentials and role status.',
        ),
      );
      requestAnimationFrame(() => {
        errorBannerRef.current?.focus();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = formError || authError;

  return (
    <main
      id="storefront"
      tabIndex={-1}
      className="min-h-dvh bg-black text-white flex flex-col justify-between px-4 py-8 sm:px-6 outline-none"
    >
      <div className="mx-auto w-full max-w-md flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-11 text-xs tracking-[0.18em] uppercase text-neutral-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Customer Website</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.2em] uppercase text-neutral-400">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restricted</span>
        </span>
      </div>

      <section className="mx-auto w-full max-w-md my-10 border border-black bg-black p-6 sm:p-10 space-y-7">
        <div className="space-y-3">
          <BrandWordmark subtitle="Administrative Portal" tone="light" />
          <div className="pt-2 space-y-2">
            <h1 className="text-2xl font-light tracking-[0.12em] uppercase text-white">
              Admin Login
            </h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Sign in with a provisioned administrator email and password. Access requires trusted
              active admin role verification.
            </p>
          </div>
        </div>

        <FirebaseConfigNotice tone="light" />

        {isAuthenticated && !isAdmin ? (
          <div
            role="status"
            className="border border-neutral-700 bg-neutral-900 p-3.5 text-xs text-neutral-300 leading-relaxed"
          >
            Currently signed in as customer{' '}
            <span className="font-medium text-white">{userProfile?.email}</span>. Signing in with
            administrator credentials will switch sessions.
          </div>
        ) : null}

        {displayError ? (
          <div
            ref={errorBannerRef}
            tabIndex={-1}
            role="alert"
            className="flex items-start gap-3 border border-black bg-neutral-900 p-3.5 text-sm text-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-white" aria-hidden="true" />
            <span>{displayError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block text-xs font-medium tracking-[0.18em] uppercase text-white"
            >
              Admin Email <span aria-hidden="true">*</span>
            </label>
            <input
              ref={emailInputRef}
              id="admin-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              enterKeyHint="next"
              required
              aria-invalid={Boolean(displayError && !email.trim())}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="admin@streettheoryy.com"
              className="w-full min-h-12 border border-black bg-black px-3.5 text-white placeholder:text-neutral-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-xs font-medium tracking-[0.18em] uppercase text-white"
            >
              Password <span aria-hidden="true">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                ref={passwordInputRef}
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                aria-invalid={Boolean(displayError && !password)}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Enter password"
                className="w-full min-h-12 border border-black bg-black pl-3.5 pr-12 text-white placeholder:text-neutral-500"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-0.5 inline-flex items-center justify-center min-h-11 min-w-11 text-neutral-400 hover:text-white cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || googleSubmitting || !isFirebaseConfigured}
            className="w-full inline-flex items-center justify-center gap-2 min-h-12 bg-black text-white px-6 text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Verifying Credentials...' : 'Sign In as Admin'}</span>
          </button>
        </form>

        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-neutral-200" />
          <span className="text-[10px] tracking-[0.2em] uppercase text-neutral-500">Or</span>
          <div className="h-px flex-1 bg-neutral-200" />
        </div>

        <GoogleAuthButton
          onClick={handleGoogleAdminSignIn}
          loading={googleSubmitting}
          disabled={!isFirebaseConfigured || submitting}
          monochrome
        />

        <p className="border-t border-neutral-800 pt-5 text-xs text-neutral-400 leading-relaxed">
          Public admin registration is disabled. Administrator sign-in via email or Google requires
          an active verified admin record in Firebase.
        </p>
      </section>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] tracking-[0.2em] uppercase text-neutral-400">
        STREET.THEORYY — Protected Admin Gateway
      </footer>
    </main>
  );
}

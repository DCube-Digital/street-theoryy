import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import BrandWordmark from '../../components/common/BrandWordmark';
import FirebaseConfigNotice from '../../components/common/FirebaseConfigNotice';
import LoadingScreen from '../../components/common/LoadingScreen';
import { isFirebaseConfigured } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function Login() {
  useDocumentTitle('Customer Login');
  const { isAuthenticated, loading, authError, clearAuthError, loginWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from;
  const redirectTo = from ? `${from.pathname || '/'}${from.search || ''}` : '/';

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  if (loading && !submitting) {
    return <LoadingScreen message="Checking authentication status..." tone="light" />;
  }

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleGoogleSignIn = async () => {
    setLocalError('');
    clearAuthError();
    setSubmitting(true);

    try {
      await loginWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setLocalError(getReadableFirebaseError(err, 'Google sign-in failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <main
      id="storefront" tabIndex={-1}
      className="min-h-dvh bg-canvas text-ink flex flex-col justify-between px-4 py-8 sm:px-6"
    >
      <div className="mx-auto w-full max-w-md flex items-center justify-start">
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-11 text-xs tracking-[0.18em] uppercase text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Home</span>
        </Link>
      </div>

      <section className="mx-auto w-full max-w-md my-10 border border-line bg-canvas p-6 sm:p-10 space-y-8">
        <div className="space-y-4 text-center">
          <BrandWordmark subtitle="Men's Apparel" tone="light" />
          <div className="h-px w-12 bg-line mx-auto" aria-hidden="true" />
          <h1 className="text-2xl sm:text-3xl font-light tracking-[0.08em] text-ink uppercase">
            Sign In
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Sign in with your Google account to explore STREET.THEORYY collections, manage your
            cart, and place orders via WhatsApp.
          </p>
        </div>

        <FirebaseConfigNotice tone="light" />

        {displayError ? (
          <div
            role="alert"
            className="flex items-start gap-3 border border-ink bg-surface p-3.5 text-sm text-ink"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-ink" aria-hidden="true" />
            <span>{displayError}</span>
          </div>
        ) : null}

        <div className="space-y-4">
          <GoogleAuthButton
            onClick={handleGoogleSignIn}
            loading={submitting}
            disabled={!isFirebaseConfigured}
          />
          <p className="text-xs text-center text-ink-muted leading-relaxed">
            New accounts receive a unique STREET.THEORYY Customer ID automatically upon first
            Google sign-in.
          </p>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] tracking-[0.2em] uppercase text-ink-muted">
        STREET.THEORYY — Contemporary Men&apos;s Apparel
      </footer>
    </main>
  );
}

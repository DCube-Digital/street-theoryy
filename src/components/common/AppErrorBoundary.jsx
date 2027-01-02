import { Component } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import BrandWordmark from './BrandWordmark';

/**
 * Top-level fallback boundary so unexpected render exceptions never turn the app
 * into a silent black screen.
 */
class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled application render error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-dvh bg-canvas text-ink flex items-center justify-center px-4 py-10">
          <section
            role="alert"
            className="w-full max-w-md border border-line bg-surface p-6 sm:p-8 space-y-5"
          >
            <BrandWordmark subtitle="Application Recovery" tone="light" />
            <div className="flex items-start gap-3 border border-red-400/70 bg-red-950/40 p-4 text-sm text-red-100">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em]">
                  Unable to Display Page
                </p>
                <p className="text-xs text-red-200 break-words">{this.state.message}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 min-h-11 bg-ink text-canvas px-5 text-xs font-medium tracking-[0.16em] uppercase hover:bg-chrome-bright transition-colors cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reload Page</span>
              </button>
              <a
                href="/"
                className="inline-flex items-center min-h-11 border border-line px-5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:border-ink transition-colors"
              >
                Go Home
              </a>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

export default AppErrorBoundary;

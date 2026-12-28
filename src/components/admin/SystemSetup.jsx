import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Settings } from 'lucide-react';
import { initializeSequentialCounters } from '../../services/orderService';

/**
 * System Setup Component
 * 
 * Provides administrative tools for system initialization and setup.
 * This should be accessible only to verified admins.
 */
export default function SystemSetup() {
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleInitializeCounters = async () => {
    setStatus('loading');
    setError(null);
    setResult(null);

    try {
      const initResult = await initializeSequentialCounters();
      setResult(initResult);
      
      if (initResult.errors.length > 0) {
        setStatus('error');
        setError('Some counters failed to initialize. See details below.');
      } else if (initResult.initialized.length > 0) {
        setStatus('success');
      } else {
        setStatus('success');
      }
    } catch (err) {
      setStatus('error');
      setError(err.message || 'Failed to initialize counters');
      console.error('Counter initialization error:', err);
    }
  };

  return (
    <div className="bg-black rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-6">
        <Settings className="w-6 h-6 text-gray-700" />
        <h2 className="text-xl font-semibold text-gray-900">System Setup</h2>
      </div>

      <div className="space-y-6">
        {/* Counter Initialization Section */}
        <div className="border border-gray-200 rounded-lg p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Initialize Sequential Counters
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            Initialize the counter documents required for generating sequential customer IDs and order IDs.
            This needs to be run once when setting up a new Firebase project.
          </p>

          {status === 'idle' && (
            <button
              onClick={handleInitializeCounters}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Initialize Counters
            </button>
          )}

          {status === 'loading' && (
            <div className="flex items-center gap-2 text-blue-600">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Initializing counters...</span>
            </div>
          )}

          {status === 'success' && result && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 text-green-700 bg-green-50 p-4 rounded-lg">
                <CheckCircle2 className="w-5 h-5 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium">Initialization Complete</p>
                  <div className="text-sm mt-2 space-y-1">
                    {result.initialized.length > 0 && (
                      <p>✓ Initialized: {result.initialized.join(', ')}</p>
                    )}
                    {result.skipped.length > 0 && (
                      <p>• Already exist: {result.skipped.join(', ')}</p>
                    )}
                  </div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="flex items-start gap-2 text-red-700 bg-red-50 p-4 rounded-lg">
                  <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium">Some Errors Occurred</p>
                    <div className="text-sm mt-2 space-y-1">
                      {result.errors.map((err, idx) => (
                        <p key={idx}>
                          ✗ {err.counterId}: {err.error} ({err.code})
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={() => setStatus('idle')}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Reset
              </button>
            </div>
          )}

          {status === 'error' && error && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 text-red-700 bg-red-50 p-4 rounded-lg">
                <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium">Initialization Failed</p>
                  <p className="text-sm mt-1">{error}</p>
                  
                  {error.includes('permission') && (
                    <div className="mt-3 text-sm">
                      <p className="font-medium">Troubleshooting:</p>
                      <ul className="list-disc list-inside mt-1 space-y-1">
                        <li>Ensure Firestore security rules allow counter creation</li>
                        <li>Verify you are logged in as an admin user</li>
                        <li>Or manually create counter documents in Firebase Console</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {result && result.errors.length > 0 && (
                <div className="text-sm text-gray-700 bg-neutral-900 p-3 rounded">
                  <p className="font-medium mb-1">Error Details:</p>
                  {result.errors.map((err, idx) => (
                    <p key={idx} className="font-mono text-xs">
                      {err.counterId}: {err.error}
                    </p>
                  ))}
                </div>
              )}

              <button
                onClick={() => {
                  setStatus('idle');
                  setError(null);
                  setResult(null);
                }}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Try Again
              </button>
            </div>
          )}
        </div>

        {/* Information Panel */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-medium text-blue-900 mb-2">
            What does this do?
          </h4>
          <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
            <li>Creates <code className="bg-blue-100 px-1 rounded">counters/customers</code> document</li>
            <li>Creates <code className="bg-blue-100 px-1 rounded">counters/orders</code> document</li>
            <li>Initializes both counters with count: 0</li>
            <li>Required for sequential ID generation (ST-CUS-000001, ST-ORD-000001)</li>
          </ul>
        </div>

        {/* Manual Setup Instructions */}
        <div className="bg-neutral-900 border border-gray-200 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-900 mb-2">
            Manual Setup (Alternative)
          </h4>
          <p className="text-sm text-gray-600 mb-2">
            If automatic initialization fails, you can manually create these documents in Firebase Console:
          </p>
          <div className="text-sm font-mono bg-black p-3 rounded border border-gray-200 space-y-2">
            <div>
              <p className="text-gray-500">Collection: counters</p>
              <p className="text-gray-900">Document ID: customers</p>
              <p className="text-gray-700">{'{ count: 0, updatedAt: <timestamp> }'}</p>
            </div>
            <div className="border-t border-gray-200 pt-2">
              <p className="text-gray-500">Collection: counters</p>
              <p className="text-gray-900">Document ID: orders</p>
              <p className="text-gray-700">{'{ count: 0, updatedAt: <timestamp> }'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { AlertTriangle } from 'lucide-react';
import { isFirebaseConfigured, missingFirebaseEnvKeys } from '../../config/firebase';

export default function FirebaseConfigNotice({ tone = 'light' }) {
  if (isFirebaseConfigured) return null;

  const isDark = tone === 'dark';

  return (
    <div
      role="alert"
      className={`border p-4 text-left text-sm space-y-2 ${
        isDark
          ? 'border-amber-400/50 bg-obsidian-elevated text-chrome'
          : 'border-ink bg-surface text-ink'
      }`}
    >
      <div className={`flex items-center gap-2 font-medium ${isDark ? 'text-amber-300' : 'text-ink'}`}>
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Firebase configuration required</span>
      </div>
      <p className={`text-xs leading-relaxed ${isDark ? 'text-chrome-muted' : 'text-ink-muted'}`}>
        Copy <code className={isDark ? 'text-chrome-bright' : 'text-ink font-medium'}>.env.example</code> to{' '}
        <code className={isDark ? 'text-chrome-bright' : 'text-ink font-medium'}>.env</code> and fill in your
        Firebase Web App credentials before signing in:
      </p>
      <ul className={`list-disc pl-5 text-xs space-y-0.5 ${isDark ? 'text-chrome-muted' : 'text-ink-muted'}`}>
        {missingFirebaseEnvKeys.map((key) => (
          <li key={key}>
            <code className={isDark ? 'text-chrome-bright' : 'text-ink'}>{key}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

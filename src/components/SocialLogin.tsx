import React from 'react';
import { toast } from 'sonner';
import { useLanguage } from '../i18n/LanguageContext';

// Google and Apple, through Cognito. Each works once it is an identity provider of the user pool and this site's
// /callback is among the app client's addresses. A Cognito sign-in does not open the dashboard: only /api/login does.
const PROVIDERS = [
  {
    id: 'Google' as const,
    label: 'login.continueWithGoogle',
    paths: [
      'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z',
      'M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z',
      'M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z',
      'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z',
    ],
  },
  {
    id: 'Apple' as const,
    label: 'login.continueWithApple',
    paths: [
      'M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z',
    ],
  },
];

const SocialLogin: React.FC<{ disabled: boolean }> = ({ disabled }) => {
  const { t } = useLanguage();
  const [busy, setBusy] = React.useState(false);

  // the browser's back button can bring this page back as it was left, with the buttons off
  React.useEffect(() => {
    const back = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const go = async (provider: 'Google' | 'Apple') => {
    setBusy(true);
    try {
      const { forgetUnfinishedSignIn, signInWithRedirect } = await import('../lib/auth');
      forgetUnfinishedSignIn();
      await signInWithRedirect({ provider });
    } catch (error) {
      console.error(`${provider} login error:`, error);
      toast.error(t('login.errors.accessDenied'), { className: 'error-toast' });
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 my-6 text-sm text-gray-400">
        <span className="flex-1 border-t border-gray-700" />
        {t('login.orContinueWith')}
        <span className="flex-1 border-t border-gray-700" />
      </div>
      <div className="space-y-3">
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => go(p.id)}
            disabled={disabled || busy}
            className="w-full flex items-center justify-center px-4 py-3 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-800 hover:border-purple-500 transition-colors disabled:opacity-50"
          >
            <svg aria-hidden="true" className="h-5 w-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
              {p.paths.map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
            {t(p.label)}
          </button>
        ))}
      </div>
    </>
  );
};

export default SocialLogin;

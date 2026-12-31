import React from 'react';
import { toast } from 'sonner';
import { Zap } from 'lucide-react';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useLanguage } from '../i18n/LanguageContext';

const MIN = 12; // the same as in netlify/lib/access.mjs, which has the last word

// The second step of a first sign-in, inside the login panel: trades the initial password for the person's own.
// The fields stay type="password", with no button to show them: the session recorders in public/index.html leave
// password fields out, and would copy anything typed in a plain one.
const FirstPassword: React.FC<{ id: string; user: string; password: string; onDone: () => void; onExpired: () => void }> = ({
  id,
  user,
  password,
  onDone,
  onExpired,
}) => {
  const { t } = useLanguage();
  const [next, setNext] = React.useState('');
  const [again, setAgain] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const fail = (error: string) => toast.error(t(`login.errors.${error}`), { className: 'error-toast' });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== again) return fail('mismatch');
    if (next.length < MIN || next === password) return fail('weak');
    setSaving(true);
    let error = 'unavailable';
    try {
      const res = await fetch('/api/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, password, newPassword: next }),
      });
      if (res.ok) return onDone();
      if (res.status === 401) {
        // the initial password no longer serves, for instance because it was already traded in another tab
        fail('invalid');
        return onExpired();
      }
      if (res.status === 422) error = 'weak';
      if (res.status === 429) error = 'tooMany';
    } catch {
      // offline, or the function did not answer: unavailable
    }
    fail(error);
    setSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-gray-300 text-sm" id={`${id}-text`}>{t('login.first.text')}</p>
      {/* tells the browser's password manager whose password it is saving */}
      <input type="text" name="username" autoComplete="username" value={user} readOnly hidden />
      <div>
        <Label htmlFor={`${id}-new`} className="text-gray-300 text-sm mb-2 block">
          {t('login.first.new')}
        </Label>
        <Input
          id={`${id}-new`}
          name="new-password"
          autoComplete="new-password"
          type="password"
          autoFocus
          aria-describedby={`${id}-text`}
          placeholder={t('login.passwordPlaceholder')}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
          className="cyber-input w-full"
        />
      </div>

      <div>
        <Label htmlFor={`${id}-again`} className="text-gray-300 text-sm mb-2 block">
          {t('login.first.repeat')}
        </Label>
        <Input
          id={`${id}-again`}
          name="new-password-again"
          autoComplete="new-password"
          type="password"
          placeholder={t('login.passwordPlaceholder')}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          required
          className="cyber-input w-full"
        />
      </div>

      <button type="submit" disabled={saving} className="cyber-button w-full justify-center">
        {saving ? (
          <>
            <div className="spinner mr-2"></div>
            {t('login.first.saving')}
          </>
        ) : (
          <>
            <Zap className="h-4 w-4 mr-2" />
            {t('login.first.save')}
          </>
        )}
      </button>
    </form>
  );
};

export default FirstPassword;

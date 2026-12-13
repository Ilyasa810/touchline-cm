import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  Eye,
  EyeOff,
  X,
  Loader2,
} from 'lucide-react';

function mapFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  if (
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    msg.includes('user-not-found') ||
    msg.includes('wrong-password') ||
    msg.includes('invalid-credential')
  ) {
    return 'Email atau kata sandi salah. Periksa kembali data Anda.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return 'Email sudah dipakai oleh akun lain. Silakan masuk atau gunakan email berbeda.';
  }
  if (code === 'auth/weak-password' || msg.includes('weak-password')) {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter dengan kombinasi huruf dan angka.';
  }
  if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return 'Terlalu banyak percobaan masuk. Tunggu beberapa saat sebelum mencoba lagi.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user')
  ) {
    return 'Jendela masuk Google ditutup sebelum selesai. Silakan coba lagi.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return `Domain ini (${window.location.hostname}) belum diizinkan di Firebase Authentication. Tambahkan ke Authorized domains di Firebase Console.`;
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Metode masuk ini belum diaktifkan di Firebase Console.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Koneksi jaringan bermasalah. Periksa internet Anda dan coba lagi.';
  }
  return 'Terjadi kendala saat memproses permintaan. Silakan coba lagi.';
}

const FOCUS_RING_CLS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--club-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--app-surface)]';

const INPUT_CLS =
  'w-full min-h-[44px] rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] px-4 py-2.5 text-base text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] transition-colors focus:border-[var(--club-primary)] focus:ring-1 focus:ring-[var(--club-primary)] focus:outline-none disabled:opacity-60';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, enterGuestMode } =
    useAuth();
  const { themeMode, toggleThemeMode } = useTheme();
  const { language, setLanguage, t } = useLanguage();

  const [isRegister, setIsRegister] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const triggerError = (msg: string) => {
    setError(msg);
    setShakeKey((k) => k + 1);
  };

  const switchMode = (register: boolean) => {
    setIsRegister(register);
    setError(null);
    setSuccessMsg(null);
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email.trim() || !password) {
      triggerError(t('auth.errMissingFields'));
      return;
    }
    if (password.length < 6) {
      triggerError(t('auth.errMinPassword'));
      return;
    }
    if (isRegister && password !== confirmPassword) {
      triggerError(t('auth.errPasswordMismatch'));
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await signUpWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err: unknown) {
      triggerError(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      triggerError(t('auth.errNeedEmailForReset'));
      return;
    }

    setLoading(true);
    try {
      await resetPassword(email.trim());
      setSuccessMsg(t('auth.resetSent', { email: email.trim() }));
    } catch (err: unknown) {
      triggerError(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      triggerError(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)] grid grid-cols-1 min-[900px]:grid-cols-2 relative overflow-x-hidden">
      {/* Top-Right Controls: ID | EN + Theme Toggle */}
      <div className="fixed top-5 right-5 z-20 flex items-center gap-2">
        <div
          role="group"
          aria-label="Language"
          className="flex items-center rounded-full bg-[var(--app-surface-2)] border border-[var(--app-border)] p-0.5"
        >
          <button
            type="button"
            onClick={() => setLanguage('id')}
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING_CLS} ${
              language === 'id'
                ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
            }`}
          >
            ID
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING_CLS} ${
              language === 'en'
                ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
            }`}
          >
            EN
          </button>
        </div>

        <button
          type="button"
          onClick={toggleThemeMode}
          aria-label={themeMode === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] cursor-pointer transition-colors motion-reduce:transition-none ${FOCUS_RING_CLS}`}
        >
          {themeMode === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-700" />
          )}
        </button>
      </div>

      {/* Left Panel (Desktop >=900px) */}
      <div className="hidden min-[900px]:flex flex-col justify-between p-12 lg:p-16 bg-[var(--app-bg)]">
        <div className="text-xs font-bold uppercase tracking-widest text-[var(--app-text)]">
          {t('auth.appName')}
        </div>

        <div className="max-w-md space-y-5 my-auto">
          <h1 className="text-4xl lg:text-5xl font-light tracking-tight text-[var(--app-text)] leading-[1.15]">
            {t('auth.heroTitle')}
          </h1>
          <div className="w-16 h-[2px] bg-[var(--app-text)]/80" aria-hidden="true" />
          <p className="text-sm text-[var(--app-text-muted)] leading-relaxed">
            {t('auth.heroSubtitle')}
          </p>
        </div>

        <div />
      </div>

      {/* Right Panel (Form) */}
      <div className="flex flex-col justify-center items-center px-6 py-10 min-[900px]:px-12 bg-[var(--app-surface)]">
        {/* Compact Mobile Header (<900px) */}
        <div className="min-[900px]:hidden w-full max-w-[380px] mb-8">
          <div className="text-xs font-bold uppercase tracking-widest text-[var(--app-text-muted)] mb-2">
            {t('auth.appName')}
          </div>
          <p className="text-lg font-light text-[var(--app-text)]">
            {t('auth.heroTitle')}
          </p>
        </div>

        <div className="w-full max-w-[380px] space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--app-text)]">
              {isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}
            </h2>
            <p className="text-sm text-[var(--app-text-muted)]">
              {isRegister ? t('auth.registerSubtitle') : t('auth.loginSubtitle')}
            </p>
          </div>

          {error && (
            <div
              key={`err-${shakeKey}`}
              role="alert"
              className="auth-shake motion-reduce:animate-none p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-snug">{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Tutup pesan error"
                className={`shrink-0 p-1 rounded-lg hover:bg-rose-500/20 cursor-pointer ${FOCUS_RING_CLS}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-snug">{successMsg}</span>
              <button
                type="button"
                onClick={() => setSuccessMsg(null)}
                aria-label="Tutup pesan sukses"
                className={`shrink-0 p-1 rounded-lg hover:bg-emerald-500/20 cursor-pointer ${FOCUS_RING_CLS}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[var(--app-text-secondary)] mb-1.5"
                >
                  Nama
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama Lengkap"
                  disabled={loading}
                  className={INPUT_CLS}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[var(--app-text-secondary)] mb-1.5"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                disabled={loading}
                className={INPUT_CLS}
                required
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[var(--app-text-secondary)] mb-1.5"
              >
                Kata sandi
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  disabled={loading}
                  className={`${INPUT_CLS} pr-11`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  disabled={loading}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer ${FOCUS_RING_CLS}`}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-[var(--app-text-secondary)] mb-1.5"
                >
                  Konfirmasi kata sandi
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    disabled={loading}
                    className={`${INPUT_CLS} pr-11`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Sembunyikan konfirmasi kata sandi'
                        : 'Tampilkan konfirmasi kata sandi'
                    }
                    disabled={loading}
                    className={`absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer ${FOCUS_RING_CLS}`}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={loading}
                className={`w-full min-h-[44px] rounded-full bg-[var(--club-primary)] hover:bg-[var(--club-primary-hover)] text-[var(--club-primary-fg)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${FOCUS_RING_CLS}`}
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />}
                <span>{loading ? t('common.processing') : isRegister ? t('auth.registerBtn') : t('auth.loginBtn')}</span>
              </button>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className={`w-full min-h-[44px] rounded-full bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${FOCUS_RING_CLS}`}
              >
                <span>{isRegister ? t('auth.googleRegisterBtn') : t('auth.googleLoginBtn')}</span>
              </button>

              {isRegister ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => switchMode(false)}
                  className={`w-full min-h-[44px] rounded-full bg-[var(--app-surface-2)]/70 hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--club-accent-text)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${FOCUS_RING_CLS}`}
                >
                  {t('auth.hasAccountBtn')}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleForgotPassword}
                    className={`w-full min-h-[44px] rounded-full bg-[var(--app-surface-2)]/70 hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--club-accent-text)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${FOCUS_RING_CLS}`}
                  >
                    {t('auth.forgotPasswordBtn')}
                  </button>

                  <div className="flex items-center justify-between pt-2 text-xs text-[var(--app-text-muted)]">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={enterGuestMode}
                      className={`hover:text-[var(--app-text)] transition-colors cursor-pointer py-1 px-2 rounded ${FOCUS_RING_CLS}`}
                    >
                      {t('auth.guestBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => switchMode(true)}
                      className={`hover:text-[var(--app-text)] transition-colors cursor-pointer py-1 px-2 rounded ${FOCUS_RING_CLS}`}
                    >
                      {t('auth.noAccountBtn')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

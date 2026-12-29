import { useState } from 'react';
import {
  ShieldCheck,
  Globe,
  Lock,
  UserCheck,
  ArrowRight,
  ArrowLeft,
  Fingerprint,
  KeyRound,
  AlertTriangle,
  Copy,
  Check,
  CheckCircle2,
  LogOut,
  QrCode,
} from 'lucide-react';
import { apiRequest, setSessionToken } from '../api';
import { signInWithGooglePopup, signOutGoogle } from '../firebaseAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { HarmzyAvatar } from './HarmzyAvatar';
import { LANGUAGE_OPTIONS } from '../i18n';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../currencies';
import type { AccountType, CurrencyCode, SupportedLanguage, UserSessionPayload } from '../types';

interface OnboardingFlowProps {
  onAuthenticated: (user: UserSessionPayload) => void;
}

interface VerifiedGoogleState {
  email: string;
  displayName: string;
  photoUrl?: string;
  idToken: string;
  registrationToken: string;
  exists: boolean;
}

const STEP_LABELS = [
  'Google sign-in',
  'Language',
  'Banking vault',
  'Profile & KYC',
  'Ready',
];

function isSafeGooglePhoto(url?: string): url is string {
  return Boolean(
    url && /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com\/[^\s"'<>]+$/i.test(url),
  );
}

function generateRecoveryPhrase(): string {
  const words = [
    'SAPPHIRE',
    'HARARE',
    'VAULT',
    'RIVER',
    'CIPHER',
    'SAVANNA',
    'CEDAR',
    'BEACON',
    'LEDGER',
    'SHIELD',
    'GRANITE',
    'SUMMIT',
  ];
  const picked: string[] = [];
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * words.length);
    picked.push(words[idx]);
  }
  return picked.join('-');
}

function AppBrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const iconSize = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const titleSize = size === 'sm' ? 'text-lg' : 'text-xl';
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <div
        className={`${iconBox} bg-gradient-to-br from-[#0F2744] to-blue-700 flex items-center justify-center shadow-sm`}
      >
        <QrCode className={`${iconSize} text-white`} />
      </div>
      <div className="leading-none">
        <span className={`font-display ${titleSize} font-bold tracking-tight text-[#0F2744] block`}>
          HM QR Banking
        </span>
        <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
          Made by Harmony Mugadza
        </span>
      </div>
    </div>
  );
}

function VerifiedAccountBadge({
  email,
  displayName,
  photoUrl,
  onSwitch,
}: {
  email: string;
  displayName: string;
  photoUrl?: string;
  onSwitch: () => void;
}) {
  const [imgBroken, setImgBroken] = useState(false);
  const safePhoto = !imgBroken && isSafeGooglePhoto(photoUrl) ? photoUrl : '';
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'G';

  return (
    <div className="flex items-center justify-between gap-3 p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl">
      <div className="flex items-center gap-3 min-w-0">
        {safePhoto ? (
          <img
            src={safePhoto}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgBroken(true)}
            className="w-10 h-10 rounded-full object-cover border border-blue-300 shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-blue-700 flex items-center justify-center text-xs font-semibold text-white shrink-0">
            {initials}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">{displayName}</p>
          <p className="text-xs text-blue-700 truncate">{email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onSwitch}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
      >
        <LogOut className="w-3.5 h-3.5" />
        Switch
      </button>
    </div>
  );
}

export function OnboardingFlow({ onAuthenticated }: OnboardingFlowProps) {
  const [mode, setMode] = useState<'signin' | 'register' | 'recover'>('signin');
  const [heroBroken, setHeroBroken] = useState(false);

  const [googleAuth, setGoogleAuth] = useState<VerifiedGoogleState | null>(null);

  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [vaultPin, setVaultPin] = useState('');
  const [vaultPassword, setVaultPassword] = useState('');
  const [biometricEnabled, setBiometricEnabled] = useState(true);
  const [recoveryPhrase] = useState(() => generateRecoveryPhrase());
  const [copiedPhrase, setCopiedPhrase] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('1996-05-12');
  const [residentialCity, setResidentialCity] = useState('Harare, Zimbabwe');
  const [accountType, setAccountType] = useState<AccountType>('personal');
  const [startingCurrency, setStartingCurrency] = useState<CurrencyCode>('USD');

  const [loginMode, setLoginMode] = useState<'pin' | 'password'>('pin');
  const [loginCredential, setLoginCredential] = useState('');

  const [recoverPhrase, setRecoverPhrase] = useState('');
  const [recoverNewPin, setRecoverNewPin] = useState('');
  const [recoverToken, setRecoverToken] = useState('');
  const [recoverConnectSentinel, setRecoverConnectSentinel] = useState(true);
  const [recoverSentinelPairing, setRecoverSentinelPairing] = useState<{
    sentinelToken: string;
    tokenFingerprint: string;
    sentinelLabel: string;
    user: UserSessionPayload;
  } | null>(null);
  const [copiedSentinelToken, setCopiedSentinelToken] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleResetGoogle = async () => {
    await signOutGoogle();
    setGoogleAuth(null);
    setRecoverToken('');
    setLoginCredential('');
    setStep(1);
    setError('');
  };

  const handleGoogleConnect = async (purpose: 'signin' | 'register' | 'recover') => {
    setBusy(true);
    setError('');
    try {
      const { idToken } = await signInWithGooglePopup();
      const verified = await apiRequest<{
        exists: boolean;
        email: string;
        displayName: string;
        photoUrl?: string;
        registrationToken: string;
      }>('/api/auth/google/verify', {
        method: 'POST',
        body: JSON.stringify({ idToken, purpose }),
      });

      const state: VerifiedGoogleState = {
        email: verified.email,
        displayName: verified.displayName,
        photoUrl: verified.photoUrl,
        idToken,
        registrationToken: verified.registrationToken,
        exists: verified.exists,
      };
      setGoogleAuth(state);
      setFullName((prev) => prev || verified.displayName);

      if (purpose === 'recover') {
        setRecoverToken(verified.registrationToken);
        return;
      }

      if (verified.exists) {
        setMode('signin');
        setLoginCredential('');
      } else {
        setMode('register');
        setStep(2);
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('popup-closed-by-user')) {
        setError('Google sign-in window was closed before completing.');
      } else if (raw.includes('popup-blocked')) {
        setError('Popup was blocked by your browser. Please allow popups and try again.');
      } else if (raw.includes('cancelled-popup-request')) {
        setError('Another sign-in window is already open.');
      } else {
        setError(raw || 'Google sign-in failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAuth) {
      setError('Sign in with Google first to verify your account.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ sessionToken: string; user: UserSessionPayload }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            idToken: googleAuth.idToken,
            credential: loginCredential,
            mode: loginMode,
          }),
        },
      );
      setSessionToken(res.sessionToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock banking vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAuth) {
      setMode('register');
      setStep(1);
      setError('Please sign in with Google first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ sessionToken: string; user: UserSessionPayload }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            registrationToken: googleAuth.registrationToken,
            language,
            vaultPin,
            vaultPassword,
            biometricEnabled,
            recoveryPhrase,
            fullName,
            phone,
            nationalId,
            dateOfBirth,
            residentialCity,
            primaryAccountType: accountType,
            startingCurrency,
          }),
        },
      );
      setSessionToken(res.sessionToken);
      setStep(5);
      setTimeout(() => onAuthenticated(res.user), 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoverToken) {
      setError('Verify your Google account first to recover vault access.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{
        sessionToken: string;
        user: UserSessionPayload;
        sentinelPairing?: {
          sentinelToken: string;
          tokenFingerprint: string;
          sentinelLabel: string;
        };
      }>('/api/vault/recover', {
        method: 'POST',
        body: JSON.stringify({
          registrationToken: recoverToken,
          recoveryPhrase: recoverPhrase,
          newPin: recoverNewPin,
          connectSentinel: recoverConnectSentinel,
          sentinelLabel: 'HM Sentinel Guard',
        }),
      });
      setSessionToken(res.sessionToken);
      setRecoverPhrase('');
      setRecoverNewPin('');
      if (res.sentinelPairing) {
        setRecoverSentinelPairing({
          ...res.sentinelPairing,
          user: res.user,
        });
      } else {
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="w-full bg-white border-b border-slate-200/80">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <AppBrandMark size="sm" />

          <div className="flex items-center gap-6 text-sm">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
              }}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mode === 'signin'
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setStep(googleAuth && !googleAuth.exists ? 2 : 1);
                setError('');
              }}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mode === 'register'
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMode('register');
              setStep(googleAuth && !googleAuth.exists ? 2 : 1);
              setError('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            Get Started
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left Visual Story Column */}
        <section className="lg:col-span-6 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <h1 className="text-4xl lg:text-5xl font-display font-bold leading-[1.08] tracking-tight text-[#0F2744]">
              HM QR Banking built for secure modern payments
            </h1>
            <p className="text-base text-slate-600 max-w-xl leading-relaxed">
              Sign in with your verified Google account, protect your encrypted Banking Vault with a separate PIN and password, link your full settlement bank details, and manage signed QR payment requests in USD and ZWG.
            </p>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white flex-1 min-h-[280px] shadow-sm">
            {!heroBroken ? (
              <img
                src="/src/assets/images/blue_white_banking_hero_1798016893596.jpg"
                alt="Sapphire blue translucent banking card on smooth white marble"
                referrerPolicy="no-referrer"
                onError={() => setHeroBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-blue-50 via-white to-blue-100 flex items-center justify-center p-8">
                <ShieldCheck className="w-16 h-16 text-blue-700/40" />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F2744]/95 via-[#0F2744]/75 to-transparent p-6">
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-white font-semibold">8 Languages</p>
                  <p className="text-blue-100 mt-0.5">English, Shona, Ndebele, Xhosa &amp; more</p>
                </div>
                <div>
                  <p className="text-white font-semibold">Merchant Ready</p>
                  <p className="text-blue-100 mt-0.5">Encrypted Integration ID &amp; Key</p>
                </div>
                <div>
                  <p className="text-white font-semibold">USD &amp; ZWG</p>
                  <p className="text-blue-100 mt-0.5">Starts at 0.00 — zero fake funds</p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            HM QR Banking — Made by Harmony Mugadza. Official partner bank endorsements, external clearing, and live merchant gateway approvals must be confirmed directly with your licensed payment provider.
          </p>
        </section>

        {/* Right Interactive Real Google Auth / Vault Wizard */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-sm">
          {mode === 'signin' && (
            <div className="space-y-6 my-auto">
              {/* Prominent App Name inside the Sign-In card */}
              <div className="pb-5 border-b border-slate-100">
                <AppBrandMark size="md" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                  Sign in to HM QR Banking
                </h2>
                <p className="text-xs font-medium text-blue-700">
                  Made by Harmony Mugadza
                </p>
                <p className="text-sm text-slate-600">
                  Verify your real Google account first. Your Banking Vault PIN or password stays separate to authorize payments.
                </p>
              </div>

              <HarmzyAvatar variant="signin" initialMode="wave" />

              {!googleAuth || !googleAuth.exists ? (
                <div className="space-y-4">
                  <GoogleSignInButton
                    onClick={() => void handleGoogleConnect('signin')}
                    loading={busy}
                    label="Sign in with Google"
                  />
                  {error && (
                    <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setStep(1);
                        setError('');
                      }}
                      className="font-medium hover:text-blue-700 cursor-pointer"
                    >
                      New to HM QR Banking? Create account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('recover');
                        setRecoverToken('');
                        setError('');
                      }}
                      className="font-medium hover:text-blue-700 cursor-pointer"
                    >
                      Recover locked vault
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <VerifiedAccountBadge
                    email={googleAuth.email}
                    displayName={googleAuth.displayName}
                    photoUrl={googleAuth.photoUrl}
                    onSwitch={() => void handleResetGoogle()}
                  />

                  <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('pin');
                        setLoginCredential('');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        loginMode === 'pin'
                          ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Vault PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('password');
                        setLoginCredential('');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        loginMode === 'password'
                          ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Vault Password
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="login-cred" className="text-xs font-medium text-slate-700">
                      {loginMode === 'pin' ? 'Vault PIN' : 'Vault Password'}
                    </label>
                    <input
                      id="login-cred"
                      type="password"
                      required
                      inputMode={loginMode === 'pin' ? 'numeric' : 'text'}
                      value={loginCredential}
                      onChange={(e) =>
                        setLoginCredential(
                          loginMode === 'pin'
                            ? e.target.value.replace(/\D/g, '')
                            : e.target.value,
                        )
                      }
                      placeholder={
                        loginMode === 'pin' ? 'Enter your Vault PIN' : 'Enter vault password'
                      }
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer shadow-xs"
                  >
                    {busy ? 'Unlocking Vault...' : 'Unlock Banking Vault'}
                  </button>

                  <div className="flex justify-end text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('recover');
                        setRecoverToken(googleAuth.registrationToken);
                        setError('');
                      }}
                      className="hover:text-blue-700 cursor-pointer"
                    >
                      Forgot PIN? Recover vault
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {mode === 'recover' && (
            <div className="space-y-5 my-auto">
              <div className="pb-4 border-b border-slate-100">
                <AppBrandMark size="sm" />
              </div>
              <div>
                <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                  Vault Recovery &amp; HM Sentinel
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Verify your registered Google account and enter your offline recovery code to set a new Vault PIN and optionally connect to HM Sentinel.
                </p>
              </div>

              {recoverSentinelPairing ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 p-3.5 bg-blue-50 border border-blue-200 rounded-xl">
                    <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-blue-900 space-y-1">
                      <p className="font-semibold text-sm text-[#0F2744]">
                        Vault restored &amp; HM Sentinel connected
                      </p>
                      <p>
                        Label: <strong>{recoverSentinelPairing.sentinelLabel}</strong> · Fingerprint:{' '}
                        <span className="font-mono font-semibold">
                          {recoverSentinelPairing.tokenFingerprint}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F2744]">
                        Signed HM Sentinel Token (shown once)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(recoverSentinelPairing.sentinelToken);
                          setCopiedSentinelToken(true);
                          window.setTimeout(() => setCopiedSentinelToken(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 rounded-md cursor-pointer"
                      >
                        {copiedSentinelToken ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedSentinelToken ? 'Copied' : 'Copy Token'}
                      </button>
                    </div>
                    <p className="text-[11px] font-mono text-[#0F2744] break-all bg-white border border-slate-200 rounded-lg p-2.5">
                      {recoverSentinelPairing.sentinelToken}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Paste this signed token into HM Sentinel (or view the pairing QR inside your Banking Vault). Your raw recovery code is never embedded in the token.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const nextUser = recoverSentinelPairing.user;
                      setRecoverSentinelPairing(null);
                      setCopiedSentinelToken(false);
                      onAuthenticated(nextUser);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Continue to Dashboard
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : !recoverToken || !googleAuth ? (
                <div className="space-y-4">
                  <GoogleSignInButton
                    onClick={() => void handleGoogleConnect('recover')}
                    loading={busy}
                    label="Verify account with Google"
                  />
                </div>
              ) : (
                <form onSubmit={handleCompleteRecovery} className="space-y-4">
                  <VerifiedAccountBadge
                    email={googleAuth.email}
                    displayName={googleAuth.displayName}
                    photoUrl={googleAuth.photoUrl}
                    onSwitch={() => void handleResetGoogle()}
                  />
                  <div className="space-y-1.5">
                    <label htmlFor="rec-phrase" className="text-xs font-medium text-slate-700">
                      Vault Recovery Code
                    </label>
                    <input
                      id="rec-phrase"
                      type="text"
                      required
                      value={recoverPhrase}
                      onChange={(e) => setRecoverPhrase(e.target.value.toUpperCase())}
                      placeholder="WORD-WORD-WORD-WORD"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="rec-pin" className="text-xs font-medium text-slate-700">
                      New Vault PIN (4–8 digits)
                    </label>
                    <input
                      id="rec-pin"
                      type="password"
                      required
                      maxLength={8}
                      value={recoverNewPin}
                      onChange={(e) => setRecoverNewPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••••"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <label className="flex items-start gap-2.5 p-3 bg-blue-50/60 border border-blue-200 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recoverConnectSentinel}
                      onChange={(e) => setRecoverConnectSentinel(e.target.checked)}
                      className="mt-0.5 accent-blue-700"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">
                      <strong className="text-[#0F2744]">Also connect to HM Sentinel</strong> using this recovery code and issue a signed pairing token.
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    {busy
                      ? 'Verifying...'
                      : recoverConnectSentinel
                        ? 'Restore Access & Connect HM Sentinel'
                        : 'Restore Access'}
                  </button>
                </form>
              )}

              {error && <p className="text-xs text-red-700">{error}</p>}

              {!recoverSentinelPairing && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setRecoverToken('');
                    setError('');
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-blue-700 cursor-pointer"
                >
                  ← Back to HM QR Banking Sign In
                </button>
              )}
            </div>
          )}

          {mode === 'register' && (
            <div className="flex flex-col gap-6 flex-1">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <AppBrandMark size="sm" />
                <span className="text-xs font-mono font-semibold tabular-nums text-blue-700">
                  {Math.round((step / 5) * 100)}%
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-600">
                  Step {step} of 5 · {STEP_LABELS[step - 1]}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {STEP_LABELS.map((lbl, idx) => (
                    <div
                      key={lbl}
                      className={`h-1.5 rounded-full transition-colors ${
                        idx + 1 <= step ? 'bg-blue-700' : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Step 1: Real Google Sign-In */}
              {step === 1 && (
                <div className="space-y-5 my-auto">
                  <div className="space-y-1.5">
                    <ShieldCheck className="w-7 h-7 text-blue-700 mb-2" />
                    <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                      Create your HM QR Banking account
                    </h2>
                    <p className="text-sm text-slate-600">
                      HM QR Banking (made by Harmony Mugadza) verifies your real Google account directly. Your separate Banking Vault PIN will protect transfers and merchant settlement settings.
                    </p>
                  </div>

                  <GoogleSignInButton
                    onClick={() => void handleGoogleConnect('register')}
                    loading={busy}
                    label="Continue with Google"
                  />

                  {error && (
                    <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Choose Language */}
              {step === 2 && (
                <div className="space-y-5 my-auto">
                  {googleAuth && (
                    <VerifiedAccountBadge
                      email={googleAuth.email}
                      displayName={googleAuth.displayName}
                      photoUrl={googleAuth.photoUrl}
                      onSwitch={() => void handleResetGoogle()}
                    />
                  )}

                  <div className="space-y-1.5">
                    <Globe className="w-7 h-7 text-blue-700 mb-2" />
                    <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                      Choose your language
                    </h2>
                    <p className="text-sm text-slate-600">
                      QR Banking and Harmzy AI will adapt to your selected language.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLanguage(opt.code)}
                        className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          language === opt.code
                            ? 'bg-blue-50 border-blue-600'
                            : 'bg-slate-50 border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          {opt.name} · {opt.nativeName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {opt.greeting} — {opt.regionHint}
                        </p>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Continue to Banking Vault
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Step 3: Create Banking Vault */}
              {step === 3 && (
                <div className="space-y-4 my-auto">
                  <div className="space-y-1.5">
                    <Lock className="w-7 h-7 text-blue-700 mb-1" />
                    <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                      Create your banking vault
                    </h2>
                    <p className="text-sm text-slate-600">
                      Protect payments separately from your Google sign-in.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label htmlFor="vault-pin" className="text-xs font-medium text-slate-700">
                        Vault PIN (4–8 digits)
                      </label>
                      <input
                        id="vault-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={vaultPin}
                        onChange={(e) => setVaultPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="e.g. 246810"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono text-slate-900"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="vault-pass" className="text-xs font-medium text-slate-700">
                        Vault Password (8+ chars)
                      </label>
                      <input
                        id="vault-pass"
                        type="password"
                        value={vaultPassword}
                        onChange={(e) => setVaultPassword(e.target.value)}
                        placeholder="Strong password"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                    <div className="flex items-center gap-3">
                      <Fingerprint className="w-5 h-5 text-blue-700" />
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          Enable fingerprint / face confirmation
                        </p>
                        <p className="text-xs text-slate-500">
                          Optional quick approval on supported devices
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={biometricEnabled}
                      onChange={(e) => setBiometricEnabled(e.target.checked)}
                      className="w-4 h-4 accent-blue-700"
                    />
                  </label>

                  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <KeyRound className="w-3.5 h-3.5 text-blue-700" />
                        Recovery Phrase (save this offline)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(recoveryPhrase);
                          setCopiedPhrase(true);
                          setTimeout(() => setCopiedPhrase(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 cursor-pointer"
                      >
                        {copiedPhrase ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedPhrase ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="font-mono text-sm font-bold text-[#0F2744] tracking-wider">
                      {recoveryPhrase}
                    </p>
                  </div>

                  {error && <p className="text-xs text-red-700">{error}</p>}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-2.5 text-sm text-slate-600 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!/^\d{4,8}$/.test(vaultPin)) {
                          setError('Vault PIN must be 4 to 8 digits.');
                          return;
                        }
                        if (vaultPassword.length < 8) {
                          setError('Vault password must be at least 8 characters.');
                          return;
                        }
                        setError('');
                        setStep(4);
                      }}
                      className="flex-1 py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      Continue to Profile &amp; KYC
                    </button>
                  </div>
                </div>
              )}

              {/* Step 4: Banking Profile & Identity Checks */}
              {step === 4 && (
                <form onSubmit={handleCompleteRegistration} className="space-y-4 my-auto">
                  <div className="space-y-1">
                    <UserCheck className="w-7 h-7 text-blue-700 mb-1" />
                    <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                      Create banking profile
                    </h2>
                    <p className="text-xs text-slate-600">
                      Identity details are encrypted inside your banking vault. Accounts open at 0.00 balance.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(['personal', 'business', 'merchant'] as AccountType[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAccountType(t)}
                        className={`py-2 px-2 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                          accountType === t
                            ? 'bg-blue-50 border-blue-600 text-blue-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full legal name"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone (+263 77 ...)"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={nationalId}
                      onChange={(e) => setNationalId(e.target.value)}
                      placeholder="National ID / Passport"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                    <input
                      type="text"
                      value={residentialCity}
                      onChange={(e) => setResidentialCity(e.target.value)}
                      placeholder="City / Address"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                    <select
                      value={startingCurrency}
                      onChange={(e) => setStartingCurrency(e.target.value as CurrencyCode)}
                      className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    >
                      {SUPPORTED_CURRENCIES.map((code) => (
                        <option key={code} value={code}>
                          Default Currency: {CURRENCY_META[code].shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {error && <p className="text-xs text-red-700">{error}</p>}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="px-4 py-2.5 text-sm text-slate-600 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      {busy ? 'Opening Dashboard...' : 'Complete Setup & Open Dashboard'}
                    </button>
                  </div>
                </form>
              )}

              {/* Step 5: Opening Dashboard */}
              {step === 5 && (
                <div className="my-auto text-center space-y-3 py-8">
                  <CheckCircle2 className="w-12 h-12 text-blue-700 mx-auto" />
                  <h2 className="text-2xl font-display font-bold text-[#0F2744]">
                    QR Banking Vault Ready
                  </h2>
                  <p className="text-sm text-slate-600">
                    Opening your QR Banking dashboard with USD and ZWG accounts...
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

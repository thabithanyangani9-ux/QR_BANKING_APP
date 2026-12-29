import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Store,
  CheckCircle2,
  Circle,
  Lock,
  KeyRound,
  ShieldCheck,
  QrCode,
  AlertTriangle,
  Copy,
  Check,
  Landmark,
  Rocket,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../currencies';
import type {
  CurrencyCode,
  MerchantIntegrationMode,
  MerchantPaymentRequest,
  UserSessionPayload,
} from '../types';
import { formatMoney, formatRelativeTime } from '../i18n';

interface MerchantIntegrationPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
  onOpenBankDetails: () => void;
  onOpenVault: () => void;
}

export function MerchantIntegrationPanel({
  user,
  onUserUpdated,
  onOpenBankDetails,
  onOpenVault,
}: MerchantIntegrationPanelProps) {
  const existing = user.merchantIntegration;

  // Steps 1–4 profile form
  const [businessName, setBusinessName] = useState(existing?.businessName || '');
  const [ownerFullName, setOwnerFullName] = useState(existing?.ownerFullName || user.fullName);
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(existing?.isAdultConfirmed || false);
  const [settlementAccountId, setSettlementAccountId] = useState(
    existing?.settlementAccountId || user.paymentMethods[0]?.id || '',
  );
  const [providerName, setProviderName] = useState(existing?.providerName || 'Paynow');
  const [integrationName, setIntegrationName] = useState(existing?.integrationName || '');
  const [returnUrl, setReturnUrl] = useState(existing?.returnUrl || '');
  const [webhookUrl, setWebhookUrl] = useState(existing?.webhookUrl || '');
  const [currency, setCurrency] = useState<CurrencyCode>(existing?.currency || 'USD');

  // Steps 5–6 credentials form
  const [integrationId, setIntegrationId] = useState('');
  const [integrationKey, setIntegrationKey] = useState('');
  const [mode, setMode] = useState<MerchantIntegrationMode>(existing?.mode || 'test');

  // Step 7 QR Payment Request form
  const [reqAmount, setReqAmount] = useState('');
  const [reqCurrency, setReqCurrency] = useState<CurrencyCode>(existing?.currency || 'USD');
  const [reqDescription, setReqDescription] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<MerchantPaymentRequest | null>(
    user.merchantPaymentRequests[0] || null,
  );
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedRef, setCopiedRef] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const vaultLocked = user.vaultLocked || user.emergencyLocked;

  useEffect(() => {
    if (!selectedRequest && user.merchantPaymentRequests.length > 0) {
      setSelectedRequest(user.merchantPaymentRequests[0]);
    } else if (selectedRequest) {
      const updated = user.merchantPaymentRequests.find((r) => r.id === selectedRequest.id);
      if (updated) setSelectedRequest(updated);
    }
  }, [user.merchantPaymentRequests, selectedRequest]);

  useEffect(() => {
    if (!selectedRequest?.qrPayload) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(selectedRequest.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0F2744', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [selectedRequest?.qrPayload]);

  // Foreground poll so customer authorizations appear live for the merchant
  useEffect(() => {
    if (vaultLocked) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void apiRequest<{ user: UserSessionPayload }>('/api/me')
        .then((res) => onUserUpdated(res.user))
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [vaultLocked, onUserUpdated]);

  const steps = [
    {
      num: 1,
      title: 'Register eligible adult business owner merchant account',
      done: Boolean(existing?.isAdultConfirmed && existing?.businessName),
    },
    {
      num: 2,
      title: 'Verify email address',
      done: true, // Enforced by real Google Sign-In
    },
    {
      num: 3,
      title: 'Add settlement bank account',
      done: user.hasPaymentMethod,
    },
    {
      num: 4,
      title: 'Create an Advanced Integration',
      done: Boolean(existing?.integrationName && existing?.providerName),
    },
    {
      num: 5,
      title: 'Obtain Integration ID & Integration Key',
      done: Boolean(existing?.credentialsConfigured),
    },
    {
      num: 6,
      title: 'Store credentials securely on backend (AES-256-GCM)',
      done: Boolean(existing?.credentialsConfigured),
    },
    {
      num: 7,
      title: 'Run & verify a test QR payment request',
      done: Boolean(existing?.testPaymentVerified),
    },
    {
      num: 8,
      title: 'Request live access from payment provider',
      done: existing?.liveAccessStatus === 'pending_review',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/merchant/profile', {
        method: 'POST',
        body: JSON.stringify({
          businessName: businessName.trim(),
          ownerFullName: ownerFullName.trim(),
          isAdultConfirmed,
          settlementAccountId: settlementAccountId || undefined,
          providerName: providerName.trim(),
          integrationName: integrationName.trim() || `${businessName.trim()} QR Checkout`,
          returnUrl: returnUrl.trim(),
          webhookUrl: webhookUrl.trim(),
          currency,
        }),
      });
      onUserUpdated(res.user);
      setNotice('Merchant account and Advanced Integration profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save merchant profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/merchant/credentials', {
        method: 'POST',
        body: JSON.stringify({
          integrationId: integrationId.trim(),
          integrationKey: integrationKey.trim(),
          mode,
        }),
      });
      onUserUpdated(res.user);
      setIntegrationId('');
      setIntegrationKey('');
      setNotice('Integration ID & Key encrypted on the backend. Raw keys are never exposed back to the browser.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ request: MerchantPaymentRequest; user: UserSessionPayload }>(
        '/api/merchant/requests',
        {
          method: 'POST',
          body: JSON.stringify({
            amount: Number(reqAmount),
            currency: reqCurrency,
            description: reqDescription.trim(),
          }),
        },
      );
      onUserUpdated(res.user);
      setSelectedRequest(res.request);
      setReqAmount('');
      setReqDescription('');
      setNotice(`Unique QR payment request ${res.request.reference} generated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create payment request.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRequest = async (requestId: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ request: MerchantPaymentRequest; user: UserSessionPayload }>(
        `/api/merchant/requests/${encodeURIComponent(requestId)}/verify`,
        { method: 'POST' },
      );
      onUserUpdated(res.user);
      setSelectedRequest(res.request);
      setNotice(
        `Backend verified ${res.request.reference} (${res.request.verificationRef}). Both users have received transaction notifications.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backend verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestLiveAccess = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/merchant/live-access', {
        method: 'POST',
      });
      onUserUpdated(res.user);
      setNotice(
        'Live access readiness submitted. Complete final review inside your payment provider merchant portal.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request live access.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = (val: string, key: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedRef(key);
    setTimeout(() => setCopiedRef(''), 1800);
  };

  if (vaultLocked) {
    return (
      <div className="bg-white border border-amber-300 rounded-2xl p-8 max-w-xl space-y-4 shadow-sm">
        <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
          <Lock className="w-5 h-5 text-amber-600" />
        </div>
        <h2 className="text-xl font-display font-semibold text-slate-900">
          Unlock Vault to Configure Merchant Integration
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your Integration ID, Integration Key, and merchant payment requests are protected by your Banking Vault. Unlock your vault first to continue.
        </p>
        <button
          type="button"
          onClick={onOpenVault}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Open Banking Vault
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Progress */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h2 className="text-xl font-display font-semibold text-slate-900">
                Merchant Advanced Integration
              </h2>
              <p className="text-sm text-slate-600 mt-0.5 max-w-2xl">
                Register your business, connect your payment provider&apos;s Integration ID and Key securely on the backend, issue unique QR payment requests, and verify customer payments end-to-end.
              </p>
            </div>
          </div>
          <div className="shrink-0 md:text-right">
            <p className="text-xs text-slate-500">Readiness Progress</p>
            <p className="text-lg font-display font-bold text-blue-700 tabular-nums">
              {completedCount} / 8 steps
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {steps.map((step) => (
            <div
              key={step.num}
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                step.done
                  ? 'bg-blue-50/70 border-blue-200 text-slate-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <span>
                <span className="font-semibold text-slate-900 mr-1">{step.num}.</span>
                {step.title}
              </span>
            </div>
          ))}
        </div>
      </section>

      {notice && (
        <div className="flex items-start gap-2.5 text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl p-3.5">
          <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3.5">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Steps 1–4: Merchant Account & Integration Setup */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-display font-semibold text-slate-900">
              Steps 1–4 · Business &amp; Advanced Integration Profile
            </h3>
            {!user.hasPaymentMethod && (
              <button
                type="button"
                onClick={onOpenBankDetails}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 underline cursor-pointer shrink-0"
              >
                <Landmark className="w-3.5 h-3.5" />
                Add Bank Details
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-slate-700">
              Registered Business Name
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Harare Fresh Mart (Pvt) Ltd"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Owner Full Legal Name
              <input
                type="text"
                required
                value={ownerFullName}
                onChange={(e) => setOwnerFullName(e.target.value)}
                placeholder="Full name of adult owner"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Payment Provider Name
              <input
                type="text"
                required
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder="e.g. Paynow, Pesepay, Stripe"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Advanced Integration Name
              <input
                type="text"
                required
                value={integrationName}
                onChange={(e) => setIntegrationName(e.target.value)}
                placeholder="e.g. QR Banking POS Checkout"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Settlement Bank Account
              <select
                value={settlementAccountId}
                onChange={(e) => setSettlementAccountId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              >
                {user.paymentMethods.length === 0 ? (
                  <option value="">No settlement bank added yet</option>
                ) : (
                  user.paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.providerName} · {m.currency} {m.accountNumberMasked}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Default Checkout Currency
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].shortLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Return URL (optional)
              <input
                type="url"
                value={returnUrl}
                onChange={(e) => setReturnUrl(e.target.value)}
                placeholder="https://yourdomain.co.zw/payments/return"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700">
              Webhook / Result URL (optional)
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://yourdomain.co.zw/api/payments/webhook"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900"
              />
            </label>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={isAdultConfirmed}
              onChange={(e) => setIsAdultConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-blue-700 shrink-0"
            />
            <span>
              I confirm that I am an eligible adult business owner (18+) authorized to register this merchant account and receive settlements into the verified bank account above.
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Save Merchant Profile
          </button>
        </form>

        {/* Steps 5–6: Secure Backend Credentials */}
        <form
          onSubmit={handleSaveCredentials}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-blue-700" />
            <h3 className="text-base font-display font-semibold text-slate-900">
              Steps 5–6 · Backend Integration Credentials
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Obtain your <strong>Integration ID</strong> and <strong>Integration Key</strong> from your payment provider&apos;s Advanced Integration panel and paste them here. They are encrypted with AES-256-GCM on the backend and never exposed to browsers or embedded in QR codes.
          </p>

          {existing?.credentialsConfigured && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs space-y-1">
              <p className="font-semibold text-blue-900">
                Credentials Sealed ({existing.mode.toUpperCase()} mode)
              </p>
              <p className="font-mono text-slate-700">
                ID: {existing.integrationIdMasked} · Key SHA: {existing.integrationKeyFingerprint}
              </p>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(['test', 'live'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 py-2 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                  mode === m
                    ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m} Mode
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs font-medium text-slate-700">
            Integration ID
            <input
              type="text"
              required
              autoComplete="off"
              value={integrationId}
              onChange={(e) => setIntegrationId(e.target.value)}
              placeholder="Paste your provider Integration ID"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono text-slate-900"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-700">
            Integration Key (Secret)
            <input
              type="password"
              required
              autoComplete="off"
              value={integrationKey}
              onChange={(e) => setIntegrationKey(e.target.value)}
              placeholder="Paste your secret Integration Key"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono text-slate-900"
            />
          </label>

          <button
            type="submit"
            disabled={busy || !existing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2744] hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Encrypt &amp; Save to Backend
          </button>

          {!existing && (
            <p className="text-[11px] text-slate-500">
              Complete Steps 1–4 on the left before saving credentials.
            </p>
          )}
        </form>
      </div>

      {/* Step 7: Unique QR Payment Requests & Backend Verification */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-display font-semibold text-slate-900">
                Step 7 · Unique QR Payment Requests
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Generate a signed QR request with a fixed amount. When a customer scans it and authorizes via the provider, verify the payment on the backend to notify both users.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void apiRequest<{ user: UserSessionPayload }>('/api/me')
                  .then((r) => onUserUpdated(r.user))
                  .catch(() => {})
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          <form onSubmit={handleCreateRequest} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={reqAmount}
              onChange={(e) => setReqAmount(e.target.value)}
              placeholder="Amount"
              className="sm:col-span-3 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900 tabular-nums"
            />
            <select
              value={reqCurrency}
              onChange={(e) => setReqCurrency(e.target.value as CurrencyCode)}
              className="sm:col-span-2 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2.5 text-sm text-slate-900"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={reqDescription}
              onChange={(e) => setReqDescription(e.target.value)}
              placeholder="Invoice / item description"
              className="sm:col-span-4 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
            />
            <button
              type="submit"
              disabled={busy || !existing || !user.hasPaymentMethod}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              Create QR
            </button>
          </form>

          {user.merchantPaymentRequests.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
              No payment requests issued yet. Create one above to generate a scannable QR code.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {user.merchantPaymentRequests.map((req) => (
                <div
                  key={req.id}
                  onClick={() => setSelectedRequest(req)}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selectedRequest?.id === req.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <span className="font-mono text-xs">{req.reference}</span>
                      <span className="text-slate-400">·</span>
                      <span className="truncate">{req.description}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {req.mode.toUpperCase()} · {req.providerName} · {formatRelativeTime(req.createdAt)}
                      {req.payerName ? ` · Payer: ${req.payerName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-display font-bold text-slate-900 tabular-nums">
                      {formatMoney(req.amount, req.currency)}
                    </span>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        req.status === 'verified'
                          ? 'text-blue-700'
                          : req.status === 'authorized'
                            ? 'text-amber-700'
                            : req.status === 'failed'
                              ? 'text-red-600'
                              : 'text-slate-500'
                      }`}
                    >
                      {req.status}
                    </span>
                    {req.status === 'authorized' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleVerifyRequest(req.id);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                      >
                        Verify on Backend
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live QR Preview + Step 8 Live Access */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs text-center">
            <h4 className="text-sm font-display font-semibold text-slate-900">
              Scannable Payment Request QR
            </h4>
            {selectedRequest && qrDataUrl ? (
              <>
                <div className="inline-block p-3 bg-white border border-slate-200 rounded-2xl shadow-xs">
                  <img
                    src={qrDataUrl}
                    alt={`QR payment request ${selectedRequest.reference}`}
                    className="w-48 h-48 mx-auto"
                  />
                </div>
                <div className="space-y-1">
                  <p className="text-lg font-display font-bold text-slate-900 tabular-nums">
                    {formatMoney(selectedRequest.amount, selectedRequest.currency)}
                  </p>
                  <p className="text-xs text-slate-600">
                    {selectedRequest.merchantName} · {selectedRequest.mode.toUpperCase()} mode
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {selectedRequest.reference}
                  </p>
                  {selectedRequest.verificationRef && (
                    <p className="text-xs font-semibold text-blue-700">
                      Verified Ref: {selectedRequest.verificationRef}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(selectedRequest.qrPayload, selectedRequest.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                >
                  {copiedRef === selectedRequest.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Payload Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Signed QR Payload
                    </>
                  )}
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-500 py-8">
                Select or create a payment request to preview its scannable QR code.
              </p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Rocket className="w-5 h-5 text-blue-700" />
              <h4 className="text-sm font-display font-semibold text-slate-900">
                Step 8 · Request Live Access
              </h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Once steps 1–7 are verified in Test Mode, record your readiness request here and submit final activation inside your payment provider portal.
            </p>
            {existing?.liveAccessStatus === 'pending_review' ? (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
                Live access checklist submitted (pending external provider review).
              </div>
            ) : (
              <button
                type="button"
                disabled={busy || !existing?.testPaymentVerified || !existing?.credentialsConfigured}
                onClick={() => void handleRequestLiveAccess()}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg cursor-pointer"
              >
                Submit Live Access Request
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

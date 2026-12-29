import { useState } from 'react';
import { X, ShieldCheck, ShieldAlert, Sparkles, Fingerprint, Lock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api';
import { getCurrencyFee } from '../currencies';
import type {
  MerchantPaymentRequest,
  ResolvedQrPreview,
  TransactionRecord,
  UserSessionPayload,
} from '../types';
import { formatMoney } from '../i18n';

interface SendMoneyModalProps {
  preview: ResolvedQrPreview | null;
  user: UserSessionPayload;
  onClose: () => void;
  onSuccess: (user: UserSessionPayload, tx: TransactionRecord) => void;
  onUserUpdated?: (user: UserSessionPayload) => void;
  onOpenBankDetails?: () => void;
}

export function SendMoneyModal({
  preview,
  user,
  onClose,
  onSuccess,
  onUserUpdated,
  onOpenBankDetails,
}: SendMoneyModalProps) {
  const matchingAccounts = user.accounts.filter((a) =>
    preview ? a.currency === preview.currency : true,
  );
  const [fromAccountId, setFromAccountId] = useState<string>(
    matchingAccounts[0]?.id || user.accounts[0]?.id || '',
  );
  const [amount, setAmount] = useState<string>(
    preview?.fixedAmount ? String(preview.fixedAmount) : '',
  );
  const [note, setNote] = useState<string>(preview?.note || '');
  const [step, setStep] = useState<'details' | 'confirm' | 'merchant_authorized'>('details');
  const [authorizedReq, setAuthorizedReq] = useState<MerchantPaymentRequest | null>(null);
  const [method, setMethod] = useState<'PIN' | 'Biometric'>(
    user.biometricEnabled ? 'Biometric' : 'PIN',
  );
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fraudChecking, setFraudChecking] = useState(false);
  const [fraudError, setFraudError] = useState('');
  const [fraudResult, setFraudResult] = useState<{
    riskScore: number;
    riskLevel: 'Low' | 'Medium' | 'Elevated' | 'Critical';
    verdict: 'ALLOW' | 'CAUTION' | 'HOLD';
    headline: string;
    reasons: string[];
    recommendation: string;
  } | null>(null);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  if (!preview) return null;

  const isMerchantRequest = Boolean(preview.merchantRequestId);
  const fundingAccount =
    user.accounts.find((a) => a.id === fromAccountId) || matchingAccounts[0] || user.accounts[0];
  const parsedAmount = Number(amount);
  const fee =
    preview.type === 'bank_transfer' ? getCurrencyFee(preview.currency) : 0;
  const senderMissingMethod = !user.hasPaymentMethod;
  const receiverMissingMethod = Boolean(
    preview.receiverUserId && preview.receiverHasPaymentMethod === false,
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (preview.merchantRequestId) {
        const res = await apiRequest<{
          request: MerchantPaymentRequest;
          user: UserSessionPayload;
        }>(`/api/merchant/requests/${encodeURIComponent(preview.merchantRequestId)}/authorize`, {
          method: 'POST',
          body: JSON.stringify({
            verificationMethod: method,
            pin: method === 'PIN' ? pin : undefined,
          }),
        });
        setAuthorizedReq(res.request);
        onUserUpdated?.(res.user);
        setStep('merchant_authorized');
        return;
      }

      const res = await apiRequest<{
        transaction: TransactionRecord;
        duplicate: boolean;
        user: UserSessionPayload;
      }>('/api/payments/send', {
        method: 'POST',
        body: JSON.stringify({
          qrPayload: preview.payload,
          fromAccountId: fundingAccount.id,
          amount: parsedAmount,
          currency: preview.currency,
          note: note.trim(),
          verificationMethod: method,
          pin: method === 'PIN' ? pin : undefined,
          idempotencyKey,
        }),
      });
      onSuccess(res.user, res.transaction);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyMerchantPayment = async () => {
    if (!authorizedReq) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        request: MerchantPaymentRequest;
        user: UserSessionPayload;
      }>(`/api/merchant/requests/${encodeURIComponent(authorizedReq.id)}/verify`, {
        method: 'POST',
      });
      setAuthorizedReq(res.request);
      onUserUpdated?.(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backend verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunFraudCheck = async () => {
    setFraudError('');
    setFraudChecking(true);
    try {
      const res = await apiRequest<{
        assessment: {
          riskScore: number;
          riskLevel: 'Low' | 'Medium' | 'Elevated' | 'Critical';
          verdict: 'ALLOW' | 'CAUTION' | 'HOLD';
          headline: string;
          reasons: string[];
          recommendation: string;
        };
      }>('/api/fraud/analyze-payment', {
        method: 'POST',
        body: JSON.stringify({
          receiverName: preview.receiverName,
          receiverHandle: preview.receiverHandle,
          receiverAccountType: preview.receiverAccountType,
          qrType: preview.type,
          currency: preview.currency,
          amount: parsedAmount,
          note: note.trim(),
          riskLevel: preview.riskLevel,
          riskWarning: preview.riskWarning,
          blocked: preview.blocked,
          expired: preview.expired,
        }),
      });
      setFraudResult(res.assessment);
    } catch (err) {
      setFraudError(err instanceof Error ? err.message : 'AI Fraud check unavailable.');
    } finally {
      setFraudChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm QR Payment"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-display font-semibold text-[#0F2744]">
            {step === 'merchant_authorized'
              ? authorizedReq?.status === 'verified'
                ? 'Payment Verified'
                : 'Authorization Recorded'
              : step === 'details'
                ? isMerchantRequest
                  ? 'Review Payment Request'
                  : 'Enter Payment Amount'
                : 'Confirm Payment'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label="Close payment modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Verified Receiver Summary */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Verified Recipient</p>
              <p className="text-base font-semibold text-[#0F2744]">{preview.receiverName}</p>
              <p className="text-xs text-slate-500">
                {preview.receiverHandle} · {preview.reference}
                {preview.integrationMode ? ` · ${preview.integrationMode.toUpperCase()}` : ''}
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
          </div>

          {step === 'merchant_authorized' && authorizedReq ? (
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-2 text-xs text-slate-700">
                <div className="flex items-center gap-2 text-blue-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-blue-700" />
                  <span>
                    {authorizedReq.status === 'verified'
                      ? 'Backend Payment Verified'
                      : 'Authorized via ' + authorizedReq.providerName}
                  </span>
                </div>
                <p>
                  Amount:{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {formatMoney(authorizedReq.amount, authorizedReq.currency)}
                  </strong>
                </p>
                <p>
                  Mode: <strong>{authorizedReq.mode.toUpperCase()}</strong>
                  {authorizedReq.verificationRef ? ` · Ref: ${authorizedReq.verificationRef}` : ''}
                </p>
                <p className="text-slate-600 leading-relaxed">
                  {authorizedReq.status === 'verified'
                    ? 'Both you and the merchant have received transaction verification notifications.'
                    : 'Both users have been notified of your authorization. Click below to run backend verification now.'}
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex gap-2.5">
                {authorizedReq.status !== 'verified' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleVerifyMerchantPayment()}
                    className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    {submitting ? 'Verifying...' : 'Verify on Backend'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {senderMissingMethod && (
                <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <p>
                      You must add your full bank details or a real payment method before sending money.
                    </p>
                    {onOpenBankDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenBankDetails();
                        }}
                        className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                      >
                        Add Bank Details
                      </button>
                    )}
                  </div>
                </div>
              )}

              {receiverMissingMethod && (
                <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {preview.receiverName} has not added a real payment method yet. Both parties must add full bank details to transact money.
                  </span>
                </div>
              )}

              {step === 'details' ? (
                <div className="space-y-4">
                  {!isMerchantRequest && (
                    <div className="space-y-1.5">
                      <label htmlFor="send-account" className="text-xs font-medium text-slate-700">
                        Pay From ({preview.currency} Account)
                      </label>
                      {matchingAccounts.length === 0 ? (
                        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                          You do not have a {preview.currency} account yet. Open one in Bank Accounts first.
                        </p>
                      ) : (
                        <select
                          id="send-account"
                          value={fundingAccount?.id || ''}
                          onChange={(e) => setFromAccountId(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                        >
                          {matchingAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.label} — {formatMoney(acc.balance, acc.currency)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {isMerchantRequest && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-slate-700 space-y-1">
                      <p className="font-semibold text-blue-900">
                        Merchant Payment Provider: {preview.providerName || 'Authorized Provider'}
                      </p>
                      <p>
                        You will authorize this exact amount using your Vault check, then our backend verifies the payment and notifies both users.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor="send-amount" className="text-xs font-medium text-slate-700">
                      Amount ({preview.currency})
                    </label>
                    <input
                      id="send-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      readOnly={isMerchantRequest}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-3 text-xl font-display font-bold text-[#0F2744] tabular-nums"
                    />
                    {fee > 0 && (
                      <p className="text-xs text-slate-500 tabular-nums">
                        Partner clearing fee: {formatMoney(fee, preview.currency)}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="send-note" className="text-xs font-medium text-slate-700">
                      Reference Note
                    </label>
                    <input
                      id="send-note"
                      type="text"
                      readOnly={isMerchantRequest}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={80}
                      placeholder="Add a note for your receipt"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>

                  {error && <p className="text-xs text-red-700">{error}</p>}

                  <button
                    type="button"
                    disabled={
                      senderMissingMethod ||
                      receiverMissingMethod ||
                      (!isMerchantRequest && matchingAccounts.length === 0) ||
                      !Number.isFinite(parsedAmount) ||
                      parsedAmount <= 0
                    }
                    onClick={() => {
                      setError('');
                      setStep('confirm');
                    }}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg transition-colors cursor-pointer"
                  >
                    Review &amp; Authorize
                  </button>
                </div>
              ) : (
                <form onSubmit={handleConfirm} className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Sending</span>
                      <span className="text-slate-900 font-semibold tabular-nums">
                        {formatMoney(parsedAmount, preview.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fee</span>
                      <span className="text-slate-700 tabular-nums">
                        {formatMoney(fee, preview.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200">
                      <span className="text-slate-700 font-medium">Total</span>
                      <span className="text-blue-700 font-bold tabular-nums">
                        {formatMoney(parsedAmount + fee, preview.currency)}
                      </span>
                    </div>
                  </div>

                  {/* Pre-Payment AI Fraud Protection Shield */}
                  <div className="rounded-xl border border-blue-200 bg-[#F4F7FB] p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F2744] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                        AI Fraud Protection Check
                      </span>
                      <button
                        type="button"
                        disabled={fraudChecking}
                        onClick={() => void handleRunFraudCheck()}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer disabled:opacity-60"
                      >
                        {fraudChecking ? 'Scanning…' : fraudResult ? 'Re-scan' : 'Scan Payment'}
                      </button>
                    </div>

                    {fraudError && (
                      <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                        {fraudError}
                      </p>
                    )}

                    {fraudResult ? (
                      <div
                        className={`p-2.5 rounded-lg border space-y-1 ${
                          fraudResult.verdict === 'HOLD'
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : fraudResult.verdict === 'CAUTION'
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : 'bg-white border-blue-200 text-[#0F2744]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            {fraudResult.verdict === 'ALLOW' ? (
                              <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5" />
                            )}
                            {fraudResult.verdict} · {fraudResult.riskLevel} Risk
                          </span>
                          <span className="font-mono tabular-nums">{fraudResult.riskScore}/100</span>
                        </div>
                        <p className="font-medium">{fraudResult.headline}</p>
                        {fraudResult.reasons.length > 0 && (
                          <ul className="list-disc list-inside space-y-0.5 opacity-90">
                            {fraudResult.reasons.slice(0, 3).map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        )}
                        <p className="pt-0.5 font-medium">{fraudResult.recommendation}</p>
                      </div>
                    ) : (
                      !fraudError && (
                        <p className="text-slate-600">
                          Run an AI risk check to screen this recipient, amount, and note for scam signals before entering your PIN.
                        </p>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMethod('PIN')}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        method === 'PIN'
                          ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Vault PIN
                    </button>
                    <button
                      type="button"
                      disabled={!user.biometricEnabled}
                      onClick={() => setMethod('Biometric')}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-40 ${
                        method === 'Biometric'
                          ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      Biometric Check
                    </button>
                  </div>

                  {method === 'PIN' ? (
                    <div className="space-y-1.5">
                      <label htmlFor="confirm-pin" className="text-xs font-medium text-slate-700">
                        Enter Vault PIN (never your Google password)
                      </label>
                      <input
                        id="confirm-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••••"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-slate-900"
                      />
                    </div>
                  ) : (
                    <div className="py-4 px-3 bg-blue-50 border border-blue-200 rounded-xl text-center space-y-1.5">
                      <Fingerprint className="w-8 h-8 text-blue-700 mx-auto" />
                      <p className="text-xs text-slate-900 font-semibold">
                        Ready for biometric approval
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Confirms payment using your device biometric check.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStep('details')}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        senderMissingMethod ||
                        receiverMissingMethod ||
                        (method === 'PIN' && pin.length < 4)
                      }
                      className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg transition-colors cursor-pointer"
                    >
                      {submitting
                        ? 'Processing...'
                        : isMerchantRequest
                          ? 'Authorize Payment'
                          : 'Authorize & Send'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

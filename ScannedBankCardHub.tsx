import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  HeartPulse,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  ShieldX,
  Unlock,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api';
import { formatMoney } from '../i18n';
import type {
  CardAccessDetailsResponse,
  CardAccessScope,
  ResolvedQrPreview,
} from '../types';

interface ScannedBankCardHubProps {
  preview: ResolvedQrPreview;
  vaultLocked: boolean;
  emergencyLocked: boolean;
  onProceedToPay: (preview: ResolvedQrPreview) => void;
}

export function ScannedBankCardHub({
  preview,
  vaultLocked,
  emergencyLocked,
  onProceedToPay,
}: ScannedBankCardHubProps) {
  const [status, setStatus] = useState<NonNullable<ResolvedQrPreview['cardAccessStatus']>>(
    preview.cardAccessStatus || 'none',
  );
  const [requestId, setRequestId] = useState<string | undefined>(preview.cardAccessRequestId);
  const [wantTransfer, setWantTransfer] = useState(true);
  const [wantMedicalAid, setWantMedicalAid] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState<CardAccessDetailsResponse | null>(null);

  useEffect(() => {
    setStatus(preview.cardAccessStatus || 'none');
    setRequestId(preview.cardAccessRequestId);
    setDetails(null);
    setError('');
  }, [preview.payload, preview.cardAccessStatus, preview.cardAccessRequestId]);

  const fetchApprovedDetails = useCallback(
    async (reqId?: string, ownerCardId?: string) => {
      try {
        if (ownerCardId) {
          const res = await apiRequest<{ details: CardAccessDetailsResponse }>(
            `/api/cards/${encodeURIComponent(ownerCardId)}/owner-preview`,
          );
          setDetails(res.details);
          setStatus('owner');
          setError('');
          return;
        }
        if (!reqId) return;
        const res = await apiRequest<{ details: CardAccessDetailsResponse }>(
          `/api/cards/access/${encodeURIComponent(reqId)}/details`,
        );
        setDetails(res.details);
        setStatus(res.details.accessStatus);
        setError('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Owner permission required.';
        if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('revoked')) {
          setStatus('revoked');
          setDetails(null);
        } else if (msg.toLowerCase().includes('denied')) {
          setStatus('denied');
          setDetails(null);
        } else if (!msg.toLowerCase().includes('pending')) {
          setError(msg);
        }
      }
    },
    [],
  );

  // Auto-load when already approved or when owner scans their own card
  useEffect(() => {
    if (status === 'owner' && preview.cardId && !vaultLocked && !emergencyLocked) {
      void fetchApprovedDetails(undefined, preview.cardId);
    } else if (status === 'approved' && requestId) {
      void fetchApprovedDetails(requestId);
    }
  }, [status, requestId, preview.cardId, vaultLocked, emergencyLocked, fetchApprovedDetails]);

  // Gentle auto-poll while waiting for card owner's permission
  useEffect(() => {
    if (status !== 'pending' || !requestId) return;
    const timer = window.setInterval(() => {
      void fetchApprovedDetails(requestId);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [status, requestId, fetchApprovedDetails]);

  const handleRequestPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    const scopes: CardAccessScope[] = [];
    if (wantTransfer) scopes.push('transfer');
    if (wantMedicalAid) scopes.push('medical_aid');
    if (!scopes.length) {
      setError('Select Money Transfer, Medical Aid, or both to request owner permission.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{
        request: { id: string };
        accessStatus: 'pending' | 'approved' | 'owner';
      }>('/api/cards/access/request', {
        method: 'POST',
        body: JSON.stringify({
          qrPayload: preview.payload,
          scopes,
          reason: reason.trim(),
        }),
      });
      setRequestId(res.request.id);
      setStatus(res.accessStatus);
      if (res.accessStatus === 'owner' && preview.cardId) {
        await fetchApprovedDetails(undefined, preview.cardId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send permission request.');
    } finally {
      setBusy(false);
    }
  };

  const hasTransferAccess = Boolean(details?.transfer);
  const hasMedicalAidAccess = Boolean(details?.approvedScopes.includes('medical_aid'));
  const med = details?.medicalAid;

  return (
    <div className="mt-4 space-y-4 border-t border-[#DCE5F0] pt-4">
      {/* Banner */}
      <div className="p-3.5 rounded-xl bg-[#0F2744] text-white flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5" />
            HM Bank Card QR Hub
          </p>
          <p className="text-sm font-display font-bold">
            {preview.cardHolderName || preview.receiverName}
          </p>
          <p className="text-[11px] text-blue-200 font-mono">
            {preview.cardMasked || '•••• •••• ••••'} · {preview.reference}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 ${
            status === 'owner' || status === 'approved'
              ? 'bg-emerald-500/25 border border-emerald-300/50 text-emerald-100'
              : status === 'pending'
                ? 'bg-amber-500/25 border border-amber-300/50 text-amber-100'
                : 'bg-white/15 border border-white/25 text-blue-100'
          }`}
        >
          {status === 'owner' || status === 'approved' ? (
            <Unlock className="w-3 h-3" />
          ) : (
            <Lock className="w-3 h-3" />
          )}
          {status === 'owner'
            ? 'Owner Verified'
            : status === 'approved'
              ? 'Owner Approved'
              : status === 'pending'
                ? 'Awaiting Owner'
                : status === 'denied'
                  ? 'Denied'
                  : status === 'revoked'
                    ? 'Expired / Revoked'
                    : 'Permission Required'}
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Two Gated Hub Cards: Money Transfer & Medical Aid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* 1. Money Transfer Tile */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 ${
            hasTransferAccess
              ? 'bg-blue-50/70 border-blue-200'
              : 'bg-[#F8FAFC] border-[#DCE5F0]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-blue-700" />
              Money Transfer
            </p>
            {hasTransferAccess ? (
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                Unlocked
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> Locked
              </span>
            )}
          </div>

          {hasTransferAccess && details?.transfer ? (
            <div className="space-y-1.5 text-[11px] text-[#334155]">
              <p>
                Account: <strong className="capitalize">{details.transfer.accountType}</strong> ({details.transfer.currency})
              </p>
              <p className="truncate">Clearing: {details.transfer.bankPartner}</p>
              <p className="font-mono text-[10px] text-[#64748B]">{details.transfer.receiverHandle}</p>
              <button
                type="button"
                disabled={vaultLocked || emergencyLocked || preview.blocked}
                onClick={() => onProceedToPay(preview)}
                className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] cursor-pointer"
              >
                Transfer Money
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              Protected by card owner&apos;s permission. Transfer rails stay locked until the owner approves access.
            </p>
          )}
        </div>

        {/* 2. Medical Aid Tile */}
        <div
          className={`p-3.5 rounded-xl border space-y-2 ${
            hasMedicalAidAccess
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-[#F8FAFC] border-[#DCE5F0]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
              <HeartPulse className="w-3.5 h-3.5 text-emerald-700" />
              Medical Aid
            </p>
            {hasMedicalAidAccess ? (
              <span className="text-[10px] font-semibold text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.5 rounded">
                Unlocked
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> Locked
              </span>
            )}
          </div>

          {hasMedicalAidAccess ? (
            med ? (
              <div className="space-y-1 text-[11px] text-[#1E293B]">
                <p className="font-semibold text-emerald-900">
                  {med.provider} · {med.planName}
                </p>
                <p className="font-mono text-[10px]">
                  Member: <strong>{med.membershipNumber}</strong>
                </p>
                <p>
                  Status:{' '}
                  <strong className={med.status === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                    {med.status === 'active' ? 'Active' : 'Suspended'}
                  </strong>
                  {med.expiryDate ? ` · Exp ${new Date(med.expiryDate).toLocaleDateString()}` : ''}
                </p>
                <p className="tabular-nums">
                  Limit Left: <strong>{formatMoney(Math.max(0, med.annualLimit - med.usedAmount), med.currency)}</strong>
                </p>
                <p className="flex items-center gap-1 text-[10px] text-[#475569]">
                  <Users className="w-3 h-3" />
                  {med.dependentsCount + 1} member(s) covered
                </p>
                {med.emergency?.bloodGroup && med.emergency.bloodGroup !== 'Unknown' && (
                  <p className="text-[10px] text-red-700 font-semibold">
                    Blood: {med.emergency.bloodGroup}
                    {med.emergency.allergies && med.emergency.allergies !== 'None recorded'
                      ? ` · ${med.emergency.allergies}`
                      : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#64748B]">
                No medical aid policy is linked to this cardholder yet.
              </p>
            )
          ) : (
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              {preview.hasMedicalAid
                ? 'Medical Aid card is linked, but hidden until the owner grants permission.'
                : 'Private health cover status is hidden until the owner grants permission.'}
            </p>
          )}
        </div>
      </div>

      {/* Expanded Dependents List once Medical Aid is Unlocked */}
      {hasMedicalAidAccess && med && med.dependents.length > 0 && (
        <div className="p-3 bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl space-y-1.5">
          <p className="text-[10px] font-mono uppercase text-[#64748B]">
            Covered Dependents ({med.dependents.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {med.dependents.map((d, idx) => (
              <span
                key={d.id}
                className="px-2 py-0.5 rounded bg-white border border-[#CBD8E8] text-[10px] text-[#0F172A]"
              >
                {d.fullName} · {d.relationship} (-{d.memberSuffix || String(idx + 1).padStart(2, '0')})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Owner Permission Controls for External Scanners */}
      {status === 'owner' ? (
        vaultLocked || emergencyLocked ? (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            This is your bank card. Unlock your Banking Vault to open your Money Transfer and Medical Aid details.
          </p>
        ) : (
          <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              You are the verified card owner. Anyone else who scans this QR must request and receive your permission first.
            </span>
          </div>
        )
      ) : status === 'pending' ? (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <p>
              Permission request sent to <strong>{preview.cardHolderName || preview.receiverName}</strong>.
              Ask the owner to open <strong>Bank Card → Owner Permission Requests</strong> and approve.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchApprovedDetails(requestId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-amber-900 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" /> Check Approval Status
          </button>
        </div>
      ) : status === 'approved' ? (
        <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            Owner permission granted
            {details?.expiresAt
              ? ` · Expires ${new Date(details.expiresAt).toLocaleString()}`
              : ''}
          </span>
          <button
            type="button"
            onClick={() => void fetchApprovedDetails(requestId)}
            className="text-emerald-900 font-semibold hover:underline cursor-pointer shrink-0"
          >
            Refresh
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleRequestPermission}
          className="p-3.5 rounded-xl bg-[#F4F7FB] border border-[#CBD8E8] space-y-3"
        >
          {status === 'denied' || status === 'revoked' ? (
            <p className="flex items-center gap-1.5 text-xs text-red-700 font-medium">
              <ShieldX className="w-4 h-4 shrink-0" />
              {status === 'denied'
                ? 'The card owner denied your previous request.'
                : 'Previous permission expired or was revoked.'}{' '}
              You can send a new request below.
            </p>
          ) : (
            <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-blue-700" />
              Request Owner&apos;s Permission to Enter
            </p>
          )}

          <div className="flex flex-wrap gap-3 text-xs text-[#334155]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={wantTransfer}
                onChange={(e) => setWantTransfer(e.target.checked)}
              />
              Money Transfer
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={wantMedicalAid}
                onChange={(e) => setWantMedicalAid(e.target.checked)}
              />
              Medical Aid
            </label>
          </div>

          <input
            type="text"
            maxLength={140}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (e.g. Hospital check-in, Sending school fees)"
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />

          <button
            type="submit"
            disabled={busy || preview.blocked}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#0F2744] hover:bg-blue-900 disabled:bg-slate-200 disabled:text-[#64748B] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {busy ? 'Sending Request...' : 'Request Owner Permission'}
          </button>
        </form>
      )}
    </div>
  );
}

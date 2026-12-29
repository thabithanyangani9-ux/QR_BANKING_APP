import { useState } from 'react';
import {
  ShieldCheck,
  Link2,
  RefreshCw,
  Copy,
  Check,
  Unlink,
  KeyRound,
  AlertTriangle,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '../api';
import { QrCodeCanvas } from './QrCodeCanvas';
import type { UserSessionPayload } from '../types';
import { formatRelativeTime } from '../i18n';

interface HmSentinelCardProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
}

export function HmSentinelCard({ user, onUserUpdated }: HmSentinelCardProps) {
  const isLocked = user.vaultLocked || user.emergencyLocked;
  const conn = user.sentinelConnection;

  const [recoveryCode, setRecoveryCode] = useState('');
  const [sentinelLabel, setSentinelLabel] = useState('HM Sentinel Guard');
  const [sentinelAccountId, setSentinelAccountId] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Pairing token is held in JS memory only (never stored in localStorage)
  const [issuedToken, setIssuedToken] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [lastSnapshot, setLastSnapshot] = useState<string>('');

  // Rotate recovery code state
  const [showRotate, setShowRotate] = useState(false);
  const [rotatePin, setRotatePin] = useState('');
  const [newCode, setNewCode] = useState('');
  const [copiedNewCode, setCopiedNewCode] = useState(false);

  const companionEndpoint =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/sentinel/verify-link`
      : '/api/sentinel/verify-link';

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        sentinelToken: string;
        tokenFingerprint: string;
        user: UserSessionPayload;
      }>('/api/vault/sentinel/connect', {
        method: 'POST',
        body: JSON.stringify({
          recoveryCode: recoveryCode.trim(),
          sentinelLabel: sentinelLabel.trim() || 'HM Sentinel Guard',
          sentinelAccountId: sentinelAccountId.trim() || undefined,
        }),
      });
      onUserUpdated(res.user);
      setIssuedToken(res.sentinelToken);
      setRecoveryCode('');
      setNotice(
        `Recovery code verified. HM Sentinel pairing token issued (${res.tokenFingerprint}). Copy the token or scan the QR in HM Sentinel.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to connect to HM Sentinel.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        user: UserSessionPayload;
        snapshot: Record<string, unknown>;
        webhookSynced: boolean;
        webhookNote: string;
      }>('/api/vault/sentinel/sync', { method: 'POST' });
      onUserUpdated(res.user);
      setLastSnapshot(JSON.stringify(res.snapshot, null, 2));
      setNotice(res.webhookNote);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/vault/sentinel', {
        method: 'DELETE',
      });
      onUserUpdated(res.user);
      setIssuedToken('');
      setLastSnapshot('');
      setNotice('HM Sentinel disconnected and previous pairing tokens revoked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        newRecoveryCode: string;
        user: UserSessionPayload;
      }>('/api/vault/recovery-code/rotate', {
        method: 'POST',
        body: JSON.stringify({
          currentPin: rotatePin.trim(),
          keepSentinelLink: false,
        }),
      });
      onUserUpdated(res.user);
      setNewCode(res.newRecoveryCode);
      setRotatePin('');
      setIssuedToken('');
      setNotice(
        'Generated a new recovery code. Save it offline immediately — it replaces the old code for both Vault Recovery and HM Sentinel.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rotate recovery code.');
    } finally {
      setBusy(false);
    }
  };

  const copyValue = (text: string, setter: (v: boolean) => void) => {
    void navigator.clipboard.writeText(text);
    setter(true);
    window.setTimeout(() => setter(false), 1800);
  };

  if (isLocked) {
    return (
      <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="text-base font-display font-semibold text-[#0F2744]">
              HM Sentinel Recovery Bridge
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Unlock your Banking Vault to connect your recovery code to HM Sentinel, rotate your code, or sync security alerts.
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Locked</span>
      </div>
    );
  }

  return (
    <section className="bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#DCE5F0] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
          </div>
          <div>
            <h3 className="text-base font-display font-semibold text-[#0F2744]">
              HM Sentinel Connection (Recovery Code)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Use your offline Vault recovery code (<span className="font-mono">WORD-WORD-WORD-WORD</span>) to securely pair HM QR Banking with HM Sentinel — without exposing PINs, passwords, or bank numbers.
            </p>
          </div>
        </div>

        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${
            conn?.connected
              ? 'bg-blue-50 border-blue-200 text-blue-700'
              : 'bg-[#F4F7FB] border-[#DCE5F0] text-[#475569]'
          }`}
        >
          {conn?.connected ? 'Connected' : 'Not Connected'}
        </span>
      </div>

      <div className="p-6 space-y-5">
        {notice && (
          <div className="flex items-start gap-2 text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!conn?.connected ? (
          <form onSubmit={handleConnect} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="sentinel-recovery-code" className="text-xs font-medium text-[#334155]">
                Vault Recovery Code
              </label>
              <input
                id="sentinel-recovery-code"
                type="password"
                required
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="WORD-WORD-WORD-WORD"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A]"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label htmlFor="sentinel-label" className="text-xs font-medium text-[#334155]">
                HM Sentinel Label
              </label>
              <input
                id="sentinel-label"
                type="text"
                value={sentinelLabel}
                onChange={(e) => setSentinelLabel(e.target.value)}
                placeholder="HM Sentinel Guard"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A]"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="sentinel-ext-id" className="text-xs font-medium text-[#334155]">
                Sentinel ID (Optional)
              </label>
              <input
                id="sentinel-ext-id"
                type="text"
                value={sentinelAccountId}
                onChange={(e) => setSentinelAccountId(e.target.value)}
                placeholder="HMS-..."
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A]"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={busy || recoveryCode.trim().length < 8}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                {busy ? 'Verifying…' : 'Connect'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F2744] text-sm">{conn.sentinelLabel}</span>
                  <span className="font-mono text-blue-700 font-semibold">{conn.tokenFingerprint}</span>
                </div>
                <p className="text-[#475569]">
                  Linked {formatRelativeTime(conn.linkedAt)}
                  {conn.lastSyncAt ? ` · Last sync ${formatRelativeTime(conn.lastSyncAt)}` : ''}
                  {conn.sentinelAccountId ? ` · ID: ${conn.sentinelAccountId}` : ''}
                </p>
                <p className="text-[#64748B]">
                  Mode:{' '}
                  <strong className="text-[#0F2744]">
                    {conn.webhookConfigured ? 'External Webhook Active' : 'Cryptographic Local Bridge'}
                  </strong>
                  {' · '}Scopes: {conn.scopes.join(', ')}
                </p>
              </div>

              {issuedToken && (
                <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F2744]">
                      Signed HM Sentinel Pairing Token (copy now — shown once)
                    </p>
                    <button
                      type="button"
                      onClick={() => copyValue(issuedToken, setCopiedToken)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 rounded-md cursor-pointer"
                    >
                      {copiedToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedToken ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-[#0F2744] break-all bg-white border border-blue-100 rounded-lg p-2.5">
                    {issuedToken}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSync()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Sync Security Alerts
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>

              {lastSnapshot && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[#475569]">
                    Latest Signed Security Snapshot
                  </p>
                  <pre className="text-[10px] font-mono bg-[#0F2744] text-blue-100 rounded-lg p-3 overflow-x-auto max-h-40">
                    {lastSnapshot}
                  </pre>
                </div>
              )}
            </div>

            {issuedToken && (
              <div className="lg:col-span-5 flex flex-col items-center justify-center p-4 bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl space-y-2">
                <QrCodeCanvas
                  value={issuedToken}
                  size={156}
                  label="HM Sentinel Pairing QR"
                  downloadName="hm-sentinel-pairing-qr.png"
                />
                <p className="text-[11px] text-[#475569] text-center">
                  Scan in HM Sentinel to verify this account. Contains a signed token only — never your recovery code or PIN.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Companion API Handshake Info & Recovery Code Rotation */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-medium text-[#475569]">
              HM Sentinel Companion Verify Endpoint (<span className="font-mono">POST</span> with <span className="font-mono">email</span> + <span className="font-mono">recoveryCode</span> or <span className="font-mono">sentinelToken</span>)
            </p>
            <div className="flex items-center gap-2">
              <code className="text-[11px] font-mono text-[#0F2744] bg-[#F4F7FB] border border-[#DCE5F0] rounded-md px-2.5 py-1 truncate max-w-full">
                {companionEndpoint}
              </code>
              <button
                type="button"
                onClick={() => copyValue(companionEndpoint, setCopiedEndpoint)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer shrink-0"
              >
                {copiedEndpoint ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedEndpoint ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowRotate((v) => !v);
              setNewCode('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2744] bg-[#F8FAFC] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-blue-700" />
            {showRotate ? 'Close Rotation' : 'Rotate Recovery Code'}
          </button>
        </div>

        {showRotate && (
          <form
            onSubmit={handleRotateCode}
            className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-3"
          >
            <p className="text-xs text-[#475569]">
              Confirm your current Vault PIN to issue a brand-new offline recovery code. Existing HM Sentinel tokens will be revoked so you can re-pair securely.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                required
                value={rotatePin}
                onChange={(e) => setRotatePin(e.target.value.replace(/\D/g, ''))}
                placeholder="Current Vault PIN"
                className="bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A] w-44"
              />
              <button
                type="submit"
                disabled={busy || rotatePin.length < 4}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Generate New Code
              </button>
            </div>

            {newCode && (
              <div className="p-3 bg-white border border-blue-300 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-[#0F2744] tracking-wider">
                  {newCode}
                </span>
                <button
                  type="button"
                  onClick={() => copyValue(newCode, setCopiedNewCode)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md cursor-pointer"
                >
                  {copiedNewCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedNewCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
}

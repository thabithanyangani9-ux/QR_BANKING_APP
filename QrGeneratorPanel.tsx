import { useState } from 'react';
import {
  Copy,
  Check,
  ShieldCheck,
  QrCode,
  Lock,
} from 'lucide-react';
import { apiRequest } from '../api';
import { QrCodeCanvas } from './QrCodeCanvas';
import type { GeneratedQrRecord, QrCodeType, UserSessionPayload } from '../types';
import { formatMoney } from '../i18n';

interface QrGeneratorPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
}

const QR_TYPE_OPTIONS: { value: QrCodeType; label: string; desc: string }[] = [
  { value: 'personal', label: 'Personal QR', desc: 'Receive money into your wallet' },
  { value: 'merchant', label: 'Merchant QR', desc: 'Accept shop or business payments' },
  { value: 'request', label: 'Request Money QR', desc: 'Ask for a specific amount' },
  { value: 'payment', label: 'Payment QR', desc: 'Peer-to-peer transfer reference' },
  { value: 'bank_transfer', label: 'Bank Transfer QR', desc: 'Partner bank clearing reference' },
];

export function QrGeneratorPanel({ user, onUserUpdated }: QrGeneratorPanelProps) {
  const [selectedType, setSelectedType] = useState<QrCodeType>('personal');
  const [accountId, setAccountId] = useState<string>(user.accounts[0]?.id || '');
  const [label, setLabel] = useState('Personal Receive QR');
  const [fixedAmount, setFixedAmount] = useState('');
  const [note, setNote] = useState('');
  const [ttlMinutes, setTtlMinutes] = useState('1440');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [activeQr, setActiveQr] = useState<GeneratedQrRecord | null>(
    user.generatedQrs[0] || null,
  );
  const [copied, setCopied] = useState(false);

  const selectedAccount =
    user.accounts.find((a) => a.id === accountId) || user.accounts[0];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const amountNum =
        fixedAmount.trim() !== '' ? Number(fixedAmount.trim()) : undefined;
      const res = await apiRequest<{
        qr: GeneratedQrRecord;
        user: UserSessionPayload;
      }>('/api/qr/generate', {
        method: 'POST',
        body: JSON.stringify({
          type: selectedType,
          accountId: selectedAccount?.id,
          label: label.trim() || `${selectedType} QR`,
          fixedAmount: amountNum,
          note: note.trim() || undefined,
          ttlMinutes: Number(ttlMinutes),
        }),
      });
      onUserUpdated(res.user);
      setActiveQr(res.qr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate QR code.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyPayload = async () => {
    if (!activeQr) return;
    await navigator.clipboard.writeText(activeQr.payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Generator Controls */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-6 bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-xl font-display font-semibold text-[#0F172A]">
              Generate Receive QR
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              Create signed QR codes for personal, merchant, request-money, payment, or bank transfer flows.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-[#475569]">QR Code Type</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QR_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSelectedType(opt.value);
                    setLabel(opt.label);
                  }}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    selectedType === opt.value
                      ? 'bg-blue-50 border-blue-600 text-[#0F172A]'
                      : 'bg-[#F4F7FB] border-[#DCE5F0] text-[#475569] hover:border-[#BFDBFE]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#0F172A]">{opt.label}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="qr-account" className="text-xs font-medium text-[#475569]">
                Destination Account
              </label>
              <select
                id="qr-account"
                value={selectedAccount?.id || ''}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
              >
                {user.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="qr-expiry" className="text-xs font-medium text-[#475569]">
                Expiration Window
              </label>
              <select
                id="qr-expiry"
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(e.target.value)}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
              >
                <option value="30">30 minutes</option>
                <option value="1440">24 hours</option>
                <option value="10080">7 days</option>
                <option value="43200">30 days</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="qr-label" className="text-xs font-medium text-[#475569]">
                Label
              </label>
              <input
                id="qr-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Shop Counter 1"
                maxLength={50}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="qr-amount" className="text-xs font-medium text-[#475569]">
                Fixed Amount ({selectedAccount?.currency || 'USD'}, optional)
              </label>
              <input
                id="qr-amount"
                type="number"
                min="0"
                step="0.01"
                value={fixedAmount}
                onChange={(e) => setFixedAmount(e.target.value)}
                placeholder={selectedType === 'request' ? 'Required for requests' : 'Open amount'}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="qr-note" className="text-xs font-medium text-[#475569]">
              Payment Note (optional)
            </label>
            <input
              id="qr-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Invoice # or brief description"
              maxLength={80}
              className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>

          {error && <p className="text-xs text-red-800">{error}</p>}

          <button
            type="submit"
            disabled={creating || user.vaultLocked || user.emergencyLocked}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] rounded-lg transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            {creating ? 'Signing QR Reference...' : 'Generate Signed QR Code'}
          </button>

          {user.vaultLocked && (
            <p className="flex items-center justify-center gap-1.5 text-xs text-amber-800">
              <Lock className="w-3.5 h-3.5" />
              Unlock your Banking Vault to generate new signed QR codes.
            </p>
          )}
        </form>

        {/* Active QR Preview */}
        <div className="lg:col-span-6 bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col justify-between gap-6">
          {activeQr ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-display font-semibold text-[#0F172A]">
                    {activeQr.label}
                  </h3>
                  <p className="text-xs text-[#475569] mt-1">
                    {activeQr.type.replace('_', ' ')} · {activeQr.currency}
                    {activeQr.fixedAmount
                      ? ` · ${formatMoney(activeQr.fixedAmount, activeQr.currency)}`
                      : ' · Open amount'}
                  </p>
                </div>
                <span className="text-xs font-mono text-blue-700 tabular-nums shrink-0">
                  {activeQr.reference}
                </span>
              </div>

              <div className="flex flex-col items-center py-2">
                <QrCodeCanvas
                  value={activeQr.payload}
                  size={212}
                  label={`${activeQr.label} scannable QR code`}
                  downloadName={`${activeQr.reference}.png`}
                />
              </div>

              <div className="space-y-3 pt-4 border-t border-[#DCE5F0]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#64748B]">Signed Reference Payload</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPayload()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="font-mono text-xs text-[#0F172A] bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg px-3 py-2 break-all">
                  {activeQr.payload}
                </p>
                <p className="flex items-start gap-2 text-xs text-[#64748B]">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <span>
                    Zero sensitive credentials embedded. This code stores only an HMAC-signed reference token — never your PIN, password, or bank login details. Incoming funds post only after real sender confirmation on a connected ledger.
                  </span>
                </p>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 text-[#64748B]">
              <QrCode className="w-10 h-10 text-slate-300" />
              <p className="text-sm text-[#475569]">Generate a QR code to preview it here.</p>
            </div>
          )}
        </div>
      </div>

      {/* Saved Generated QRs */}
      {user.generatedQrs.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-display font-semibold text-[#0F172A]">
            Your Active QR Codes
          </h3>
          <div className="overflow-x-auto bg-white border border-[#DCE5F0] rounded-xl">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#DCE5F0] text-left text-xs text-[#64748B]">
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Expires</th>
                </tr>
              </thead>
              <tbody>
                {user.generatedQrs.map((qr) => (
                  <tr
                    key={qr.id}
                    onClick={() => setActiveQr(qr)}
                    className={`border-b border-[#E2E8F0] last:border-b-0 cursor-pointer transition-colors ${
                      activeQr?.id === qr.id ? 'bg-blue-700/8' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="py-3 px-4 text-[#0F172A] font-medium">{qr.label}</td>
                    <td className="py-3 px-4 text-[#475569] capitalize">{qr.type.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums">{qr.reference}</td>
                    <td className="py-3 px-4 text-right text-[#0F172A] tabular-nums">
                      {qr.fixedAmount ? formatMoney(qr.fixedAmount, qr.currency) : `Open (${qr.currency})`}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-[#64748B] tabular-nums">
                      {new Date(qr.expiresAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

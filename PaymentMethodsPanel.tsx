import { useState } from 'react';
import {
  Landmark,
  Smartphone,
  CreditCard,
  ShieldCheck,
  Lock,
  Trash2,
  Star,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../currencies';
import type {
  CurrencyCode,
  PaymentMethodType,
  UserSessionPayload,
} from '../types';
import { formatRelativeTime } from '../i18n';

interface PaymentMethodsPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
  onOpenVault?: () => void;
}

const METHOD_OPTIONS: {
  id: PaymentMethodType;
  label: string;
  hint: string;
  icon: typeof Landmark;
}[] = [
  {
    id: 'bank_account',
    label: 'Bank Account',
    hint: 'Full account, branch & SWIFT',
    icon: Landmark,
  },
  {
    id: 'mobile_money',
    label: 'Mobile Money',
    hint: 'EcoCash, OneMoney, InnBucks',
    icon: Smartphone,
  },
  {
    id: 'debit_card',
    label: 'Debit Card',
    hint: 'Linked bank debit card',
    icon: CreditCard,
  },
  {
    id: 'credit_card',
    label: 'Credit Card',
    hint: 'Linked credit card',
    icon: CreditCard,
  },
  {
    id: 'google_pay',
    label: 'Google Pay',
    hint: 'Linked Google Pay wallet',
    icon: Wallet,
  },
];

const METHOD_LABEL: Record<PaymentMethodType, string> = {
  bank_account: 'Bank Account',
  mobile_money: 'Mobile Money',
  debit_card: 'Debit Card',
  credit_card: 'Credit Card',
  google_pay: 'Google Pay',
};

export function PaymentMethodsPanel({
  user,
  onUserUpdated,
  onOpenVault,
}: PaymentMethodsPanelProps) {
  const [type, setType] = useState<PaymentMethodType>('bank_account');
  const [providerName, setProviderName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState(user.fullName || '');
  const [accountNumber, setAccountNumber] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchOrSwiftCode, setBranchOrSwiftCode] = useState('');
  const [phoneNumber, setPhoneNumber] = useState(user.vaultProfile?.phone || '');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const vaultLocked = user.vaultLocked || user.emergencyLocked;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          type,
          providerName: providerName.trim(),
          accountHolderName: accountHolderName.trim(),
          accountNumber: accountNumber.trim(),
          branchName: branchName.trim(),
          branchOrSwiftCode: branchOrSwiftCode.trim(),
          phoneNumber: phoneNumber.trim(),
          currency,
        }),
      });
      onUserUpdated(res.user);
      setProviderName('');
      setAccountNumber('');
      setBranchName('');
      setBranchOrSwiftCode('');
      setNotice('Full bank details encrypted with AES-256-GCM and saved to your Banking Vault.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payment method.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefault = async (methodId: string) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/payment-methods/${encodeURIComponent(methodId)}/default`,
        { method: 'POST' },
      );
      onUserUpdated(res.user);
      setNotice('Default payment method updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update default payment method.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (methodId: string) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/payment-methods/${encodeURIComponent(methodId)}`,
        { method: 'DELETE' },
      );
      onUserUpdated(res.user);
      setNotice('Payment method removed from your vault.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove payment method.');
    } finally {
      setBusy(false);
    }
  };

  if (vaultLocked) {
    return (
      <div className="bg-white border border-amber-300 rounded-2xl p-8 max-w-xl space-y-4">
        <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-center">
          <Lock className="w-5 h-5 text-amber-600" />
        </div>
        <h2 className="text-xl font-display font-semibold text-[#0F172A]">
          {user.emergencyLocked ? 'Emergency Vault Lock Active' : 'Unlock Vault to Manage Bank Details'}
        </h2>
        <p className="text-sm text-[#475569] leading-relaxed">
          Your full bank account, branch, and card details are sealed inside your Banking Vault. Unlock your vault first to add, update, or remove a real payment method.
        </p>
        {onOpenVault && (
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Open Banking Vault
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & status */}
      <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
            <h2 className="text-xl font-display font-semibold text-[#0F172A]">
              Full Bank Details & Payment Methods
            </h2>
          </div>
          <p className="text-sm text-[#475569] max-w-2xl">
            Every customer must save their real bank account, mobile money wallet, or card details before sending or receiving QR transactions. Full numbers are encrypted with AES-256-GCM and never placed inside QR codes.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-[#64748B]">Transaction Eligibility</p>
          <p
            className={`text-sm font-semibold mt-0.5 ${
              user.hasPaymentMethod ? 'text-blue-700' : 'text-amber-800'
            }`}
          >
            {user.hasPaymentMethod ? 'Ready to transact' : 'Details required'}
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-start gap-2.5 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Payment Method Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-700" />
            <h3 className="text-base font-display font-semibold text-[#0F172A]">
              Add Real Payment Method
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {METHOD_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = type === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setType(opt.id);
                    if (opt.id === 'google_pay') {
                      setProviderName('Google Pay');
                      if (!accountNumber && user.email) {
                        setAccountNumber(user.email);
                      }
                    } else if (providerName === 'Google Pay') {
                      setProviderName('');
                    }
                  }}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50 border-blue-600 text-[#0F172A]'
                      : 'bg-[#F4F7FB] border-[#DCE5F0] text-[#475569] hover:border-[#BFDBFE]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mb-2 ${active ? 'text-blue-700' : 'text-[#64748B]'}`}
                  />
                  <p className="text-xs font-semibold text-[#0F172A]">{opt.label}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 leading-tight">{opt.hint}</p>
                </button>
              );
            })}
          </div>

          {type === 'google_pay' && (
            <p className="text-xs text-blue-900 bg-blue-50/70 border border-blue-200 rounded-lg p-3 leading-relaxed">
              Links your Google Pay account email or wallet ID inside your AES-256-GCM encrypted Banking Vault. Live Google Pay card charging requires connecting a Google Pay merchant gateway.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              {type === 'google_pay'
                ? 'Wallet Name'
                : type === 'mobile_money'
                  ? 'Wallet Provider'
                  : type === 'bank_account'
                    ? 'Bank Name'
                    : 'Issuing Bank / Network'}
              <input
                type="text"
                required
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder={
                  type === 'google_pay'
                    ? 'Google Pay'
                    : type === 'mobile_money'
                      ? 'e.g. EcoCash, OneMoney, InnBucks'
                      : 'e.g. CBZ Bank, Stanbic, FBC, Steward'
                }
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              Currency
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A]"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].shortLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              Account Holder Full Name
              <input
                type="text"
                required
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Name matching your bank record"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-[#475569]">
              Linked Phone Number
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+263 77 123 4567"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] tabular-nums"
              />
            </label>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-[#475569]">
            {type === 'google_pay'
              ? 'Google Pay Email / Wallet ID'
              : type === 'bank_account'
                ? 'Full Bank Account Number'
                : type === 'mobile_money'
                  ? 'Mobile Money Wallet Number'
                  : 'Full Card Number'}
            <input
              type={type === 'google_pay' ? 'text' : 'text'}
              required
              autoComplete="off"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={
                type === 'google_pay'
                  ? 'e.g. yourname@gmail.com or Google Pay ID'
                  : type === 'bank_account'
                    ? 'Enter complete account number (6–34 digits)'
                    : type === 'mobile_money'
                      ? 'Enter full registered wallet number'
                      : 'Enter card number (encrypted on save)'
              }
              className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A] placeholder:text-[#64748B] tabular-nums"
            />
          </label>

          {type === 'bank_account' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-medium text-[#475569]">
                Branch Name
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="e.g. Harare Main Branch"
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-medium text-[#475569]">
                Branch / SWIFT Code
                <input
                  type="text"
                  required
                  value={branchOrSwiftCode}
                  onChange={(e) => setBranchOrSwiftCode(e.target.value)}
                  placeholder="e.g. COBZZWHA or 01102"
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A] placeholder:text-[#64748B]"
                />
              </label>
            </div>
          )}

          <p className="text-xs text-[#64748B] leading-relaxed">
            QR Banking encrypts your full account, branch, and card numbers at rest using AES-256-GCM. Only masked digits appear in the dashboard, and external bank rail verification requires an authorized banking partner integration.
          </p>

          <button
            type="submit"
            disabled={busy}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] rounded-lg cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {busy ? 'Encrypting & saving...' : 'Encrypt & Save Payment Method'}
          </button>
        </form>

        {/* Right: Saved Encrypted Payment Methods */}
        <div className="lg:col-span-5 bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-display font-semibold text-[#0F172A]">
              Saved in Vault
            </h3>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {user.paymentMethods.length} method{user.paymentMethods.length === 1 ? '' : 's'}
            </span>
          </div>

          {user.paymentMethods.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#CBD8E8] rounded-xl px-4">
              <Landmark className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-[#475569]">No real payment method saved</p>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Add your full bank details, mobile money wallet, or card on the left to unlock sending and receiving money via QR codes.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {user.paymentMethods.map((method) => (
                <div
                  key={method.id}
                  className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {method.providerName}
                        {method.isDefault ? (
                          <span className="ml-2 text-[11px] font-medium text-blue-700">
                            Default
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {METHOD_LABEL[method.type]} · {method.currency}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#0F172A] tabular-nums shrink-0">
                      {method.accountNumberMasked}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2 border-t border-[#E2E8F0]">
                    <div>
                      <dt className="text-[#64748B]">Holder</dt>
                      <dd className="text-[#475569] truncate">{method.accountHolderName}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Phone</dt>
                      <dd className="text-[#475569] tabular-nums">{method.phoneNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Branch</dt>
                      <dd className="text-[#475569] truncate">{method.branchName}</dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Code / SWIFT</dt>
                      <dd className="text-[#475569] font-mono tabular-nums">
                        {method.branchOrSwiftMasked}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                    <span className="text-[11px] text-[#64748B]">
                      Added {formatRelativeTime(method.addedAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      {!method.isDefault && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSetDefault(method.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                        >
                          <Star className="w-3 h-3" />
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(method.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#475569] hover:text-amber-800 hover:bg-amber-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

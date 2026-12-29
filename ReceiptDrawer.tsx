import { X, CheckCircle2, AlertTriangle, Printer, Copy, Check, ShieldCheck, FileDown } from 'lucide-react';
import { useState } from 'react';
import type { TransactionRecord } from '../types';
import { formatMoney } from '../i18n';
import { downloadTransactionReceiptPdf } from '../statementPdf';

interface ReceiptDrawerProps {
  transaction: TransactionRecord | null;
  accountHolderName?: string;
  onClose: () => void;
}

const QR_TYPE_LABELS: Record<string, string> = {
  personal: 'Personal QR',
  payment: 'Payment QR',
  merchant: 'Merchant QR',
  request: 'Request Money QR',
  bank_transfer: 'Bank Transfer QR',
};

export function ReceiptDrawer({ transaction, accountHolderName, onClose }: ReceiptDrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!transaction) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(
      `HM QR Banking Receipt (Made by Harmony Mugadza)\nRef: ${transaction.reference}\nAmount: ${formatMoney(transaction.amount, transaction.currency)}\nCounterparty: ${transaction.counterpartyName}\nStatus: ${transaction.status}\nAudit Hash: ${transaction.receiptHash}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Transaction receipt"
    >
      <div className="w-full max-w-md bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE5F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">Transaction Receipt</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2 pb-5 border-b border-[#DCE5F0]">
            {transaction.status === 'completed' ? (
              <CheckCircle2 className="w-10 h-10 text-blue-700" />
            ) : (
              <AlertTriangle className="w-10 h-10 text-amber-600" />
            )}
            <p className="text-xs text-[#475569]">
              {transaction.status === 'completed'
                ? transaction.direction === 'received'
                  ? 'Payment received'
                  : 'Payment completed'
                : 'Payment failed'}
            </p>
            <p className="text-3xl font-display font-bold text-[#0F172A] tabular-nums">
              {transaction.direction === 'received' ? '+' : '-'}
              {formatMoney(transaction.amount, transaction.currency)}
            </p>
            <p className="text-xs text-[#64748B] font-mono tabular-nums">{transaction.reference}</p>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">{transaction.direction === 'received' ? 'From' : 'Recipient'}</dt>
              <dd className="text-right text-[#0F172A] font-medium">
                {transaction.counterpartyName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Handle</dt>
              <dd className="text-right text-[#475569] font-mono text-xs">{transaction.counterpartyHandle}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Account</dt>
              <dd className="text-right text-[#0F172A]">{transaction.accountLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">QR Type</dt>
              <dd className="text-right text-[#0F172A]">{QR_TYPE_LABELS[transaction.qrType] || transaction.qrType}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Fee</dt>
              <dd className="text-right text-[#0F172A] tabular-nums">
                {formatMoney(transaction.fee, transaction.currency)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Confirmation</dt>
              <dd className="text-right text-[#0F172A]">{transaction.verificationMethod}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Fraud Check</dt>
              <dd className="text-right text-blue-700">{transaction.riskLevel} risk</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#64748B]">Date</dt>
              <dd className="text-right text-[#475569] font-mono text-xs tabular-nums">
                {new Date(transaction.createdAt).toLocaleString()}
              </dd>
            </div>
            {transaction.note && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[#64748B]">Note</dt>
                <dd className="text-right text-[#0F172A] max-w-[65%]">{transaction.note}</dd>
              </div>
            )}
            {transaction.failureReason && (
              <div className="pt-2 text-xs text-amber-800">{transaction.failureReason}</div>
            )}
          </dl>

          <div className="pt-4 border-t border-[#DCE5F0] flex items-center justify-between text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
              Audit Record
            </span>
            <span className="font-mono tabular-nums">{transaction.receiptHash}</span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => downloadTransactionReceiptPdf(transaction, accountHolderName)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              Download PDF Receipt
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-blue-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Details'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-blue-700" />
                Print
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { jsPDF } from 'jspdf';
import type { BankAccount, CurrencyCode, TransactionRecord, UserSessionPayload } from './types';
import { formatMoney } from './i18n';

const BRAND_TITLE = 'HM QR Banking';
const BRAND_CREDIT = 'Made by Harmony Mugadza';

const NAVY: [number, number, number] = [15, 39, 68];
const ROYAL_BLUE: [number, number, number] = [29, 78, 216];
const INK: [number, number, number] = [15, 23, 42];
const SLATE: [number, number, number] = [71, 85, 105];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [220, 229, 240];
const SURFACE_ALT: [number, number, number] = [244, 247, 251];

function safeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'statement';
}

function drawFooter(doc: jsPDF, pageNum: number, totalPages: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(
    `${BRAND_TITLE} · ${BRAND_CREDIT} · Encrypted digital ledger statement — zero simulated funds.`,
    14,
    pageHeight - 10,
  );
  doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 14, pageHeight - 10, {
    align: 'right',
  });
}

export interface StatementOptions {
  account?: BankAccount;
  transactions?: TransactionRecord[];
  currencyFilter?: 'ALL' | CurrencyCode;
  directionFilter?: 'ALL' | 'sent' | 'received';
}

export function downloadAccountStatementPdf(
  user: UserSessionPayload,
  options: StatementOptions = {},
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const now = new Date();
  const statementId = `STM-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const list = options.transactions
    ? options.transactions
    : options.account
      ? user.transactions.filter((tx) => tx.accountId === options.account!.id)
      : user.transactions;

  const usdBalance = options.account
    ? options.account.currency === 'USD'
      ? options.account.balance
      : 0
    : user.accounts
        .filter((a) => a.currency === 'USD')
        .reduce((sum, a) => sum + a.balance, 0);

  const zwgBalance = options.account
    ? options.account.currency === 'ZWG'
      ? options.account.balance
      : 0
    : user.accounts
        .filter((a) => a.currency === 'ZWG')
        .reduce((sum, a) => sum + a.balance, 0);

  const completed = list.filter((tx) => tx.status === 'completed');
  const receivedUsd = completed
    .filter((tx) => tx.direction === 'received' && tx.currency === 'USD')
    .reduce((s, tx) => s + tx.amount, 0);
  const sentUsd = completed
    .filter((tx) => tx.direction === 'sent' && tx.currency === 'USD')
    .reduce((s, tx) => s + tx.amount, 0);
  const receivedZwg = completed
    .filter((tx) => tx.direction === 'received' && tx.currency === 'ZWG')
    .reduce((s, tx) => s + tx.amount, 0);
  const sentZwg = completed
    .filter((tx) => tx.direction === 'sent' && tx.currency === 'ZWG')
    .reduce((s, tx) => s + tx.amount, 0);

  // Executive Navy Header Band
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(0, 32, pageWidth, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(BRAND_TITLE, 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(191, 219, 254);
  doc.text(BRAND_CREDIT, 14, 21.5);
  doc.text('Official Account Statement & Receipt', 14, 27);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(statementId, pageWidth - 14, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(219, 234, 254);
  doc.text(`Issued: ${now.toLocaleString()}`, pageWidth - 14, 21.5, { align: 'right' });
  doc.text(
    `Scope: ${options.account ? `${options.account.label} (${options.account.currency})` : options.currencyFilter && options.currencyFilter !== 'ALL' ? `${options.currencyFilter} Only` : 'All Accounts (Multi-Currency)'}`,
    pageWidth - 14,
    27,
    { align: 'right' },
  );

  // Customer & Settlement Summary Box
  let y = 43;
  doc.setFillColor(...SURFACE_ALT);
  doc.setDrawColor(...LINE);
  doc.roundedRect(14, y, pageWidth - 28, 28, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...ROYAL_BLUE);
  doc.text('ACCOUNT HOLDER', 19, y + 6.5);
  doc.text('VERIFICATION & SETTLEMENT', 112, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(user.fullName, 19, y + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(user.email, 19, y + 18);
  doc.text(
    `Account Type: ${user.primaryAccountType.toUpperCase()} · Status: ${user.kycStatus}`,
    19,
    y + 23.5,
  );

  const primaryMethod = user.paymentMethods.find((m) => m.isDefault) || user.paymentMethods[0];
  doc.text(
    primaryMethod
      ? `Settlement: ${primaryMethod.providerName} (${primaryMethod.currency} ${primaryMethod.accountNumberMasked})`
      : 'Settlement: No real bank method linked yet',
    112,
    y + 12.5,
  );
  doc.text(
    `Vault Security: ${user.emergencyLocked ? 'Emergency Locked' : user.vaultLocked ? 'Locked' : 'Unlocked'} · AES-256-GCM`,
    112,
    y + 18,
  );
  doc.text(
    `Records Included: ${list.length} transaction${list.length === 1 ? '' : 's'}`,
    112,
    y + 23.5,
  );

  // KPI Balance & Cashflow Strip
  y += 34;
  const cardW = (pageWidth - 28 - 9) / 4;
  const kpis = [
    {
      label: options.account ? `${options.account.currency} Balance` : 'USD Balance',
      value: options.account
        ? formatMoney(options.account.balance, options.account.currency)
        : formatMoney(usdBalance, 'USD'),
      sub: options.account ? options.account.accountNumberMasked : 'Available funds',
    },
    {
      label: options.account ? 'Filter Scope' : 'ZWG Balance',
      value: options.account
        ? options.directionFilter && options.directionFilter !== 'ALL'
          ? options.directionFilter.toUpperCase()
          : 'ALL'
        : formatMoney(zwgBalance, 'ZWG'),
      sub: options.account ? options.account.bankPartner : 'Available funds',
    },
    {
      label: 'Total Received',
      value:
        options.account?.currency === 'ZWG'
          ? formatMoney(receivedZwg, 'ZWG')
          : formatMoney(receivedUsd, 'USD'),
      sub:
        !options.account && receivedZwg > 0
          ? `+ ${formatMoney(receivedZwg, 'ZWG')}`
          : 'Completed inflows',
    },
    {
      label: 'Total Sent',
      value:
        options.account?.currency === 'ZWG'
          ? formatMoney(sentZwg, 'ZWG')
          : formatMoney(sentUsd, 'USD'),
      sub:
        !options.account && sentZwg > 0
          ? `+ ${formatMoney(sentZwg, 'ZWG')}`
          : 'Completed outflows',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardW + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, cardW, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(kpi.label.toUpperCase(), x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(kpi.value, x + 3.5, y + 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE);
    doc.text(kpi.sub.slice(0, 26), x + 3.5, y + 16.5);
  });

  // Transaction Ledger Table Header
  y += 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text('Transaction Ledger', 14, y);
  y += 4;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(...NAVY);
    doc.rect(14, topY, pageWidth - 28, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('DATE', 16.5, topY + 5.3);
    doc.text('REFERENCE', 42, topY + 5.3);
    doc.text('COUNTERPARTY', 76, topY + 5.3);
    doc.text('TYPE', 124, topY + 5.3);
    doc.text('STATUS', 146, topY + 5.3);
    doc.text('AMOUNT', pageWidth - 16.5, topY + 5.3, { align: 'right' });
  };

  drawTableHeader(y);
  y += 8;

  if (list.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LINE);
    doc.rect(14, y, pageWidth - 28, 18, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text(
      'No transactions recorded for this statement period. Accounts reflect real balances with zero simulated entries.',
      pageWidth / 2,
      y + 10.5,
      { align: 'center' },
    );
    y += 18;
  } else {
    list.forEach((tx, index) => {
      if (y > pageHeight - 28) {
        doc.addPage();
        y = 18;
        drawTableHeader(y);
        y += 8;
      }

      if (index % 2 === 1) {
        doc.setFillColor(...SURFACE_ALT);
        doc.rect(14, y, pageWidth - 28, 8.5, 'F');
      }
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.2);
      doc.line(14, y + 8.5, pageWidth - 14, y + 8.5);

      const dateStr = new Date(tx.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE);
      doc.text(dateStr, 16.5, y + 5.5);

      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...INK);
      doc.text(tx.reference.slice(0, 18), 42, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(tx.counterpartyName.slice(0, 24), 76, y + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE);
      doc.text(tx.qrType.replace('_', ' '), 124, y + 5.5);

      doc.setTextColor(
        tx.status === 'completed' ? 29 : 180,
        tx.status === 'completed' ? 78 : 83,
        tx.status === 'completed' ? 216 : 9,
      );
      doc.text(tx.status.toUpperCase(), 146, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(
        tx.direction === 'received' ? 29 : 15,
        tx.direction === 'received' ? 78 : 23,
        tx.direction === 'received' ? 216 : 42,
      );
      doc.text(
        `${tx.direction === 'received' ? '+' : '-'}${formatMoney(tx.amount, tx.currency)}`,
        pageWidth - 16.5,
        y + 5.5,
        { align: 'right' },
      );

      y += 8.5;
    });
  }

  // Disclaimer box
  if (y > pageHeight - 40) {
    doc.addPage();
    y = 20;
  }
  y += 8;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(14, y, pageWidth - 28, 16, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...NAVY);
  doc.text(
    'This formatted PDF statement was generated by HM QR Banking (Made by Harmony Mugadza). Sensitive credentials, Vault PINs, and unmasked',
    18,
    y + 6.5,
  );
  doc.text(
    'bank account numbers are strictly excluded. Confirm external bank clearing directly with your licensed financial institution.',
    18,
    y + 11.5,
  );

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawFooter(doc, p, totalPages);
  }

  const label = options.account
    ? safeFilenamePart(options.account.label)
    : safeFilenamePart(options.currencyFilter || 'ALL');
  const datePart = now.toISOString().slice(0, 10);
  doc.save(`HM_QR_Banking_Statement_${label}_${datePart}.pdf`);
}

export function downloadTransactionReceiptPdf(
  transaction: TransactionRecord,
  accountHolderName?: string,
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(BRAND_TITLE, 12, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(191, 219, 254);
  doc.text(`${BRAND_CREDIT} · Transaction Receipt`, 12, 20);

  let y = 40;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  doc.text(
    transaction.status === 'completed'
      ? transaction.direction === 'received'
        ? 'PAYMENT RECEIVED'
        : 'PAYMENT COMPLETED'
      : 'PAYMENT FAILED',
    pageWidth / 2,
    y,
    { align: 'center' },
  );

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...NAVY);
  doc.text(
    `${transaction.direction === 'received' ? '+' : '-'}${formatMoney(transaction.amount, transaction.currency)}`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );

  y += 6;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(transaction.reference, pageWidth / 2, y, { align: 'center' });

  y += 10;
  const rows: [string, string][] = [
    [transaction.direction === 'received' ? 'From' : 'Recipient', transaction.counterpartyName],
    ['Handle', transaction.counterpartyHandle],
    ['Account', transaction.accountLabel],
    ...(accountHolderName ? [['Customer', accountHolderName] as [string, string]] : []),
    ['QR Type', transaction.qrType.replace('_', ' ').toUpperCase()],
    ['Fee', formatMoney(transaction.fee, transaction.currency)],
    ['Verification', transaction.verificationMethod],
    ['Risk Check', `${transaction.riskLevel} risk`],
    ['Status', transaction.status.toUpperCase()],
    ['Date', new Date(transaction.createdAt).toLocaleString()],
    ...(transaction.note ? [['Note', transaction.note.slice(0, 42)] as [string, string]] : []),
    ['Audit Hash', transaction.receiptHash],
  ];

  rows.forEach(([label, value], i) => {
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_ALT);
      doc.rect(12, y - 4, pageWidth - 24, 7.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(label, 15, y + 1);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...INK);
    doc.text(value, pageWidth - 15, y + 1, { align: 'right' });
    y += 7.5;
  });

  if (transaction.failureReason) {
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9);
    doc.text(`Reason: ${transaction.failureReason}`, 12, y);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(
    `${BRAND_TITLE} · ${BRAND_CREDIT}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' },
  );

  doc.save(`HM_QR_Banking_Receipt_${safeFilenamePart(transaction.reference)}.pdf`);
}

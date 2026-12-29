import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { TrendingUp, PieChart as PieChartIcon } from 'lucide-react';
import { formatMoney } from '../i18n';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../currencies';
import type { CurrencyCode, QrCodeType, TransactionRecord } from '../types';

interface CashflowBreakdownChartProps {
  transactions: TransactionRecord[];
}

const CATEGORY_LABELS: Record<QrCodeType, string> = {
  personal: 'Personal QR',
  payment: 'Peer Payment',
  merchant: 'Merchant Pay',
  request: 'Money Request',
  bank_transfer: 'Bank Transfer',
};

const CATEGORY_COLORS: Record<QrCodeType, string> = {
  merchant: '#0F2744',
  payment: '#1D4ED8',
  personal: '#2563EB',
  bank_transfer: '#60A5FA',
  request: '#93C5FD',
};

interface MonthlyBucket {
  key: string;
  month: string;
  incoming: number;
  spending: number;
}

interface CategorySlice {
  qrType: QrCodeType;
  name: string;
  amount: number;
  count: number;
  percent: number;
  color: string;
}

function buildMonthKeys(monthsBack: number): { key: string; label: string }[] {
  const now = new Date();
  const list: { key: string; label: string }[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    list.push({ key, label });
  }
  return list;
}

function formatAxisTick(value: number, currency: CurrencyCode): string {
  const prefix = CURRENCY_META[currency]?.symbol?.trim() || `${currency} `;
  if (Math.abs(value) >= 1000) {
    return `${prefix}${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return `${prefix}${value}`;
}

export function CashflowBreakdownChart({ transactions }: CashflowBreakdownChartProps) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [rangeMonths, setRangeMonths] = useState<6 | 12>(6);
  const [categoryFlow, setCategoryFlow] = useState<'sent' | 'received'>('sent');

  const completedInCurrency = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.status === 'completed' && tx.currency === currency,
      ),
    [transactions, currency],
  );

  const monthlyData: MonthlyBucket[] = useMemo(() => {
    const buckets = buildMonthKeys(rangeMonths);
    const map = new Map<string, MonthlyBucket>();
    buckets.forEach((b) => {
      map.set(b.key, { key: b.key, month: b.label, incoming: 0, spending: 0 });
    });

    completedInCurrency.forEach((tx) => {
      const d = new Date(tx.createdAt);
      if (Number.isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (!bucket) return;
      if (tx.direction === 'received') {
        bucket.incoming = Number((bucket.incoming + tx.amount).toFixed(2));
      } else {
        bucket.spending = Number((bucket.spending + tx.amount).toFixed(2));
      }
    });

    return buckets.map((b) => map.get(b.key)!);
  }, [completedInCurrency, rangeMonths]);

  const totals = useMemo(() => {
    const incoming = monthlyData.reduce((sum, m) => sum + m.incoming, 0);
    const spending = monthlyData.reduce((sum, m) => sum + m.spending, 0);
    return {
      incoming: Number(incoming.toFixed(2)),
      spending: Number(spending.toFixed(2)),
      net: Number((incoming - spending).toFixed(2)),
    };
  }, [monthlyData]);

  const categoryData: CategorySlice[] = useMemo(() => {
    const relevant = completedInCurrency.filter((tx) => tx.direction === categoryFlow);
    const total = relevant.reduce((sum, tx) => sum + tx.amount, 0);
    const grouped = new Map<QrCodeType, { amount: number; count: number }>();

    relevant.forEach((tx) => {
      const curr = grouped.get(tx.qrType) || { amount: 0, count: 0 };
      grouped.set(tx.qrType, {
        amount: Number((curr.amount + tx.amount).toFixed(2)),
        count: curr.count + 1,
      });
    });

    return Array.from(grouped.entries())
      .map(([qrType, info]) => ({
        qrType,
        name: CATEGORY_LABELS[qrType] || qrType,
        amount: info.amount,
        count: info.count,
        percent: total > 0 ? Math.round((info.amount / total) * 100) : 0,
        color: CATEGORY_COLORS[qrType] || '#1D4ED8',
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [completedInCurrency, categoryFlow]);

  const categoryTotal = useMemo(
    () => categoryData.reduce((sum, s) => sum + s.amount, 0),
    [categoryData],
  );

  const hasAnyMonthlyActivity = totals.incoming > 0 || totals.spending > 0;

  return (
    <section className="bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
      {/* Header & Controls */}
      <div className="px-6 py-4 border-b border-[#DCE5F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4 text-blue-700" />
          </div>
          <div>
            <h2 className="text-base font-display font-semibold text-[#0F172A]">
              Cashflow &amp; Category Breakdown
            </h2>
            <p className="text-xs text-[#64748B]">
              Real completed ledger activity grouped by month, category, and currency.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Currency Switcher */}
          <select
            aria-label="Chart currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="px-3 py-1.5 text-xs font-semibold bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg text-[#0F2744] cursor-pointer"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_META[c].shortLabel}
              </option>
            ))}
          </select>

          {/* Month Range Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg">
            {([6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRangeMonths(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  rangeMonths === m
                    ? 'bg-white text-[#0F2744] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {m}M
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="px-6 py-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">
            Incoming ({currency} · {rangeMonths}M)
          </p>
          <p className="text-lg font-display font-bold text-blue-700 mt-0.5 tabular-nums">
            +{formatMoney(totals.incoming, currency)}
          </p>
        </div>
        <div className="px-6 py-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">
            Spending ({currency} · {rangeMonths}M)
          </p>
          <p className="text-lg font-display font-bold text-[#0F2744] mt-0.5 tabular-nums">
            -{formatMoney(totals.spending, currency)}
          </p>
        </div>
        <div className="px-6 py-3.5">
          <p className="text-[11px] font-medium text-[#64748B]">
            Net Cashflow ({currency})
          </p>
          <p
            className={`text-lg font-display font-bold mt-0.5 tabular-nums ${
              totals.net >= 0 ? 'text-blue-700' : 'text-amber-700'
            }`}
          >
            {totals.net >= 0 ? '+' : ''}
            {formatMoney(totals.net, currency)}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="p-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Monthly Incoming vs Spending Trend */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Monthly Trend ({currency})
            </h3>
            <div className="flex items-center gap-4 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]" />
                Incoming
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F2744]" />
                Spending
              </span>
            </div>
          </div>

          <div className="relative h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  tickFormatter={(v) => formatAxisTick(Number(v), currency)}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: '#EFF6FF' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#0F172A',
                    boxShadow: '0 4px 12px rgba(15, 39, 68, 0.08)',
                  }}
                  formatter={(value, name) => [
                    formatMoney(Number(value ?? 0), currency),
                    name === 'incoming' ? 'Incoming' : 'Spending',
                  ]}
                />
                <Bar
                  dataKey="incoming"
                  name="incoming"
                  fill="#1D4ED8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  dataKey="spending"
                  name="spending"
                  fill="#0F2744"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </ResponsiveContainer>

            {!hasAnyMonthlyActivity && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
                <div className="bg-white/95 border border-[#DCE5F0] rounded-xl px-4 py-3 text-center max-w-xs">
                  <p className="text-xs font-semibold text-[#0F2744]">
                    No completed {currency} activity yet
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Monthly bars update automatically as real {currency} QR payments complete.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Category Breakdown Donut */}
        <div className="xl:col-span-5 space-y-3 xl:border-l xl:border-[#E2E8F0] xl:pl-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569] inline-flex items-center gap-1.5">
              <PieChartIcon className="w-3.5 h-3.5 text-blue-700" />
              By Category
            </h3>
            <div className="flex items-center gap-1 p-0.5 bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg">
              {(['sent', 'received'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setCategoryFlow(dir)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    categoryFlow === dir
                      ? 'bg-white text-[#0F2744] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {dir === 'sent' ? 'Spending' : 'Incoming'}
                </button>
              ))}
            </div>
          </div>

          {categoryData.length === 0 ? (
            <div className="h-[260px] rounded-xl border border-dashed border-[#CBD8E8] bg-[#F8FAFC] flex flex-col items-center justify-center px-6 text-center">
              <PieChartIcon className="w-6 h-6 text-[#94A3B8] mb-2" />
              <p className="text-xs font-semibold text-[#0F2744]">
                No {categoryFlow === 'sent' ? 'spending' : 'incoming'} {currency} records
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">
                Category shares appear once completed transactions exist in {currency}.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.qrType} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DCE5F0',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#0F172A',
                      }}
                      formatter={(value) => formatMoney(Number(value ?? 0), currency)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {categoryData.map((slice) => (
                  <div
                    key={slice.qrType}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0 text-[#0F172A]">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate font-medium">{slice.name}</span>
                      <span className="text-[#64748B] shrink-0">({slice.count})</span>
                    </span>
                    <span className="font-mono text-[#0F2744] font-semibold tabular-nums shrink-0">
                      {formatMoney(slice.amount, currency)}
                      <span className="text-[#64748B] font-sans font-normal ml-1.5">
                        {slice.percent}%
                      </span>
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Total {categoryFlow === 'sent' ? 'Spending' : 'Incoming'}</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {formatMoney(categoryTotal, currency)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

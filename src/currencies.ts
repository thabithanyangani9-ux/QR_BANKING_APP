import type { CurrencyCode, PaymentLimits } from './types';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  shortLabel: string;
  bankTransferFee: number;
  defaultPerTxLimit: number;
  defaultDailyLimit: number;
}

export const SUPPORTED_CURRENCIES: CurrencyCode[] = [
  'USD',
  'ZWG',
  'ZAR',
  'GBP',
  'EUR',
  'BWP',
  'ZMW',
  'MWK',
];

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    shortLabel: 'USD — US Dollar',
    bankTransferFee: 0.5,
    defaultPerTxLimit: 1000,
    defaultDailyLimit: 3500,
  },
  ZWG: {
    code: 'ZWG',
    name: 'Zimbabwe Gold',
    symbol: 'ZWG ',
    shortLabel: 'ZWG — Zimbabwe Gold',
    bankTransferFee: 12,
    defaultPerTxLimit: 25000,
    defaultDailyLimit: 85000,
  },
  ZAR: {
    code: 'ZAR',
    name: 'South African Rand',
    symbol: 'R',
    shortLabel: 'ZAR — South African Rand',
    bankTransferFee: 9,
    defaultPerTxLimit: 18500,
    defaultDailyLimit: 65000,
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    shortLabel: 'GBP — British Pound',
    bankTransferFee: 0.45,
    defaultPerTxLimit: 800,
    defaultDailyLimit: 2800,
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    shortLabel: 'EUR — Euro',
    bankTransferFee: 0.5,
    defaultPerTxLimit: 900,
    defaultDailyLimit: 3200,
  },
  BWP: {
    code: 'BWP',
    name: 'Botswana Pula',
    symbol: 'P',
    shortLabel: 'BWP — Botswana Pula',
    bankTransferFee: 7,
    defaultPerTxLimit: 13500,
    defaultDailyLimit: 48000,
  },
  ZMW: {
    code: 'ZMW',
    name: 'Zambian Kwacha',
    symbol: 'ZK',
    shortLabel: 'ZMW — Zambian Kwacha',
    bankTransferFee: 14,
    defaultPerTxLimit: 26000,
    defaultDailyLimit: 90000,
  },
  MWK: {
    code: 'MWK',
    name: 'Malawian Kwacha',
    symbol: 'MK',
    shortLabel: 'MWK — Malawian Kwacha',
    bankTransferFee: 850,
    defaultPerTxLimit: 1750000,
    defaultDailyLimit: 6000000,
  },
};

export function isSupportedCurrency(value: unknown): value is CurrencyCode {
  return (
    typeof value === 'string' &&
    SUPPORTED_CURRENCIES.includes(value as CurrencyCode)
  );
}

export function getCurrencyFee(currency: CurrencyCode): number {
  return CURRENCY_META[currency]?.bankTransferFee ?? 0.5;
}

export function getEffectiveLimits(
  currency: CurrencyCode,
  limits: PaymentLimits,
): { perTransaction: number; daily: number } {
  if (currency === 'USD') {
    return { perTransaction: limits.perTransactionUSD, daily: limits.dailyUSD };
  }
  if (currency === 'ZWG') {
    return { perTransaction: limits.perTransactionZWG, daily: limits.dailyZWG };
  }
  const meta = CURRENCY_META[currency];
  return {
    perTransaction: meta.defaultPerTxLimit,
    daily: meta.defaultDailyLimit,
  };
}

export function createEmptyCurrencyTotals(): Record<CurrencyCode, number> {
  return {
    USD: 0,
    ZWG: 0,
    ZAR: 0,
    GBP: 0,
    EUR: 0,
    BWP: 0,
    ZMW: 0,
    MWK: 0,
  };
}

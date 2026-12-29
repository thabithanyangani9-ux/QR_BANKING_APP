import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ScanLine,
  QrCode,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  ShieldCheck,
  Wallet,
  Bell,
  Settings,
  Bot,
  LogOut,
  Plus,
  Search,
  Lock,
  CheckCheck,
  CreditCard,
  Landmark,
  MessageSquare,
  Store,
  Mic,
  MicOff,
  FileDown,
  Award,
  HeartPulse,
} from 'lucide-react';
import { apiRequest, clearSessionToken } from './api';
import { signOutGoogle } from './firebaseAuth';
import {
  isSpeechRecognitionSupported,
  parseVoiceCommand,
  speakText,
  startVoiceCapture,
} from './voice';
import { downloadAccountStatementPdf } from './statementPdf';
import { OnboardingFlow } from './components/OnboardingFlow';
import { QrScannerPanel } from './components/QrScannerPanel';
import { QrGeneratorPanel } from './components/QrGeneratorPanel';
import { BankCardPanel } from './components/BankCardPanel';
import { SendMoneyModal } from './components/SendMoneyModal';
import { ReceiptDrawer } from './components/ReceiptDrawer';
import { HarmzyAssistant, type HarmzyTab } from './components/HarmzyAssistant';
import { VaultPanel } from './components/VaultPanel';
import { PaymentMethodsPanel } from './components/PaymentMethodsPanel';
import { VaultChatsPanel } from './components/VaultChatsPanel';
import { MerchantIntegrationPanel } from './components/MerchantIntegrationPanel';
import { CashflowBreakdownChart } from './components/CashflowBreakdownChart';
import { FounderCertificatePanel } from './components/FounderCertificatePanel';
import { MedicalAidPanel } from './components/MedicalAidPanel';
import {
  LANGUAGE_OPTIONS,
  formatMoney,
  formatRelativeTime,
  getTranslations,
} from './i18n';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCIES,
  createEmptyCurrencyTotals,
} from './currencies';
import type {
  AccountType,
  CurrencyCode,
  DirectoryRecipient,
  ResolvedQrPreview,
  SupportedLanguage,
  TransactionRecord,
  UserSessionPayload,
} from './types';

type ActiveSection =
  | 'dashboard'
  | 'scan'
  | 'receive'
  | 'cards'
  | 'bank_details'
  | 'merchant'
  | 'chats'
  | 'transactions'
  | 'vault'
  | 'accounts'
  | 'notifications'
  | 'harmzy'
  | 'settings'
  | 'founder'
  | 'medical_aid';

export default function App() {
  const [user, setUser] = useState<UserSessionPayload | null>(null);
  const [section, setSection] = useState<ActiveSection>('dashboard');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [harmzyTab, setHarmzyTab] = useState<HarmzyTab>('chat');
  const [harmzyQueuedPrompt, setHarmzyQueuedPrompt] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const [stopGlobalVoice, setStopGlobalVoice] = useState<(() => void) | null>(null);
  const [directory, setDirectory] = useState<DirectoryRecipient[]>([]);
  const [avatarBroken, setAvatarBroken] = useState(false);

  // Payment & Receipt overlays
  const [payingPreview, setPayingPreview] = useState<ResolvedQrPreview | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<TransactionRecord | null>(null);

  // Transactions filters
  const [txSearch, setTxSearch] = useState('');
  const [txCurrency, setTxCurrency] = useState<'ALL' | CurrencyCode>('ALL');
  const [txDirection, setTxDirection] = useState<'ALL' | 'sent' | 'received'>('ALL');

  // New Account form
  const [newAccLabel, setNewAccLabel] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('business');
  const [newAccCurrency, setNewAccCurrency] = useState<CurrencyCode>('USD');
  const [accMessage, setAccMessage] = useState('');

  // Settings limits form
  const [limitPerTxUsd, setLimitPerTxUsd] = useState('1000');
  const [limitDailyUsd, setLimitDailyUsd] = useState('3500');
  const [limitPerTxZwg, setLimitPerTxZwg] = useState('25000');
  const [limitDailyZwg, setLimitDailyZwg] = useState('85000');
  const [settingsSaved, setSettingsSaved] = useState('');

  useEffect(() => {
    void apiRequest<{ recipients: DirectoryRecipient[] }>('/api/directory')
      .then((res) => setDirectory(res.recipients))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setLimitPerTxUsd(String(user.limits.perTransactionUSD));
      setLimitDailyUsd(String(user.limits.dailyUSD));
      setLimitPerTxZwg(String(user.limits.perTransactionZWG));
      setLimitDailyZwg(String(user.limits.dailyZWG));
      setAvatarBroken(false);
    }
  }, [user]);

  const t = getTranslations(user?.language || 'en');

  const unreadCount = useMemo(
    () => (user ? user.notifications.filter((n) => !n.read).length : 0),
    [user],
  );

  const pendingScanCount = useMemo(
    () => (user ? user.pendingQrScans.filter((s) => s.status === 'pending').length : 0),
    [user],
  );

  const totals = useMemo(() => {
    const empty = createEmptyCurrencyTotals();
    if (!user) return empty;
    return user.accounts.reduce((acc, a) => {
      acc[a.currency] = (acc[a.currency] || 0) + a.balance;
      return acc;
    }, empty);
  }, [user]);

  const filteredTransactions = useMemo(() => {
    if (!user) return [];
    const q = txSearch.trim().toLowerCase();
    return user.transactions.filter((tx) => {
      if (txCurrency !== 'ALL' && tx.currency !== txCurrency) return false;
      if (txDirection !== 'ALL' && tx.direction !== txDirection) return false;
      if (
        q &&
        !`${tx.counterpartyName} ${tx.reference} ${tx.note} ${tx.accountLabel}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [user, txSearch, txCurrency, txDirection]);

  const cashflowSeries = useMemo(() => {
    if (!user) return { receivedUsd: 0, sentUsd: 0, receivedZwg: 0, sentZwg: 0 };
    const receivedUsd = user.transactions
      .filter((tx) => tx.direction === 'received' && tx.currency === 'USD' && tx.status === 'completed')
      .reduce((s, tx) => s + tx.amount, 0);
    const sentUsd = user.transactions
      .filter((tx) => tx.direction === 'sent' && tx.currency === 'USD' && tx.status === 'completed')
      .reduce((s, tx) => s + tx.amount, 0);
    const receivedZwg = user.transactions
      .filter((tx) => tx.direction === 'received' && tx.currency === 'ZWG' && tx.status === 'completed')
      .reduce((s, tx) => s + tx.amount, 0);
    const sentZwg = user.transactions
      .filter((tx) => tx.direction === 'sent' && tx.currency === 'ZWG' && tx.status === 'completed')
      .reduce((s, tx) => s + tx.amount, 0);
    return { receivedUsd, sentUsd, receivedZwg, sentZwg };
  }, [user]);

  if (!user) {
    return (
      <OnboardingFlow
        onAuthenticated={(u) => {
          setUser(u);
          setSection('dashboard');
        }}
      />
    );
  }

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on sign out
    }
    clearSessionToken();
    await signOutGoogle();
    setUser(null);
  };

  const handleLanguageChange = async (lang: SupportedLanguage) => {
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/vault/settings', {
        method: 'PATCH',
        body: JSON.stringify({ language: lang }),
      });
      setUser(res.user);
      setSettingsSaved('Language updated.');
      setTimeout(() => setSettingsSaved(''), 2000);
    } catch {
      // handled silently
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/vault/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          limits: {
            perTransactionUSD: Number(limitPerTxUsd),
            dailyUSD: Number(limitDailyUsd),
            perTransactionZWG: Number(limitPerTxZwg),
            dailyZWG: Number(limitDailyZwg),
          },
        }),
      });
      setUser(res.user);
      setSettingsSaved('Payment limits saved.');
      setTimeout(() => setSettingsSaved(''), 2500);
    } catch {
      setSettingsSaved('Could not save limits.');
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccMessage('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          label: newAccLabel.trim(),
          accountType: newAccType,
          currency: newAccCurrency,
        }),
      });
      setUser(res.user);
      setNewAccLabel('');
      setAccMessage('New account opened successfully.');
    } catch (err) {
      setAccMessage(err instanceof Error ? err.message : 'Unable to open account.');
    }
  };

  const handleMarkRead = async () => {
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        '/api/notifications/read',
        { method: 'POST' },
      );
      setUser(res.user);
    } catch {
      // ignore
    }
  };

  const handleGlobalVoiceToggle = () => {
    if (voiceListening) {
      stopGlobalVoice?.();
      setStopGlobalVoice(null);
      setVoiceListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceFeedback('Voice recognition is not supported in this browser. Try Chrome, Edge, or Safari.');
      setTimeout(() => setVoiceFeedback(''), 4000);
      return;
    }
    setVoiceListening(true);
    setVoiceFeedback('Listening for voice command (e.g. "check balance", "locate payment", "open vault")…');
    const stopper = startVoiceCapture(user.language, {
      onTranscript: (transcript) => {
        const intent = parseVoiceCommand(transcript);
        if (intent.kind === 'read_balance') {
          const msg = `Your available balances are ${formatMoney(totals.USD, 'USD')} and ${formatMoney(totals.ZWG, 'ZWG')}.`;
          setVoiceFeedback(msg);
          speakText(msg, user.language);
        } else if (intent.kind === 'navigate') {
          setSection(intent.section);
          if (intent.harmzyTab) setHarmzyTab(intent.harmzyTab);
          setVoiceFeedback(intent.spoken);
          speakText(intent.spoken, user.language);
        } else {
          setHarmzyTab('chat');
          setHarmzyQueuedPrompt(intent.prompt);
          setSection('harmzy');
          setVoiceFeedback(`Asking Harmzy AI: "${intent.prompt}"`);
        }
        setTimeout(() => setVoiceFeedback(''), 5500);
      },
      onError: (msg) => {
        setVoiceFeedback(msg);
        setTimeout(() => setVoiceFeedback(''), 4000);
      },
      onEnd: () => {
        setVoiceListening(false);
        setStopGlobalVoice(null);
      },
    });
    setStopGlobalVoice(() => stopper);
  };

  const navItems: { id: ActiveSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'scan', label: t.scanQr, icon: ScanLine },
    { id: 'receive', label: t.generateQr, icon: QrCode },
    { id: 'cards', label: t.bankCard, icon: CreditCard },
    { id: 'bank_details', label: t.bankDetails, icon: Landmark },
    { id: 'merchant', label: t.merchantIntegration, icon: Store },
    { id: 'chats', label: t.vaultChats, icon: MessageSquare },
    { id: 'transactions', label: t.transactions, icon: History },
    { id: 'vault', label: t.vault, icon: ShieldCheck },
    { id: 'accounts', label: t.accounts, icon: Wallet },
    { id: 'harmzy', label: t.harmzyAi, icon: Bot },
    { id: 'medical_aid', label: 'Medical Aid', icon: HeartPulse },
    { id: 'founder', label: 'Creator & Founder', icon: Award },
    { id: 'notifications', label: t.notifications, icon: Bell },
    { id: 'settings', label: t.settings, icon: Settings },
  ];

  const sectionTitle =
    navItems.find((n) => n.id === section)?.label || t.dashboard;

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#0F172A] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 bg-white border-r border-[#DCE5F0] sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-[#DCE5F0] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0F2744] to-blue-700 flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="font-display text-base font-bold tracking-tight text-[#0F2744] truncate">
              HM QR Banking
            </p>
            <p className="text-[10px] font-medium text-[#64748B] truncate">
              Made by Harmony Mugadza
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="text-xs font-mono text-blue-700 tabular-nums">
                    {unreadCount}
                  </span>
                )}
                {item.id === 'chats' && pendingScanCount > 0 && (
                  <span className="text-xs font-mono text-amber-800 tabular-nums">
                    {pendingScanCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#DCE5F0] space-y-3">
          <div className="flex items-center gap-3">
            {!avatarBroken &&
            user.profilePhoto &&
            (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(user.profilePhoto) ||
              /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com\/[^\s"'<>]+$/i.test(
                user.profilePhoto,
              )) ? (
              <img
                src={user.profilePhoto}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
                className="w-9 h-9 rounded-full object-cover border border-blue-300 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-xs font-semibold text-blue-800 shrink-0">
                {user.fullName
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0] || '')
                  .join('')
                  .toUpperCase() || 'QR'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#0F172A] truncate">{user.fullName}</p>
              <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Bar (Clean Single-Row Contract) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DCE5F0] px-5 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-[#0F2744] whitespace-nowrap">
              HM QR Banking
            </span>
            <span className="hidden lg:inline text-sm text-[#64748B]">Workspace /</span>
            <h1 className="text-sm lg:text-base font-display font-semibold text-[#0F172A] truncate">
              {sectionTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGlobalVoiceToggle}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                voiceListening
                  ? 'bg-red-600 border-red-600 text-white animate-pulse'
                  : 'bg-[#F8FAFC] hover:bg-blue-50 border-[#CBD8E8] text-blue-700'
              }`}
              title="Voice banking commands"
              aria-label={voiceListening ? 'Stop voice command' : 'Start voice command'}
            >
              {voiceListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{voiceListening ? 'Listening' : 'Voice'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('receive')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-blue-700" />
              {t.receiveMoney}
            </button>
            <button
              type="button"
              onClick={() => setSection('scan')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              {t.scanQr}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 w-full max-w-[1240px] mx-auto px-5 lg:px-8 py-6 lg:py-8 space-y-8">
          {voiceFeedback && (
            <div className="flex items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-blue-900">
              <span className="flex items-center gap-2">
                <Mic className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                {voiceFeedback}
              </span>
              <button
                type="button"
                onClick={() => setVoiceFeedback('')}
                className="text-blue-700 font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          {user.vaultLocked && section !== 'vault' && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 text-xs text-amber-900">
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600" />
                {user.emergencyLocked
                  ? 'Emergency vault lock is active. Payments are suspended until recovery.'
                  : 'Your Banking Vault is locked. Unlock it to send payments or generate QR codes.'}
              </span>
              <button
                type="button"
                onClick={() => setSection('vault')}
                className="font-medium text-amber-800 underline cursor-pointer whitespace-nowrap"
              >
                Open Vault
              </button>
            </div>
          )}

          {!user.hasPaymentMethod && section !== 'bank_details' && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-blue-200 rounded-xl px-4 py-3 text-xs text-[#0F172A]">
              <span className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-blue-700 shrink-0" />
                Add your full bank details or a real payment method to enable sending and receiving QR transactions.
              </span>
              <button
                type="button"
                onClick={() => setSection('bank_details')}
                className="font-semibold text-blue-700 hover:text-blue-800 underline cursor-pointer whitespace-nowrap"
              >
                Add Bank Details
              </button>
            </div>
          )}

          {/* DASHBOARD OVERVIEW */}
          {section === 'dashboard' && (
            <div className="space-y-8">
              {/* Primary Balances + Quick Actions */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-7 bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col justify-between gap-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#475569]">{t.totalBalance}</p>
                      <p className="text-4xl font-display font-bold text-[#0F172A] mt-1 tabular-nums">
                        {formatMoney(totals.USD, 'USD')}
                      </p>
                      <p className="text-sm text-[#475569] mt-1.5 font-mono tabular-nums">
                        {formatMoney(totals.ZWG, 'ZWG')}
                        {SUPPORTED_CURRENCIES.filter((c) => c !== 'USD' && c !== 'ZWG' && totals[c] > 0).map(
                          (c) => (
                            <span key={c} className="ml-2 text-[#0F2744]">
                              · {formatMoney(totals[c], c)}
                            </span>
                          ),
                        )}
                        <span className="text-[#64748B] font-sans ml-2">
                          · {user.accounts.length} active accounts
                        </span>
                      </p>
                    </div>
                    <span className="text-xs text-[#64748B] whitespace-nowrap">
                      {user.kycStatus}
                    </span>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSection('scan')}
                      className="flex flex-col items-start gap-2 p-3.5 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-xl transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="w-4 h-4 text-blue-700" />
                      <span className="text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {t.sendMoney}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('receive')}
                      className="flex flex-col items-start gap-2 p-3.5 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-xl transition-colors cursor-pointer"
                    >
                      <ArrowDownLeft className="w-4 h-4 text-blue-700" />
                      <span className="text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {t.receiveMoney}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('vault')}
                      className="flex flex-col items-start gap-2 p-3.5 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-xl transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-blue-700" />
                      <span className="text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {t.vault}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('cards')}
                      className="flex flex-col items-start gap-2 p-3.5 bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-xl transition-colors cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 text-blue-700" />
                      <span className="text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {t.bankCard}
                      </span>
                    </button>
                  </div>

                  {/* Cashflow summary strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[#E2E8F0] text-xs">
                    <div>
                      <p className="text-[#64748B]">USD Received</p>
                      <p className="text-blue-700 font-semibold mt-0.5 tabular-nums">
                        +{formatMoney(cashflowSeries.receivedUsd, 'USD')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">USD Sent</p>
                      <p className="text-[#0F172A] font-semibold mt-0.5 tabular-nums">
                        -{formatMoney(cashflowSeries.sentUsd, 'USD')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Daily USD Limit</p>
                      <p className="text-[#475569] font-medium mt-0.5 tabular-nums">
                        {formatMoney(user.limits.dailyUSD, 'USD')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">Blocked QRs</p>
                      <p className="text-[#475569] font-medium mt-0.5 tabular-nums">
                        {user.blockedQrs.length}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Embedded Harmzy AI Assistant directly on Dashboard */}
                <div className="xl:col-span-5">
                  <HarmzyAssistant
                    user={user}
                    compact
                    onExpand={() => setSection('harmzy')}
                  />
                </div>
              </div>

              {/* Monthly Spending & Incoming Cashflow Breakdown (Recharts) */}
              <CashflowBreakdownChart transactions={user.transactions} />

              {/* Recent Transactions */}
              <div className="bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DCE5F0] flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-display font-semibold text-[#0F172A]">
                    {t.recentActivity}
                  </h2>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => downloadAccountStatementPdf(user)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Download PDF Statement
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('transactions')}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                    >
                      {t.viewAll}
                    </button>
                  </div>
                </div>

                {user.transactions.length === 0 ? (
                  <div className="px-6 py-10 text-center space-y-3">
                    <p className="text-sm text-[#475569]">{t.noTransactions}</p>
                    <button
                      type="button"
                      onClick={() => setSection('scan')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg cursor-pointer"
                    >
                      {t.scanQr}
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-left text-xs text-[#64748B]">
                          <th className="py-3 px-6 font-medium">Counterparty</th>
                          <th className="py-3 px-6 font-medium">Account</th>
                          <th className="py-3 px-6 font-medium">Status</th>
                          <th className="py-3 px-6 font-medium text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {user.transactions.slice(0, 5).map((tx) => (
                          <tr
                            key={tx.id}
                            onClick={() => setActiveReceipt(tx)}
                            className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 px-6">
                              <p className="font-medium text-[#0F172A]">{tx.counterpartyName}</p>
                              <p className="text-xs text-[#64748B]">
                                {tx.qrType.replace('_', ' ')} · {formatRelativeTime(tx.createdAt)}
                              </p>
                            </td>
                            <td className="py-3.5 px-6 text-[#475569] text-xs">{tx.accountLabel}</td>
                            <td className="py-3.5 px-6 text-xs">
                              <span
                                className={
                                  tx.status === 'completed' ? 'text-blue-700' : 'text-amber-600'
                                }
                              >
                                {tx.status === 'completed' ? 'Completed' : 'Failed'}
                              </span>
                            </td>
                            <td
                              className={`py-3.5 px-6 text-right font-mono font-medium tabular-nums ${
                                tx.direction === 'received' ? 'text-blue-700' : 'text-[#0F172A]'
                              }`}
                            >
                              {tx.direction === 'received' ? '+' : '-'}
                              {formatMoney(tx.amount, tx.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#64748B]">{t.sandboxBanner}</p>
            </div>
          )}

          {/* SCAN TO PAY / SEND MONEY */}
          {section === 'scan' && (
            <QrScannerPanel
              directory={directory}
              user={user}
              onUserUpdated={setUser}
              onProceedToPay={(preview) => setPayingPreview(preview)}
              onSavedToChat={(chatId, updatedUser) => {
                setUser(updatedUser);
                setActiveChatId(chatId);
                setSection('chats');
              }}
            />
          )}

          {/* RECEIVE MONEY & GENERATE QR */}
          {section === 'receive' && (
            <QrGeneratorPanel user={user} onUserUpdated={setUser} />
          )}

          {/* TRANSACTION HISTORY */}
          {section === 'transactions' && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="w-full bg-white border border-[#DCE5F0] rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter transactions by currency"
                    value={txCurrency}
                    onChange={(e) => setTxCurrency(e.target.value as 'ALL' | CurrencyCode)}
                    className="px-3 py-2 text-xs font-medium bg-white border border-[#DCE5F0] rounded-lg text-[#0F172A] cursor-pointer"
                  >
                    <option value="ALL">All Currencies</option>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {CURRENCY_META[c].shortLabel}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE5F0] rounded-lg">
                    {(['ALL', 'sent', 'received'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setTxDirection(d)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                          txDirection === d ? 'bg-[#EFF6FF] text-[#0F172A]' : 'text-[#64748B]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      downloadAccountStatementPdf(user, {
                        transactions: filteredTransactions,
                        currencyFilter: txCurrency,
                        directionFilter: txDirection,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Download PDF Statement
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#DCE5F0] text-left text-xs text-[#64748B]">
                        <th className="py-3 px-6 font-medium">Reference</th>
                        <th className="py-3 px-6 font-medium">Counterparty</th>
                        <th className="py-3 px-6 font-medium">QR Type</th>
                        <th className="py-3 px-6 font-medium">Status</th>
                        <th className="py-3 px-6 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 px-6 text-center text-sm text-[#64748B]">
                            No transactions match your current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredTransactions.map((tx) => (
                          <tr
                            key={tx.id}
                            onClick={() => setActiveReceipt(tx)}
                            className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <td className="py-3.5 px-6 font-mono text-xs text-[#475569] tabular-nums">
                              {tx.reference}
                            </td>
                            <td className="py-3.5 px-6">
                              <p className="font-medium text-[#0F172A]">{tx.counterpartyName}</p>
                              <p className="text-xs text-[#64748B]">{tx.note || tx.accountLabel}</p>
                            </td>
                            <td className="py-3.5 px-6 text-xs text-[#475569] capitalize">
                              {tx.qrType.replace('_', ' ')}
                            </td>
                            <td className="py-3.5 px-6 text-xs">
                              <span
                                className={
                                  tx.status === 'completed' ? 'text-blue-700' : 'text-amber-600'
                                }
                              >
                                {tx.status}
                              </span>
                            </td>
                            <td
                              className={`py-3.5 px-6 text-right font-mono font-medium tabular-nums ${
                                tx.direction === 'received' ? 'text-blue-700' : 'text-[#0F172A]'
                              }`}
                            >
                              {tx.direction === 'received' ? '+' : '-'}
                              {formatMoney(tx.amount, tx.currency)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* BANK CARD STUDIO */}
          {section === 'cards' && (
            <BankCardPanel user={user} onUserUpdated={setUser} />
          )}

          {/* FULL BANK DETAILS & PAYMENT METHODS */}
          {section === 'bank_details' && (
            <PaymentMethodsPanel
              user={user}
              onUserUpdated={setUser}
              onOpenVault={() => setSection('vault')}
            />
          )}

          {/* MERCHANT ADVANCED INTEGRATION */}
          {section === 'merchant' && (
            <MerchantIntegrationPanel
              user={user}
              onUserUpdated={setUser}
              onOpenBankDetails={() => setSection('bank_details')}
              onOpenVault={() => setSection('vault')}
            />
          )}

          {/* VAULT CHATS & INCOMING QR SCANS */}
          {section === 'chats' && (
            <VaultChatsPanel
              user={user}
              onUserUpdated={setUser}
              initialChatId={activeChatId}
              onOpenVault={() => setSection('vault')}
              onOpenBankDetails={() => setSection('bank_details')}
              onProceedToPay={(preview) => setPayingPreview(preview)}
            />
          )}

          {/* BANKING VAULT */}
          {section === 'vault' && (
            <VaultPanel
              user={user}
              onUserUpdated={setUser}
              onOpenBankDetails={() => setSection('bank_details')}
              onOpenChats={(chatId) => {
                if (chatId) setActiveChatId(chatId);
                setSection('chats');
              }}
            />
          )}

          {/* BANK ACCOUNTS */}
          {section === 'accounts' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {user.accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col justify-between gap-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                          {acc.accountType === 'google_pay' ? (
                            <span className="inline-flex items-center font-bold text-[#0F2744] bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 text-[10px] tracking-tight">
                              G Pay
                            </span>
                          ) : (
                            <span className="capitalize">{acc.accountType}</span>
                          )}
                          <span>· {acc.currency}</span>
                        </p>
                        <h3 className="text-base font-display font-semibold text-[#0F172A] mt-0.5">
                          {acc.label}
                        </h3>
                      </div>
                      <span className="font-mono text-xs text-[#475569] tabular-nums">
                        {acc.accountNumberMasked}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-2xl font-display font-bold text-[#0F172A] tabular-nums">
                          {formatMoney(acc.balance, acc.currency)}
                        </p>
                        <p className="text-xs text-[#64748B] mt-1">{acc.bankPartner}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadAccountStatementPdf(user, { account: acc })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        PDF Statement
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreateAccount}
                className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4 max-w-2xl"
              >
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-700" />
                  <h3 className="text-base font-display font-semibold text-[#0F172A]">
                    {t.createAccount}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newAccLabel}
                    onChange={(e) => setNewAccLabel(e.target.value)}
                    placeholder="Account name"
                    className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A]"
                  />
                  <select
                    value={newAccType}
                    onChange={(e) => {
                      const next = e.target.value as AccountType;
                      setNewAccType(next);
                      if (next === 'google_pay' && !newAccLabel.trim()) {
                        setNewAccLabel('Google Pay Wallet');
                      }
                    }}
                    className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
                  >
                    <option value="personal">Personal</option>
                    <option value="business">Business</option>
                    <option value="merchant">Merchant</option>
                    <option value="google_pay">Google Pay</option>
                  </select>
                  <select
                    value={newAccCurrency}
                    onChange={(e) => setNewAccCurrency(e.target.value as CurrencyCode)}
                    className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
                  >
                    {SUPPORTED_CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {CURRENCY_META[code].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                {accMessage && <p className="text-xs text-blue-700">{accMessage}</p>}
                <button
                  type="submit"
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Open Account
                </button>
              </form>
            </div>
          )}

          {/* HARMZY AI FULL VIEW */}
          {section === 'harmzy' && (
            <HarmzyAssistant
              user={user}
              initialTab={harmzyTab}
              queuedPrompt={harmzyQueuedPrompt}
              onQueuedPromptConsumed={() => setHarmzyQueuedPrompt(null)}
              onNavigate={(target) => setSection(target)}
            />
          )}

          {/* NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[#475569]">
                  {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
                </p>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="bg-white border border-[#DCE5F0] rounded-2xl divide-y divide-slate-200">
                {user.notifications.map((n) => {
                  const isChatLink = n.type === 'qr_scan' || n.type === 'chat';
                  return (
                    <div
                      key={n.id}
                      onClick={
                        isChatLink
                          ? () => {
                              if (n.type === 'chat' && n.reference) {
                                setActiveChatId(n.reference);
                              }
                              setSection('chats');
                            }
                          : undefined
                      }
                      className={`px-6 py-4 flex items-start justify-between gap-4 ${
                        n.read ? 'opacity-70' : ''
                      } ${isChatLink ? 'hover:bg-[#F8FAFC] cursor-pointer transition-colors' : ''}`}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-[#0F172A]">{n.title}</p>
                        <p className="text-xs text-[#475569]">{n.message}</p>
                        {isChatLink && (
                          <p className="text-[11px] font-medium text-blue-700">
                            {n.type === 'qr_scan'
                              ? 'Review scan in Vault Chats →'
                              : 'Open Vault Chat →'}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B] shrink-0 tabular-nums">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {section === 'medical_aid' && <MedicalAidPanel user={user} onUserUpdated={setUser} />}

          {section === 'founder' && <FounderCertificatePanel user={user} />}

          {section === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-display font-semibold text-[#0F172A]">
                  App Language
                </h2>
                <p className="text-xs text-[#475569]">
                  Updates dashboard labels and the language Harmzy AI responds in.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => void handleLanguageChange(opt.code)}
                      className={`text-left p-3 rounded-lg border cursor-pointer transition-colors ${
                        user.language === opt.code
                          ? 'bg-blue-50 border-blue-600 text-[#0F172A]'
                          : 'bg-[#F4F7FB] border-[#DCE5F0] text-[#475569] hover:border-[#BFDBFE]'
                      }`}
                    >
                      <p className="text-sm font-medium text-[#0F172A]">{opt.name}</p>
                      <p className="text-xs text-[#64748B]">{opt.nativeName}</p>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveLimits}
                className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4"
              >
                <h2 className="text-base font-display font-semibold text-[#0F172A]">
                  Payment Limits & Fraud Protection
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1 text-xs text-[#475569]">
                    Per-transaction (USD)
                    <input
                      type="number"
                      min="10"
                      value={limitPerTxUsd}
                      onChange={(e) => setLimitPerTxUsd(e.target.value)}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-sm text-[#0F172A] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[#475569]">
                    Daily limit (USD)
                    <input
                      type="number"
                      min="10"
                      value={limitDailyUsd}
                      onChange={(e) => setLimitDailyUsd(e.target.value)}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-sm text-[#0F172A] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[#475569]">
                    Per-transaction (ZWG)
                    <input
                      type="number"
                      min="100"
                      value={limitPerTxZwg}
                      onChange={(e) => setLimitPerTxZwg(e.target.value)}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-sm text-[#0F172A] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-[#475569]">
                    Daily limit (ZWG)
                    <input
                      type="number"
                      min="100"
                      value={limitDailyZwg}
                      onChange={(e) => setLimitDailyZwg(e.target.value)}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-sm text-[#0F172A] tabular-nums"
                    />
                  </label>
                </div>

                {settingsSaved && <p className="text-xs text-blue-700">{settingsSaved}</p>}

                <button
                  type="submit"
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Save Limits
                </button>

                <p className="text-xs text-[#64748B] pt-3 border-t border-[#E2E8F0] leading-relaxed">
                  {t.sandboxBanner}
                </p>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (compact <= 15% viewport height) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DCE5F0] grid grid-cols-5 px-2 py-1.5">
        {[
          { id: 'dashboard' as ActiveSection, label: 'Home', icon: LayoutDashboard },
          { id: 'scan' as ActiveSection, label: 'Scan', icon: ScanLine },
          { id: 'cards' as ActiveSection, label: 'Card', icon: CreditCard },
          { id: 'harmzy' as ActiveSection, label: 'Harmzy', icon: Bot },
          { id: 'vault' as ActiveSection, label: 'Vault', icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium cursor-pointer ${
                active ? 'text-blue-700' : 'text-[#64748B]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <SendMoneyModal
        preview={payingPreview}
        user={user}
        onClose={() => setPayingPreview(null)}
        onUserUpdated={setUser}
        onOpenBankDetails={() => setSection('bank_details')}
        onSuccess={(updatedUser, tx) => {
          setUser(updatedUser);
          setPayingPreview(null);
          setActiveReceipt(tx);
        }}
      />

      <ReceiptDrawer
        transaction={activeReceipt}
        accountHolderName={user.fullName}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}

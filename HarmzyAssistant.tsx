import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Bot,
  AlertTriangle,
  Maximize2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  TrendingUp,
  ShieldAlert,
  Search,
  BookOpen,
  Headphones,
  MessageSquare,
  Hand,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { HarmzyMessage, UserSessionPayload } from '../types';
import { formatMoney, formatRelativeTime, getTranslations } from '../i18n';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  startVoiceCapture,
  stopSpeaking,
} from '../voice';
import { HarmzyAvatar } from './HarmzyAvatar';
import { AiFraudProtectionCard } from './AiFraudProtectionCard';
import { SignLanguageStudio } from './SignLanguageStudio';

export type HarmzyTab = 'chat' | 'sign_language' | 'insights' | 'alerts' | 'locate' | 'support';

interface HarmzyAssistantProps {
  user: UserSessionPayload;
  compact?: boolean;
  onExpand?: () => void;
  initialTab?: HarmzyTab;
  queuedPrompt?: string | null;
  onQueuedPromptConsumed?: () => void;
  onNavigate?: (
    section:
      | 'scan'
      | 'receive'
      | 'vault'
      | 'bank_details'
      | 'merchant'
      | 'chats'
      | 'transactions',
  ) => void;
}

const SUGGESTED_PROMPTS = [
  'Explain my recent transactions',
  'Give me a spending analysis',
  'Recommend a monthly budget',
  'Check suspicious alerts',
  'Help me locate a missing payment',
  'Teach me QR payment safety',
  'I need customer support',
];

const EDUCATION_TOPICS = [
  {
    title: 'Zero-PIN QR Protection',
    body: 'QR codes carry only signed references—never your PIN, password, or full bank account number. Always inspect the verified recipient name before confirming.',
    prompt: 'Teach me how to verify QR codes safely before paying.',
  },
  {
    title: 'Multi-Currency Budgeting (USD & ZWG)',
    body: 'Separate essential fixed bills from flexible spending in each currency you earn, and set conservative per-transaction daily limits in Settings.',
    prompt: 'Explain a simple 50/30/20 monthly budget plan for USD and ZWG.',
  },
  {
    title: 'Handling Suspicious Scans & Phishing',
    body: 'Never rush a payment request or prize deposit QR. If someone unknown scans your QR, block or ignore them inside Vault Chats.',
    prompt: 'How do I spot and block suspicious QR payment scams?',
  },
];

export function HarmzyAssistant({
  user,
  compact = false,
  onExpand,
  initialTab = 'chat',
  queuedPrompt,
  onQueuedPromptConsumed,
  onNavigate,
}: HarmzyAssistantProps) {
  const t = getTranslations(user.language);
  const [activeTab, setActiveTab] = useState<HarmzyTab>(initialTab);
  const [messages, setMessages] = useState<HarmzyMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hello ${user.fullName.split(' ')[0]}. I am Harmzy AI, your voice-enabled QR Banking assistant. Tap the mic to speak a command, or ask me to explain transactions, analyze spending, recommend a monthly budget, check suspicious alerts, locate a missing payment, or help with customer support.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Voice banking state
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceNote, setVoiceNote] = useState('');
  const stopListenRef = useRef<(() => void) | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const speakWithAvatar = (text: string) => {
    if (!isSpeechSynthesisSupported()) return;
    speakText(text, user.language, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  // Interactive budget goals (local UI preference)
  const [usdBudgetTarget, setUsdBudgetTarget] = useState('500');
  const [zwgBudgetTarget, setZwgBudgetTarget] = useState('15000');

  // Missing payment locator search
  const [locateQuery, setLocateQuery] = useState('');
  const [pendingSignText, setPendingSignText] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      stopListenRef.current?.();
      stopSpeaking();
    };
  }, []);

  const sendMessage = async (textToSend: string, speakReply = autoSpeak) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;
    setError('');
    setActiveTab('chat');

    const userMsg: HarmzyMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<{ reply: string }>('/api/harmzy/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          history: nextHistory.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          timestamp: new Date().toISOString(),
        },
      ]);

      if (speakReply && isSpeechSynthesisSupported()) {
        speakWithAvatar(res.reply);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Harmzy AI.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (queuedPrompt && queuedPrompt.trim()) {
      const prompt = queuedPrompt;
      onQueuedPromptConsumed?.();
      void sendMessage(prompt, autoSpeak);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt]);

  const toggleMic = () => {
    setError('');
    setVoiceNote('');
    if (listening) {
      stopListenRef.current?.();
      stopListenRef.current = null;
      setListening(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setError(
        'Voice input is not supported in this browser. Try Chrome, Edge, or Safari, or type your request below.',
      );
      return;
    }

    setListening(true);
    setVoiceNote('Listening… speak your banking question or command.');
    stopListenRef.current = startVoiceCapture(user.language, {
      onTranscript: (transcript) => {
        setVoiceNote(`Heard: "${transcript}"`);
        setInput(transcript);
        void sendMessage(transcript, true);
      },
      onError: (msg) => {
        setError(msg);
      },
      onEnd: () => {
        setListening(false);
        stopListenRef.current = null;
      },
    });
  };

  // Real ledger analytics (never fabricated)
  const analytics = useMemo(() => {
    const completed = user.transactions.filter((tx) => tx.status === 'completed');
    const sentUsd = completed
      .filter((tx) => tx.direction === 'sent' && tx.currency === 'USD')
      .reduce((s, tx) => s + tx.amount, 0);
    const recvUsd = completed
      .filter((tx) => tx.direction === 'received' && tx.currency === 'USD')
      .reduce((s, tx) => s + tx.amount, 0);
    const sentZwg = completed
      .filter((tx) => tx.direction === 'sent' && tx.currency === 'ZWG')
      .reduce((s, tx) => s + tx.amount, 0);
    const recvZwg = completed
      .filter((tx) => tx.direction === 'received' && tx.currency === 'ZWG')
      .reduce((s, tx) => s + tx.amount, 0);

    const byCounterparty = new Map<string, { amount: number; currency: import('../types').CurrencyCode; count: number }>();
    for (const tx of completed.filter((tItem) => tItem.direction === 'sent')) {
      const key = `${tx.counterpartyName}:${tx.currency}`;
      const existing = byCounterparty.get(key) || {
        amount: 0,
        currency: tx.currency,
        count: 0,
      };
      existing.amount += tx.amount;
      existing.count += 1;
      byCounterparty.set(key, existing);
    }

    const topSpends = [...byCounterparty.entries()]
      .map(([key, v]) => ({ name: key.split(':')[0], ...v }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return { sentUsd, recvUsd, sentZwg, recvZwg, count: completed.length, topSpends };
  }, [user.transactions]);

  const suspiciousAlerts = useMemo(() => {
    const txAlerts = user.transactions
      .filter((tx) => tx.riskLevel !== 'Low' || tx.status !== 'completed')
      .map((tx) => ({
        id: tx.id,
        title: `${tx.counterpartyName} (${tx.reference})`,
        detail:
          tx.failureReason ||
          `${tx.status.toUpperCase()} · Risk level: ${tx.riskLevel} · ${formatMoney(tx.amount, tx.currency)}`,
        time: tx.createdAt,
        severity: tx.riskLevel === 'Elevated' || tx.status === 'blocked' ? 'high' : 'medium',
        prompt: `Explain why transaction ${tx.reference} (${tx.counterpartyName}, ${tx.currency} ${tx.amount.toFixed(2)}, status ${tx.status}, risk ${tx.riskLevel}) was flagged and what I should do.`,
      }));

    const scanAlerts = user.pendingQrScans
      .filter((s) => s.status === 'pending')
      .map((s) => ({
        id: s.id,
        title: `Unknown QR Scan: ${s.scannerName}`,
        detail: `Scanned ${s.qrReference}. Open Vault Chats to Block, Ignore, or Save.`,
        time: s.scannedAt,
        severity: 'medium',
        prompt: `Someone named ${s.scannerName} scanned my QR code ${s.qrReference}. Should I block, ignore, or save them to Vault Chats?`,
      }));

    return [...txAlerts, ...scanAlerts];
  }, [user.transactions, user.pendingQrScans]);

  const locatorMatches = useMemo(() => {
    const q = locateQuery.trim().toLowerCase();
    const txs = user.transactions
      .filter((tx) =>
        !q
          ? tx.status !== 'completed'
          : `${tx.reference} ${tx.counterpartyName} ${tx.amount} ${tx.note} ${tx.status}`
              .toLowerCase()
              .includes(q),
      )
      .map((tx) => ({
        id: tx.id,
        kind: 'Transaction' as const,
        reference: tx.reference,
        title: tx.counterpartyName,
        amount: formatMoney(tx.amount, tx.currency),
        status: tx.status,
        detail: tx.failureReason || tx.note || `${tx.direction} · ${tx.qrType}`,
        createdAt: tx.createdAt,
      }));

    const reqs = user.merchantPaymentRequests
      .filter((r) =>
        !q
          ? r.status !== 'verified'
          : `${r.reference} ${r.merchantName} ${r.payerName || ''} ${r.amount} ${r.description} ${r.status}`
              .toLowerCase()
              .includes(q),
      )
      .map((r) => ({
        id: r.id,
        kind: 'QR Request' as const,
        reference: r.reference,
        title: `${r.merchantName} · ${r.description}`,
        amount: formatMoney(r.amount, r.currency),
        status: r.status,
        detail: `${r.mode.toUpperCase()} · ${r.providerName}${r.verificationRef ? ` · ${r.verificationRef}` : ''}`,
        createdAt: r.createdAt,
      }));

    return [...reqs, ...txs];
  }, [locateQuery, user.transactions, user.merchantPaymentRequests]);

  const usdPct = Math.min(
    100,
    Math.round((analytics.sentUsd / Math.max(1, Number(usdBudgetTarget) || 1)) * 100),
  );
  const zwgPct = Math.min(
    100,
    Math.round((analytics.sentZwg / Math.max(1, Number(zwgBudgetTarget) || 1)) * 100),
  );

  const tabs: { id: HarmzyTab; label: string; icon: typeof Bot; badge?: number }[] = [
    { id: 'chat', label: 'Assistant & Voice', icon: MessageSquare },
    { id: 'sign_language', label: 'Sign Language', icon: Hand },
    { id: 'insights', label: 'Spending & Budget', icon: TrendingUp },
    {
      id: 'alerts',
      label: 'Suspicious Alerts',
      icon: ShieldAlert,
      badge: suspiciousAlerts.length || undefined,
    },
    { id: 'locate', label: 'Locate Payment', icon: Search },
    { id: 'support', label: 'Support & Learn', icon: Headphones },
  ];

  return (
    <div
      className={`bg-white border border-[#DCE5F0] rounded-2xl flex flex-col overflow-hidden shadow-xs ${
        compact ? 'h-[500px]' : 'min-h-[620px]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#DCE5F0]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-blue-700" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-display font-semibold text-[#0F2744] truncate">
              {t.harmzyAi} · Voice &amp; Support
            </h3>
            <p className="text-[11px] text-[#64748B] truncate">
              Voice commands · Spending analysis · Alerts · Missing payments
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isSpeechSynthesisSupported() && (
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((v) => !v);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                autoSpeak
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-[#F4F7FB] border-[#DCE5F0] text-[#64748B]'
              }`}
              title="Toggle spoken voice replies"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>
          )}
          {compact && onExpand && (
            <button
              type="button"
              onClick={onExpand}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F2744] hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Expand
            </button>
          )}
        </div>
      </div>

      {/* Interactive Talking & Signing Presenter (hidden on Sign Language tab which has its own full live stage) */}
      {(compact || activeTab !== 'sign_language') && (
        <HarmzyAvatar
          variant={compact ? 'compact' : 'full'}
          speaking={speaking}
          listening={listening}
          language={user.language}
          lastMessageText={[...messages].reverse().find((m) => m.role === 'assistant')?.text}
          onSpeakingChange={setSpeaking}
        />
      )}

      {/* Full-View Capability Tabs */}
      {!compact && (
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#DCE5F0] flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-[#475569] hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                {tab.badge ? (
                  <span
                    className={`ml-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1: Chat + Voice Banking */}
      {(compact || activeTab === 'chat') && (
        <>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 max-h-[460px]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white font-medium'
                      : 'bg-[#F4F7FB] text-[#0F172A] border border-[#DCE5F0]'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.role === 'assistant' && (
                  <div className="mt-1 flex items-center gap-3 px-1">
                    {isSpeechSynthesisSupported() && (
                      <button
                        type="button"
                        onClick={() => speakWithAvatar(msg.text)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#64748B] hover:text-blue-700 cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" />
                        Read aloud
                      </button>
                    )}
                    {!compact && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingSignText(msg.text);
                          setActiveTab('sign_language');
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#64748B] hover:text-blue-700 cursor-pointer"
                      >
                        <Hand className="w-3 h-3" />
                        Sign this
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="px-4 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#DCE5F0] text-xs text-[#475569]">
                  Harmzy is analyzing your real account summary...
                </div>
              </div>
            )}

            {voiceNote && (
              <div className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                {voiceNote}
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="px-5 pt-2 pb-1 flex items-center gap-2 overflow-x-auto">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(prompt)}
                className="px-3 py-1.5 text-[11px] font-medium text-[#475569] hover:text-blue-700 bg-[#F4F7FB] hover:bg-blue-50 border border-[#DCE5F0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-4 pt-2.5 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleMic}
              disabled={loading}
              className={`p-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                listening
                  ? 'bg-red-600 border-red-600 text-white animate-pulse'
                  : 'bg-[#F4F7FB] hover:bg-blue-50 border-[#CBD8E8] text-blue-700'
              }`}
              aria-label={listening ? 'Stop voice input' : 'Start voice banking command'}
              title={listening ? 'Stop listening' : 'Speak to Harmzy AI'}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'Listening…' : t.askHarmzy}
              disabled={loading}
              className="flex-1 bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-blue-600 transition-colors"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] text-white rounded-lg transition-colors shrink-0 cursor-pointer"
              aria-label="Send message to Harmzy AI"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      )}

      {/* TAB: Deaf-Accessible Sign Language Studio */}
      {!compact && activeTab === 'sign_language' && (
        <SignLanguageStudio
          lastAssistantMessage={[...messages].reverse().find((m) => m.role === 'assistant')?.text}
          initialTextToSign={pendingSignText}
          onInitialTextConsumed={() => setPendingSignText(null)}
        />
      )}

      {/* TAB 2: Spending Analysis & Monthly Budget Recommendations */}
      {!compact && activeTab === 'insights' && (
        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-xs text-[#64748B]">USD Received</p>
              <p className="text-xl font-display font-bold text-blue-700 mt-1 tabular-nums">
                {formatMoney(analytics.recvUsd, 'USD')}
              </p>
            </div>
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-xs text-[#64748B]">USD Spent</p>
              <p className="text-xl font-display font-bold text-[#0F172A] mt-1 tabular-nums">
                {formatMoney(analytics.sentUsd, 'USD')}
              </p>
            </div>
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-xs text-[#64748B]">ZWG Received</p>
              <p className="text-xl font-display font-bold text-blue-700 mt-1 tabular-nums">
                {formatMoney(analytics.recvZwg, 'ZWG')}
              </p>
            </div>
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-xs text-[#64748B]">ZWG Spent</p>
              <p className="text-xl font-display font-bold text-[#0F172A] mt-1 tabular-nums">
                {formatMoney(analytics.sentZwg, 'ZWG')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 border border-[#DCE5F0] rounded-2xl space-y-4">
              <h4 className="text-sm font-display font-semibold text-[#0F2744]">
                Monthly Budget Targets
              </h4>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#475569] font-medium">USD Monthly Target</span>
                    <input
                      type="number"
                      min="1"
                      value={usdBudgetTarget}
                      onChange={(e) => setUsdBudgetTarget(e.target.value)}
                      className="w-24 text-right bg-[#F4F7FB] border border-[#CBD8E8] rounded px-2 py-1 text-xs font-mono text-[#0F172A] tabular-nums"
                    />
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 rounded-full transition-all"
                      style={{ width: `${usdPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {formatMoney(analytics.sentUsd, 'USD')} used ({usdPct}% of target)
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#475569] font-medium">ZWG Monthly Target</span>
                    <input
                      type="number"
                      min="1"
                      value={zwgBudgetTarget}
                      onChange={(e) => setZwgBudgetTarget(e.target.value)}
                      className="w-24 text-right bg-[#F4F7FB] border border-[#CBD8E8] rounded px-2 py-1 text-xs font-mono text-[#0F172A] tabular-nums"
                    />
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${zwgPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {formatMoney(analytics.sentZwg, 'ZWG')} used ({zwgPct}% of target)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  void sendMessage(
                    `Give me personalized monthly budget recommendations based on my real balances, USD target ${usdBudgetTarget}, and ZWG target ${zwgBudgetTarget}.`,
                  )
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Ask Harmzy for Budget Plan
              </button>
            </div>

            <div className="p-5 border border-[#DCE5F0] rounded-2xl space-y-3">
              <h4 className="text-sm font-display font-semibold text-[#0F2744]">
                Top Counterparty Spending
              </h4>
              {analytics.topSpends.length === 0 ? (
                <p className="text-xs text-[#64748B] py-6 leading-relaxed">
                  No completed outgoing transactions recorded yet. Zero simulated figures are shown—once you transact, real spending breakdowns appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {analytics.topSpends.map((item) => (
                    <div
                      key={`${item.name}-${item.currency}`}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[#0F172A]">
                        {item.name} ({item.count})
                      </span>
                      <span className="font-mono font-semibold text-[#0F2744] tabular-nums">
                        {formatMoney(item.amount, item.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Suspicious Transaction Alerts + AI Fraud Protection */}
      {!compact && activeTab === 'alerts' && (
        <div className="p-6 space-y-5 flex-1 overflow-y-auto">
          <AiFraudProtectionCard
            user={user}
            onLockVault={() => onNavigate?.('vault')}
          />

          <div className="flex items-center justify-between pt-2">
            <div>
              <h4 className="text-base font-display font-semibold text-[#0F2744]">
                Suspicious Transaction &amp; QR Alerts
              </h4>
              <p className="text-xs text-[#64748B] mt-0.5">
                Monitors elevated-risk transactions, failed attempts, blocked QR codes, and unknown incoming scans.
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B]">
              {user.blockedQrs.length} blocked QR{user.blockedQrs.length === 1 ? '' : 's'}
            </span>
          </div>

          {suspiciousAlerts.length === 0 ? (
            <div className="p-8 bg-blue-50/60 border border-blue-200 rounded-2xl text-center space-y-2">
              <ShieldAlert className="w-8 h-8 text-blue-700 mx-auto" />
              <p className="text-sm font-semibold text-[#0F2744]">No suspicious activity detected</p>
              <p className="text-xs text-[#475569]">
                Your real transaction ledger and incoming QR scans currently show zero unreviewed alerts.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {suspiciousAlerts.map((al) => (
                <div
                  key={al.id}
                  className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{al.title}</p>
                    <p className="text-xs text-amber-900 mt-0.5">{al.detail}</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {formatRelativeTime(al.time)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendMessage(al.prompt)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer shrink-0"
                  >
                    Explain Alert
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Help Users Locate Missing Payments */}
      {!compact && activeTab === 'locate' && (
        <div className="p-6 space-y-5 flex-1 overflow-y-auto">
          <div>
            <h4 className="text-base font-display font-semibold text-[#0F2744]">
              Locate Missing Payment
            </h4>
            <p className="text-xs text-[#64748B] mt-0.5">
              Search by reference (`QRB-...`), merchant name, amount, or status across your transactions and QR payment requests.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={locateQuery}
                onChange={(e) => setLocateQuery(e.target.value)}
                placeholder="Enter reference (e.g. QRB-INV-...), name, or amount..."
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void sendMessage(
                  locateQuery.trim()
                    ? `Help me locate a missing payment matching "${locateQuery.trim()}". Check pending, authorized, and failed records and explain my next steps.`
                    : 'Help me locate a missing payment and explain what details I should check first.',
                )
              }
              className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Ask Harmzy to Trace
            </button>
          </div>

          {locatorMatches.length === 0 ? (
            <p className="text-xs text-[#64748B] py-6 text-center border border-dashed border-[#DCE5F0] rounded-xl">
              No pending, failed, or matching payments found for your search. Check the exact receipt reference or ask Harmzy AI above.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 border border-[#DCE5F0] rounded-xl overflow-hidden">
              {locatorMatches.map((m) => (
                <div
                  key={`${m.kind}-${m.id}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      <span className="font-mono text-xs text-blue-700 mr-2">{m.reference}</span>
                      {m.title}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {m.kind} · {m.detail} · {formatRelativeTime(m.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-mono font-semibold text-[#0F2744] tabular-nums">
                      {m.amount}
                    </span>
                    <span className="text-xs font-semibold capitalize text-blue-700">
                      {m.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Financial Education & Customer Support */}
      {!compact && activeTab === 'support' && (
        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700" />
              <h4 className="text-sm font-display font-semibold text-[#0F2744]">
                Financial Education
              </h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {EDUCATION_TOPICS.map((topic) => (
                <div
                  key={topic.title}
                  className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0F2744]">{topic.title}</p>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">{topic.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendMessage(topic.prompt)}
                    className="self-start text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Learn more with Harmzy →
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-[#F8FAFC] border border-[#DCE5F0] rounded-2xl space-y-4">
            <div className="flex items-center gap-2">
              <Headphones className="w-4 h-4 text-blue-700" />
              <h4 className="text-sm font-display font-semibold text-[#0F2744]">
                Customer Support Quick Actions
              </h4>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Need help with your account, bank settlement setup, vault recovery, or an unrecognized QR scan? Jump straight to the right workspace or start a voice-guided support chat with Harmzy AI.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate?.('bank_details')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
              >
                Bank Details Setup
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('vault')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
              >
                Lock / Recover Vault
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('chats')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
              >
                Vault Chats &amp; Scans
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('merchant')}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
              >
                Merchant Integration Help
              </button>
              <button
                type="button"
                onClick={() =>
                  void sendMessage('I need customer support help with my QR Banking account.')
                }
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Chat with Support AI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

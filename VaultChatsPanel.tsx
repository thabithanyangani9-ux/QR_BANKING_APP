import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  ShieldAlert,
  Ban,
  EyeOff,
  Send,
  Lock,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ScanLine,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { ResolvedQrPreview, UserSessionPayload } from '../types';
import { formatRelativeTime } from '../i18n';
import { VaultChatQrScanModal } from './VaultChatQrScanModal';

interface VaultChatsPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
  initialChatId?: string | null;
  onOpenVault?: () => void;
  onOpenBankDetails?: () => void;
  onProceedToPay?: (preview: ResolvedQrPreview) => void;
}

function isSafePhotoUrl(url?: string): boolean {
  if (!url) return false;
  return (
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ||
    /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com\/[^\s"'<>]+$/i.test(url)
  );
}

function Avatar({ name, photo }: { name: string; photo?: string }) {
  const [broken, setBroken] = useState(false);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'QR';

  if (!broken && isSafePhotoUrl(photo)) {
    return (
      <img
        src={photo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="w-9 h-9 rounded-full object-cover border border-blue-200 shrink-0"
      />
    );
  }
  return (
    <div className="w-9 h-9 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-xs font-semibold text-blue-800 shrink-0">
      {initials}
    </div>
  );
}

export function VaultChatsPanel({
  user,
  onUserUpdated,
  initialChatId,
  onOpenVault,
  onOpenBankDetails,
  onProceedToPay,
}: VaultChatsPanelProps) {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(
    initialChatId || user.vaultChats[0]?.id || null,
  );
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showHandledScans, setShowHandledScans] = useState(false);
  const [qrModalMode, setQrModalMode] = useState<'add_contact' | 'in_chat' | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const vaultLocked = user.vaultLocked || user.emergencyLocked;

  useEffect(() => {
    if (initialChatId) {
      setSelectedChatId(initialChatId);
    }
  }, [initialChatId]);

  useEffect(() => {
    if (!selectedChatId && user.vaultChats.length > 0) {
      setSelectedChatId(user.vaultChats[0].id);
    }
  }, [selectedChatId, user.vaultChats]);

  // Gentle foreground polling for incoming QR scans and Vault Chat messages
  useEffect(() => {
    if (vaultLocked) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void apiRequest<{ user: UserSessionPayload }>('/api/me')
        .then((res) => onUserUpdated(res.user))
        .catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [vaultLocked, onUserUpdated]);

  const activeThread = useMemo(
    () => user.vaultChats.find((t) => t.id === selectedChatId) || user.vaultChats[0] || null,
    [user.vaultChats, selectedChatId],
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.id, activeThread?.messages.length]);

  const pendingScans = useMemo(
    () => user.pendingQrScans.filter((s) => s.status === 'pending'),
    [user.pendingQrScans],
  );

  const handledScans = useMemo(
    () => user.pendingQrScans.filter((s) => s.status !== 'pending'),
    [user.pendingQrScans],
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/me');
      onUserUpdated(res.user);
    } catch {
      // ignore transient error
    } finally {
      setRefreshing(false);
    }
  };

  const handleRespondScan = async (
    scanId: string,
    action: 'save_chat' | 'ignore' | 'block',
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ chatId?: string; user: UserSessionPayload }>(
        `/api/vault/scans/${encodeURIComponent(scanId)}/respond`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        },
      );
      onUserUpdated(res.user);
      if (action === 'save_chat' && res.chatId) {
        setSelectedChatId(res.chatId);
        setNotice('Contact saved to Vault Chats. You can now message each other securely.');
      } else if (action === 'block') {
        setNotice('Scanner blocked from contacting you or scanning your QR payments.');
      } else {
        setNotice('QR scan alert ignored.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process QR scan action.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/vault/chats/${encodeURIComponent(activeThread.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ text: draft.trim() }),
        },
      );
      onUserUpdated(res.user);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlockPeer = async () => {
    if (!activeThread) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/vault/chats/${encodeURIComponent(activeThread.id)}/block`,
        { method: 'POST' },
      );
      onUserUpdated(res.user);
      setNotice(`${activeThread.peerName} has been blocked inside your Banking Vault.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to block contact.');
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
          Vault Chats Protected
        </h2>
        <p className="text-sm text-[#475569] leading-relaxed">
          Incoming QR scan alerts and private Vault Chats are locked while your Banking Vault is sealed. Unlock your vault to review who scanned your QR code and reply to contacts.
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
    <div className="space-y-6">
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

      {/* Incoming QR Scan Alerts */}
      <section className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ScanLine className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="text-base font-display font-semibold text-[#0F172A]">
                Incoming QR Scan Alerts
              </h2>
              <p className="text-xs text-[#64748B]">
                When another QR Banking user scans your QR code, choose whether to save them to Vault Chats, ignore, or block them.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {handledScans.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHandledScans((v) => !v)}
                className="text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                {showHandledScans ? 'Hide history' : `History (${handledScans.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrModalMode('add_contact')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scan QR
            </button>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {pendingScans.length === 0 ? (
          <p className="text-xs text-[#64748B] py-2">
            No pending QR scans right now. Share your generated QR code or QR Bank Card so contacts can connect with you.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingScans.map((scan) => (
              <div
                key={scan.id}
                className="p-4 bg-[#F4F7FB] border border-blue-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={scan.scannerName} photo={scan.scannerPhoto} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {scan.scannerName}
                    </p>
                    <p className="text-xs text-[#475569] truncate">
                      {scan.scannerEmail} · scanned{' '}
                      <span className="font-mono text-[#0F172A]">{scan.qrReference}</span>
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {formatRelativeTime(scan.scannedAt)} ·{' '}
                      <span
                        className={
                          scan.scannerHasPaymentMethod ? 'text-blue-700' : 'text-amber-800'
                        }
                      >
                        {scan.scannerHasPaymentMethod
                          ? 'Real payment method on file'
                          : 'No payment method added yet'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRespondScan(scan.id, 'save_chat')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Save to Vault Chats
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRespondScan(scan.id, 'ignore')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-[#F8FAFC] border border-[#CBD8E8] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    Ignore
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRespondScan(scan.id, 'block')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Block
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showHandledScans && handledScans.length > 0 && (
          <div className="pt-3 border-t border-[#E2E8F0] divide-y divide-slate-200">
            {handledScans.map((scan) => (
              <div key={scan.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#475569] truncate">
                  {scan.scannerName} ({scan.qrReference})
                </span>
                <span className="capitalize text-[#64748B] shrink-0">
                  {scan.status.replace('_', ' ')} · {formatRelativeTime(scan.scannedAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Split Vault Chats Messenger */}
      <section className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden min-h-[460px]">
        {/* Left: Thread list */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#DCE5F0] flex flex-col">
          <div className="px-5 py-4 border-b border-[#DCE5F0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-display font-semibold text-[#0F172A]">
                Vault Chats
              </h3>
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                {user.vaultChats.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setQrModalMode('add_contact')}
              title="Scan QR to add contact"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer shrink-0"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scan QR
            </button>
          </div>

          {user.vaultChats.length === 0 ? (
            <div className="p-6 text-center space-y-3 my-auto">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-[#475569]">No saved contacts yet</p>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Accept an incoming QR scan above or scan another user&apos;s QR code to connect in Vault Chats.
              </p>
              <button
                type="button"
                onClick={() => setQrModalMode('add_contact')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                Scan QR to Add Contact
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-y-auto flex-1">
              {user.vaultChats.map((thread) => {
                const active = activeThread?.id === thread.id;
                const lastMsg = thread.messages[thread.messages.length - 1];
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => setSelectedChatId(thread.id)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                      active ? 'bg-blue-50' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Avatar name={thread.peerName} photo={thread.peerPhoto} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {thread.peerName}
                        </p>
                        <span className="text-[10px] text-[#64748B] shrink-0">
                          {formatRelativeTime(thread.updatedAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] truncate mt-0.5">
                        {lastMsg?.text || 'Connected via Vault Chats'}
                      </p>
                      <p className="text-[10px] mt-1">
                        {thread.blocked ? (
                          <span className="text-amber-600">Blocked</span>
                        ) : thread.peerHasPaymentMethod ? (
                          <span className="text-blue-700">Payment method ready</span>
                        ) : (
                          <span className="text-amber-800">Needs payment method</span>
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Active Conversation */}
        <div className="lg:col-span-8 flex flex-col">
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2 text-[#64748B]">
              <MessageSquare className="w-9 h-9 text-slate-300" />
              <p className="text-sm text-[#475569]">Select a Vault Chat to start messaging</p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-[#DCE5F0] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={activeThread.peerName} photo={activeThread.peerPhoto} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {activeThread.peerName}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {activeThread.peerEmail}
                      {activeThread.peerQrReference ? ` · ${activeThread.peerQrReference}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!activeThread.blocked && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBlockPeer()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block Contact
                    </button>
                  )}
                </div>
              </div>

              {!user.hasPaymentMethod && (
                <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span>Add your full bank details before transacting with this contact.</span>
                  {onOpenBankDetails && (
                    <button
                      type="button"
                      onClick={onOpenBankDetails}
                      className="font-semibold text-amber-800 underline cursor-pointer"
                    >
                      Add Bank Details
                    </button>
                  )}
                </div>
              )}

              {activeThread.blocked && (
                <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    {activeThread.blockedByMe
                      ? 'You blocked this contact. Unblock them in Banking Vault → Blocked QR Codes to resume.'
                      : 'Messaging is unavailable because this contact has blocked connections.'}
                  </span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[360px]">
                {activeThread.messages.map((msg) => {
                  if (msg.kind === 'system') {
                    return (
                      <div key={msg.id} className="text-center py-1">
                        <span className="text-[11px] text-[#64748B]">{msg.text}</span>
                      </div>
                    );
                  }
                  const mine = msg.senderUserId === user.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          mine
                            ? 'bg-blue-700 text-white font-medium rounded-br-sm'
                            : 'bg-[#F8FAFC] border border-[#DCE5F0] text-[#0F172A] rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] text-[#64748B] mt-1 px-1">
                        {formatRelativeTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSendMessage}
                className="p-4 border-t border-[#DCE5F0] flex items-center gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => setQrModalMode('in_chat')}
                  disabled={busy}
                  title="Scan QR code to share, add contact, or pay"
                  aria-label="Scan QR code"
                  className="inline-flex items-center justify-center w-10 h-10 text-blue-700 bg-[#F4F7FB] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer shrink-0"
                >
                  <ScanLine className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  disabled={activeThread.blocked || busy}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    activeThread.blocked
                      ? 'Messaging disabled'
                      : `Message ${activeThread.peerName}...`
                  }
                  maxLength={1000}
                  className="flex-1 bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={activeThread.blocked || busy || !draft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] rounded-lg cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </section>

      <VaultChatQrScanModal
        open={qrModalMode !== null}
        mode={qrModalMode === 'in_chat' ? 'in_chat' : 'add_contact'}
        activePeerName={activeThread?.peerName}
        user={user}
        onClose={() => setQrModalMode(null)}
        onUserUpdated={onUserUpdated}
        onChatOpened={(chatId) => {
          setSelectedChatId(chatId);
          setNotice('Contact verified and opened in Vault Chats.');
        }}
        onInsertReference={(text) => {
          setDraft((prev) => (prev ? `${prev} ${text}` : text));
          setNotice('Verified QR reference added to your message draft.');
        }}
        onProceedToPay={onProceedToPay}
      />
    </div>
  );
}

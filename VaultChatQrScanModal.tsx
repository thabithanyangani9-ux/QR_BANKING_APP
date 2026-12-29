import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Upload,
  X,
  ScanLine,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Ban,
  ArrowRight,
  Paperclip,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { ResolvedQrPreview, UserSessionPayload } from '../types';
import { formatMoney } from '../i18n';

interface VaultChatQrScanModalProps {
  open: boolean;
  mode: 'add_contact' | 'in_chat';
  activePeerName?: string;
  user: UserSessionPayload;
  onClose: () => void;
  onUserUpdated: (user: UserSessionPayload) => void;
  onChatOpened: (chatId: string) => void;
  onInsertReference?: (text: string) => void;
  onProceedToPay?: (preview: ResolvedQrPreview) => void;
}

const QR_TYPE_LABEL: Record<string, string> = {
  personal: 'Personal QR',
  payment: 'Payment QR',
  merchant: 'Merchant QR',
  request: 'Request Money QR',
  bank_transfer: 'Bank Transfer QR',
};

export function VaultChatQrScanModal({
  open,
  mode,
  activePeerName,
  user,
  onClose,
  onUserUpdated,
  onChatOpened,
  onInsertReference,
  onProceedToPay,
}: VaultChatQrScanModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<ResolvedQrPreview | null>(null);
  const [savingChat, setSavingChat] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError('');
      setNotice('');
      setCameraError('');
      setPreview(null);
      setManualInput('');
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  const resolvePayload = useCallback(async (rawPayload: string) => {
    const cleaned = rawPayload.trim();
    if (!cleaned) return;
    setResolving(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ preview: ResolvedQrPreview }>('/api/qr/resolve', {
        method: 'POST',
        body: JSON.stringify({ payload: cleaned }),
      });
      setPreview(res.preview);
      setManualInput(res.preview.payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify QR code.');
    } finally {
      setResolving(false);
    }
  }, []);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width > 0 && height > 0) {
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const code = jsQR(imageData.data, width, height, {
            inversionAttempts: 'dontInvert',
          });
          if (code?.data) {
            stopCamera();
            setNotice('QR code detected — verify details below.');
            void resolvePayload(code.data);
            return;
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [resolvePayload, stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    setError('');
    setNotice('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser. Upload a QR image or paste a signed QR payload.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setCameraError(
        'Camera permission was declined or unavailable. You can still upload a QR image or paste a signed QR payload.',
      );
      stopCamera();
    }
  };

  const handleImageUpload = (file: File | null) => {
    if (!file) return;
    setError('');
    setNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(data.data, img.width, img.height);
        if (code?.data) {
          stopCamera();
          setNotice('QR image decoded — verify details below.');
          void resolvePayload(code.data);
        } else {
          setError('No readable QR code found in that image. Try a clearer PNG or JPG.');
        }
      };
      img.onerror = () => setError('Could not read image file.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveToChat = async () => {
    if (!preview) return;
    setSavingChat(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ chatId: string; user: UserSessionPayload }>(
        '/api/vault/chats/from-qr',
        {
          method: 'POST',
          body: JSON.stringify({ qrPayload: preview.payload }),
        },
      );
      onUserUpdated(res.user);
      stopCamera();
      onChatOpened(res.chatId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact to Vault Chats.');
    } finally {
      setSavingChat(false);
    }
  };

  const handleBlockQr = async () => {
    if (!preview) return;
    setBlocking(true);
    setError('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/qr/block', {
        method: 'POST',
        body: JSON.stringify({
          reference: preview.reference,
          label: preview.receiverName,
          reason: preview.riskWarning || 'Blocked from Vault Chats QR scanner',
        }),
      });
      onUserUpdated(res.user);
      setPreview({
        ...preview,
        blocked: true,
        riskLevel: 'Elevated',
        riskWarning: 'This QR code is now blocked in your Banking Vault.',
      });
      setNotice('QR code blocked in your Banking Vault.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to block QR code.');
    } finally {
      setBlocking(false);
    }
  };

  const handleInsertIntoChat = () => {
    if (!preview || !onInsertReference) return;
    const amountPart =
      typeof preview.fixedAmount === 'number'
        ? ` · ${formatMoney(preview.fixedAmount, preview.currency)}`
        : '';
    onInsertReference(
      `Verified QR (${preview.reference}) for ${preview.receiverName}${amountPart}`,
    );
    stopCamera();
    onClose();
  };

  if (!open) return null;

  const canSaveToChat = Boolean(
    preview &&
      preview.receiverUserId &&
      preview.receiverUserId !== user.id &&
      !preview.blocked &&
      !user.vaultLocked &&
      !user.emergencyLocked,
  );

  const canPay = Boolean(
    onProceedToPay &&
      preview &&
      preview.verified &&
      !preview.blocked &&
      !preview.expired &&
      !user.vaultLocked &&
      !user.emergencyLocked,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-chat-qr-modal-title"
    >
      <div className="bg-white border border-[#DCE5F0] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-[#DCE5F0] flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <ScanLine className="w-4 h-4 text-blue-700" />
            </div>
            <div className="min-w-0">
              <h2
                id="vault-chat-qr-modal-title"
                className="text-base font-display font-semibold text-[#0F2744] truncate"
              >
                {mode === 'in_chat' ? 'Scan QR in Chat' : 'Scan QR to Add Contact'}
              </h2>
              <p className="text-xs text-[#64748B] truncate">
                {mode === 'in_chat' && activePeerName
                  ? `Share a verified QR reference with ${activePeerName}, open a contact chat, or pay.`
                  : 'Scan another HM QR Banking user to verify them and save to Vault Chats.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close QR scanner"
            className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F4F7FB] rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Camera / Preview frame */}
          <div className="relative aspect-[16/9] w-full bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl overflow-hidden flex items-center justify-center">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center overflow-hidden">
                  <div
                    className="w-44 h-44 rounded-2xl relative qr-reticle-glow overflow-hidden"
                    style={{ '--scan-size': '176px' } as React.CSSProperties}
                  >
                    <span className="absolute top-0 left-0 w-6 h-6 border-t-[3px] border-l-[3px] border-sky-300 rounded-tl-2xl" />
                    <span className="absolute top-0 right-0 w-6 h-6 border-t-[3px] border-r-[3px] border-sky-300 rounded-tr-2xl" />
                    <span className="absolute bottom-0 left-0 w-6 h-6 border-b-[3px] border-l-[3px] border-sky-300 rounded-bl-2xl" />
                    <span className="absolute bottom-0 right-0 w-6 h-6 border-b-[3px] border-r-[3px] border-sky-300 rounded-br-2xl" />
                    <div className="qr-laser-scanner" />
                  </div>
                  <p className="relative z-10 mt-2.5 text-[11px] font-medium tracking-wide text-white/95 drop-shadow">
                    Align QR code inside frame
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center text-center px-6 py-6 gap-2.5">
                <ScanLine className="w-9 h-9 text-blue-700/80" />
                <p className="text-sm font-medium text-[#0F172A]">Ready to scan a QR code</p>
                <p className="text-xs text-[#64748B] max-w-sm">
                  Decoded locally in your browser and verified against the signed HMAC reference before adding a contact or sending money.
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-blue-50 hover:bg-blue-100 border border-[#BFDBFE] rounded-lg cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5 text-amber-600" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Start Camera
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleImageUpload(e.target.files?.[0] || null);
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-blue-700" />
              Upload QR Image
            </button>
          </div>

          {/* Manual payload input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void resolvePayload(manualInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Paste signed QR payload (e.g. QRB1.REF-...)"
              className="flex-1 bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs font-mono text-[#0F172A] placeholder:text-[#64748B]"
            />
            <button
              type="submit"
              disabled={resolving || !manualInput.trim()}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-blue-50 hover:bg-blue-100 disabled:opacity-45 border border-[#BFDBFE] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {resolving ? 'Verifying...' : 'Verify QR'}
            </button>
          </form>

          {cameraError && (
            <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Verified QR preview */}
          {preview && (
            <div className="bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl p-4 space-y-4">
              <div className="flex items-start gap-3">
                {preview.verified && !preview.blocked && !preview.expired ? (
                  <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F172A] truncate">
                    {preview.receiverName}
                  </p>
                  <p className="text-xs text-[#475569] truncate">
                    {QR_TYPE_LABEL[preview.type] || preview.type} · {preview.receiverHandle} ·{' '}
                    <span className="font-mono text-[#0F172A]">{preview.reference}</span>
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold shrink-0 ${
                    preview.verified && !preview.blocked ? 'text-blue-700' : 'text-amber-700'
                  }`}
                >
                  {preview.blocked
                    ? 'Blocked'
                    : preview.verified
                      ? 'Verified'
                      : 'Flagged'}
                </span>
              </div>

              {typeof preview.fixedAmount === 'number' && (
                <p className="text-xs text-[#475569]">
                  Requested amount:{' '}
                  <strong className="text-blue-700 tabular-nums">
                    {formatMoney(preview.fixedAmount, preview.currency)}
                  </strong>
                </p>
              )}

              {preview.riskWarning && (
                <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{preview.riskWarning}</span>
                </div>
              )}

              {preview.receiverUserId === user.id && (
                <p className="text-xs text-[#64748B]">
                  This is your own QR code. Scan another HM QR Banking user&apos;s QR code to add them to Vault Chats.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {canSaveToChat && (
                  <button
                    type="button"
                    disabled={savingChat}
                    onClick={() => void handleSaveToChat()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {savingChat ? 'Opening Chat...' : 'Save to Vault Chats'}
                  </button>
                )}

                {mode === 'in_chat' && onInsertReference && (
                  <button
                    type="button"
                    onClick={handleInsertIntoChat}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2744] bg-white hover:bg-blue-50 border border-[#BFDBFE] rounded-lg cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-blue-700" />
                    Insert in Message
                  </button>
                )}

                {canPay && onProceedToPay && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      onClose();
                      onProceedToPay(preview);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
                  >
                    Pay via QR
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {!preview.blocked && (
                  <button
                    type="button"
                    disabled={blocking}
                    onClick={() => void handleBlockQr()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {blocking ? 'Blocking...' : 'Block QR'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Upload,
  ShieldCheck,
  ShieldAlert,
  Ban,
  ArrowRight,
  ScanLine,
  Lock,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { DirectoryRecipient, ResolvedQrPreview, UserSessionPayload } from '../types';
import { formatMoney } from '../i18n';
import { ScannedBankCardHub } from './ScannedBankCardHub';

interface QrScannerPanelProps {
  directory: DirectoryRecipient[];
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
  onProceedToPay: (preview: ResolvedQrPreview) => void;
  onSavedToChat?: (chatId: string, updatedUser: UserSessionPayload) => void;
}

const QR_TYPE_LABEL: Record<string, string> = {
  personal: 'Personal QR',
  payment: 'Payment QR',
  merchant: 'Merchant QR',
  request: 'Request Money QR',
  bank_transfer: 'Bank Transfer QR',
};

export function QrScannerPanel({
  directory,
  user,
  onUserUpdated,
  onProceedToPay,
  onSavedToChat,
}: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');
  const [preview, setPreview] = useState<ResolvedQrPreview | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [savingChat, setSavingChat] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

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
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const resolvePayload = useCallback(
    async (rawPayload: string) => {
      const cleaned = rawPayload.trim();
      if (!cleaned) return;
      setResolving(true);
      setResolveError('');
      setStatusNotice('');
      try {
        const res = await apiRequest<{ preview: ResolvedQrPreview }>('/api/qr/resolve', {
          method: 'POST',
          body: JSON.stringify({ payload: cleaned }),
        });
        setPreview(res.preview);
        setManualInput(res.preview.payload);
      } catch (err) {
        setResolveError(err instanceof Error ? err.message : 'Unable to verify QR code.');
      } finally {
        setResolving(false);
      }
    },
    [],
  );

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
            setStatusNotice('QR code detected — verify recipient details before sending.');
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
    setResolveError('');
    setStatusNotice('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Upload a QR image or select a verified QR below.');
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
        'Camera permission was declined or unavailable. You can still upload a QR PNG image or paste a signed QR reference.',
      );
      stopCamera();
    }
  };

  const handleImageUpload = (file: File | null) => {
    if (!file) return;
    setResolveError('');
    setStatusNotice('');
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
          setStatusNotice('QR image decoded — no funds have been moved.');
          void resolvePayload(code.data);
        } else {
          setResolveError('No readable QR code found in that image. Try a clearer PNG or JPG.');
        }
      };
      img.onerror = () => setResolveError('Could not read image file.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleBlockQr = async () => {
    if (!preview) return;
    setBlocking(true);
    setResolveError('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/qr/block', {
        method: 'POST',
        body: JSON.stringify({
          reference: preview.reference,
          label: preview.receiverName,
          reason: preview.riskWarning || 'Blocked during Scan to Pay inspection',
        }),
      });
      onUserUpdated(res.user);
      setPreview({
        ...preview,
        blocked: true,
        riskLevel: 'Elevated',
        riskWarning: 'This QR code is now blocked in your Banking Vault.',
      });
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Unable to block QR code.');
    } finally {
      setBlocking(false);
    }
  };

  const handleSaveToChat = async () => {
    if (!preview) return;
    setSavingChat(true);
    setResolveError('');
    setStatusNotice('');
    try {
      const res = await apiRequest<{ chatId: string; user: UserSessionPayload }>(
        '/api/vault/chats/from-qr',
        {
          method: 'POST',
          body: JSON.stringify({ qrPayload: preview.payload }),
        },
      );
      onUserUpdated(res.user);
      setStatusNotice('Contact saved to Vault Chats.');
      onSavedToChat?.(res.chatId, res.user);
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Unable to save to Vault Chats.');
    } finally {
      setSavingChat(false);
    }
  };

  const canSaveToChat = Boolean(
    preview &&
      preview.receiverUserId &&
      preview.receiverUserId !== user.id &&
      !preview.blocked &&
      !user.vaultLocked &&
      !user.emergencyLocked,
  );

  const canPay =
    preview &&
    !preview.blocked &&
    !preview.expired &&
    preview.verified &&
    !user.vaultLocked &&
    !user.emergencyLocked;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Live Camera & Image Upload Scanner */}
        <div className="lg:col-span-7 bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-display font-semibold text-[#0F172A]">
                Scan to Pay
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Point your camera at a QR Banking code, upload an image, or enter a signed reference.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#64748B] shrink-0 whitespace-nowrap">
              <Lock className="w-3.5 h-3.5 text-blue-700" />
              No auto-debit
            </div>
          </div>

          <div className="relative aspect-[16/10] w-full bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl overflow-hidden flex items-center justify-center">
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
                    className="w-52 h-52 rounded-2xl relative qr-reticle-glow overflow-hidden"
                    style={{ '--scan-size': '208px' } as React.CSSProperties}
                  >
                    {/* Glowing corner brackets */}
                    <span className="absolute top-0 left-0 w-7 h-7 border-t-[3.5px] border-l-[3.5px] border-sky-300 rounded-tl-2xl" />
                    <span className="absolute top-0 right-0 w-7 h-7 border-t-[3.5px] border-r-[3.5px] border-sky-300 rounded-tr-2xl" />
                    <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3.5px] border-l-[3.5px] border-sky-300 rounded-bl-2xl" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3.5px] border-r-[3.5px] border-sky-300 rounded-br-2xl" />
                    {/* Subtle scan grid texture */}
                    <div
                      className="absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(125,211,252,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(125,211,252,0.35) 1px, transparent 1px)',
                        backgroundSize: '26px 26px',
                      }}
                    />
                    {/* Animated laser sweep */}
                    <div className="qr-laser-scanner" />
                  </div>
                  <p className="relative z-10 mt-3 text-[11px] font-medium tracking-wide text-white/95 drop-shadow">
                    Align HM QR Banking code inside frame
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center text-center px-6 py-8 gap-3">
                <ScanLine className="w-10 h-10 text-blue-700/80" />
                <p className="text-sm font-medium text-[#0F172A]">Camera scanner ready</p>
                <p className="text-xs text-[#64748B] max-w-sm">
                  QR Banking scans locally in your browser and checks the HMAC reference signature before showing recipient details.
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {cameraError && (
            <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          {statusNotice && (
            <div className="flex items-start gap-2.5 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-blue-50 hover:bg-blue-100 border border-[#BFDBFE] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <CameraOff className="w-4 h-4 text-amber-600" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Start Camera Scanner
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
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-blue-700" />
              Upload QR Image
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void resolvePayload(manualInput);
            }}
            className="flex flex-col sm:flex-row gap-2.5 pt-4 border-t border-[#DCE5F0]"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Paste signed QR payload (e.g. QRB1.REF-MRC-88412....)"
              className="flex-1 bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A] placeholder:text-[#64748B] focus:border-blue-600 transition-colors"
            />
            <button
              type="submit"
              disabled={resolving || !manualInput.trim()}
              className="px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-blue-50 hover:bg-blue-100 disabled:opacity-45 border border-[#BFDBFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {resolving ? 'Verifying...' : 'Verify QR'}
            </button>
          </form>
        </div>

        {/* Right: Verified Recipient Preview & Safety Inspector */}
        <div className="lg:col-span-5 bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h3 className="text-base font-display font-semibold text-[#0F172A]">
              Verification Preview
            </h3>

            {resolveError && (
              <div className="flex items-start gap-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resolveError}</span>
              </div>
            )}

            {!preview ? (
              <div className="py-12 flex flex-col items-center text-center gap-3 text-[#64748B]">
                <ShieldCheck className="w-9 h-9 text-slate-300" />
                <p className="text-sm text-[#475569]">No QR code scanned yet</p>
                <p className="text-xs max-w-xs leading-relaxed">
                  Scanning reveals only the verified recipient name, account type, and signed reference. Money never moves until you enter your Vault PIN or confirm biometrics.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start gap-3 pb-4 border-b border-[#DCE5F0]">
                  {preview.verified && !preview.blocked && !preview.expired ? (
                    <ShieldCheck className="w-6 h-6 text-blue-700 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-lg font-display font-semibold text-[#0F172A] truncate">
                      {preview.receiverName}
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {QR_TYPE_LABEL[preview.type] || preview.type} · {preview.receiverAccountType} · {preview.receiverHandle}
                    </p>
                  </div>
                </div>

                <dl className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#64748B]">Reference</dt>
                    <dd className="font-mono text-xs text-[#0F172A] tabular-nums">{preview.reference}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#64748B]">Signature</dt>
                    <dd className={preview.verified ? 'text-blue-700 text-xs font-medium' : 'text-amber-600 text-xs font-medium'}>
                      {preview.verified ? 'Verified HMAC-SHA256' : 'Unverified / Flagged'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#64748B]">Clearing</dt>
                    <dd className="text-[#0F172A] text-right text-xs">{preview.bankPartner}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#64748B]">Currency</dt>
                    <dd className="text-[#0F172A] font-medium">{preview.currency}</dd>
                  </div>
                  {typeof preview.fixedAmount === 'number' && (
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#64748B]">Requested Amount</dt>
                      <dd className="text-blue-700 font-semibold tabular-nums">
                        {formatMoney(preview.fixedAmount, preview.currency)}
                      </dd>
                    </div>
                  )}
                  {preview.receiverUserId && (
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[#64748B]">Payment Method</dt>
                      <dd
                        className={
                          preview.receiverHasPaymentMethod
                            ? 'text-blue-700 text-xs font-medium'
                            : 'text-amber-800 text-xs font-medium'
                        }
                      >
                        {preview.receiverHasPaymentMethod
                          ? 'Real method on file'
                          : 'Not added yet'}
                      </dd>
                    </div>
                  )}
                  {preview.note && (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[#64748B]">Note</dt>
                      <dd className="text-[#475569] text-right text-xs max-w-[60%]">{preview.note}</dd>
                    </div>
                  )}
                </dl>

                {preview.riskWarning && (
                  <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{preview.riskWarning}</span>
                  </div>
                )}

                {preview.isBankCard && (
                  <ScannedBankCardHub
                    preview={preview}
                    vaultLocked={user.vaultLocked}
                    emergencyLocked={user.emergencyLocked}
                    onProceedToPay={onProceedToPay}
                  />
                )}

                <div className="pt-3 border-t border-[#DCE5F0] space-y-1.5 text-xs text-[#64748B]">
                  <p className="text-[#475569] font-medium">Embedded Payload Safety Check</p>
                  <p>Contains: signed reference ID only</p>
                  <p>Excluded: PIN, password, national ID, card or full account credentials</p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-2">
            {preview && (
              <>
                {!preview.isBankCard && (
                  <>
                    <button
                      type="button"
                      disabled={!canPay}
                      onClick={() => onProceedToPay(preview)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] rounded-lg transition-colors cursor-pointer"
                    >
                      Continue to Confirm Payment
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {user.vaultLocked && (
                      <p className="text-xs text-amber-800 text-center">
                        Unlock your Banking Vault first to confirm payments.
                      </p>
                    )}
                  </>
                )}
                {canSaveToChat && (
                  <button
                    type="button"
                    disabled={savingChat}
                    onClick={() => void handleSaveToChat()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
                    {savingChat ? 'Saving...' : 'Save to Vault Chats'}
                  </button>
                )}
                {!preview.blocked && (
                  <button
                    type="button"
                    disabled={blocking}
                    onClick={() => void handleBlockQr()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-medium text-amber-800 hover:bg-amber-50 border border-[#CBD8E8] rounded-lg transition-colors cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {blocking ? 'Blocking...' : 'Block Suspicious QR Code'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* External QR Directory (only shown when verified partner entries exist) */}
      {directory.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-display font-semibold text-[#0F172A]">
              Verified QR Recipients
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {directory.map((item) => {
              const isBlocked = user.blockedQrs.some(
                (b) => b.reference.toUpperCase() === item.reference.toUpperCase(),
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void resolvePayload(item.payload)}
                  className="text-left p-4 bg-white hover:bg-[#F8FAFC] border border-[#DCE5F0] hover:border-[#BFDBFE] rounded-xl transition-colors flex flex-col gap-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F172A] truncate">
                      {item.name}
                    </span>
                    <span
                      className={`text-xs shrink-0 ${
                        isBlocked || item.suspicious ? 'text-amber-600' : 'text-blue-700'
                      }`}
                    >
                      {isBlocked ? 'Blocked' : item.suspicious ? 'Flagged' : item.currency}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {QR_TYPE_LABEL[item.qrType]} · {item.accountType} · {item.handle}
                  </p>
                  <div className="flex items-center justify-between pt-2 mt-auto border-t border-[#E2E8F0] text-xs">
                    <span className="font-mono text-[#64748B] tabular-nums">{item.reference}</span>
                    {item.suggestedAmount ? (
                      <span className="text-[#0F172A] font-medium tabular-nums">
                        {formatMoney(item.suggestedAmount, item.currency)}
                      </span>
                    ) : (
                      <span className="text-[#475569]">Open amount</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE5F0] rounded-xl p-5 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#0F172A]">No sample merchants loaded</p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              This workspace shows only real QR codes created on this server. Scan a QR code with your camera, upload a QR image, or paste a signed <span className="font-mono text-[#475569]">QRB1.</span> payment reference above to verify it.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

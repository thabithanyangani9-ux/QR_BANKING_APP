import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  CreditCard,
  Download,
  Copy,
  Check,
  Trash2,
  ShieldCheck,
  Lock,
  Phone,
  User,
  Camera,
  X,
  Send,
  HeartPulse,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../api';
import type {
  BankCardRecord,
  CardAccessRequest,
  CardAccessScope,
  CardFinish,
  UserSessionPayload,
} from '../types';

interface BankCardPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
}

const FINISH_OPTIONS: {
  id: CardFinish;
  label: string;
  desc: string;
  surfaceClass: string;
  gradientColors: [string, string, string];
  accent: string;
}[] = [
  {
    id: 'obsidian_emerald',
    label: 'Royal Sapphire',
    desc: 'Deep navy with royal blue sheen',
    surfaceClass: 'bg-gradient-to-br from-[#0B1F3A] via-[#1D4ED8] to-[#0A192F] border-blue-400/50',
    gradientColors: ['#0B1F3A', '#1D4ED8', '#0A192F'],
    accent: '#60A5FA',
  },
  {
    id: 'carbon_matte',
    label: 'Executive Slate',
    desc: 'Midnight navy with brushed silver edge',
    surfaceClass: 'bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B1220] border-slate-400/40',
    gradientColors: ['#0F172A', '#1E293B', '#0B1220'],
    accent: '#93C5FD',
  },
  {
    id: 'forest_glass',
    label: 'Private Blue',
    desc: 'Deep cobalt glass with crisp ice edge',
    surfaceClass: 'bg-gradient-to-br from-[#0F2744] via-[#1E40AF] to-[#0A192F] border-blue-300/50',
    gradientColors: ['#0F2744', '#1E40AF', '#0A192F'],
    accent: '#BFDBFE',
  },
];

function EmbeddedQrMini({ value, size = 128 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !value) return;
    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#04261B',
          light: '#FFFFFF',
        },
      },
      () => {},
    );
  }, [value, size]);

  return (
    <div className="p-2 bg-white rounded-xl border border-blue-300/60 shrink-0">
      <canvas ref={ref} className="block rounded-sm" aria-label="Card payment QR code" />
    </div>
  );
}

function isSafeImageDataUrl(value?: string): value is string {
  return Boolean(value && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value));
}

function getInitials(name: string): string {
  const parts = (name || 'QR').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return (parts[0] || 'QR').slice(0, 2).toUpperCase();
}

function CardVisual({
  fullName,
  phone,
  profilePhoto,
  cardNumberMasked,
  expiry,
  currency,
  accountType,
  tagline,
  finish,
  qrPayload,
  qrReference,
}: {
  fullName: string;
  phone: string;
  profilePhoto?: string;
  cardNumberMasked: string;
  expiry: string;
  currency: string;
  accountType: string;
  tagline: string;
  finish: CardFinish;
  qrPayload: string;
  qrReference: string;
}) {
  const style =
    FINISH_OPTIONS.find((f) => f.id === finish) || FINISH_OPTIONS[0];
  const safePhoto = isSafeImageDataUrl(profilePhoto) ? profilePhoto : '';

  return (
    <div
      className={`relative w-full max-w-[540px] aspect-[1.586/1] rounded-2xl border p-6 sm:p-7 flex flex-col justify-between overflow-hidden ${style.surfaceClass}`}
    >
      {/* Subtle architectural geometric glint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-12 w-56 h-56 rounded-full bg-blue-300/20 blur-3xl"
      />

      {/* Top Row: Brand & Currency */}
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-white">
            QR Banking
          </p>
          <p className="text-[11px] text-blue-100 mt-0.5 truncate max-w-[240px]">
            {tagline || 'QR Payment Card'}
          </p>
        </div>

        <div className="text-right">
          <p className="font-mono text-sm font-semibold text-blue-200 tracking-wide">
            {currency}
          </p>
          <p className="text-[11px] text-blue-100 capitalize">{accountType}</p>
        </div>
      </div>

      {/* Middle Row: Chip + Number + Scannable Payment QR */}
      <div className="relative flex items-center justify-between gap-4 my-auto py-2">
        <div className="space-y-4 min-w-0">
          {/* Metallic EMV Chip SVG */}
          <svg
            width="40"
            height="30"
            viewBox="0 0 40 30"
            fill="none"
            className="text-blue-200/90"
            aria-hidden="true"
          >
            <rect
              x="1"
              y="1"
              width="38"
              height="28"
              rx="5"
              stroke="currentColor"
              strokeWidth="1.4"
              fill="rgba(255,255,255,0.14)"
            />
            <path d="M1 11H14M26 11H39M1 19H14M26 19H39M14 1V29M26 1V29" stroke="currentColor" strokeWidth="1.1" />
          </svg>

          <p className="font-mono text-base sm:text-lg tracking-[0.18em] text-white tabular-nums">
            {cardNumberMasked}
          </p>

          <p className="font-mono text-[10px] text-blue-200 tabular-nums">
            {qrReference} · EXP {expiry}
          </p>
        </div>

        <div className="flex flex-col items-center gap-1">
          <EmbeddedQrMini value={qrPayload || 'QRB1.PREVIEW'} size={108} />
          <span className="text-[10px] text-blue-100 font-medium">Transfer &amp; Medical Aid</span>
        </div>
      </div>

      {/* Bottom Row: Profile Photo + Full Name & Phone Number */}
      <div className="relative flex items-center justify-between gap-4 pt-3 border-t border-white/15">
        <div className="flex items-center gap-3 min-w-0">
          {safePhoto ? (
            <img
              src={safePhoto}
              alt={fullName || 'Cardholder profile'}
              className="w-11 h-11 rounded-full object-cover border-2 border-white/70 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-white/15 border-2 border-blue-200/70 flex items-center justify-center text-xs font-display font-bold text-white shrink-0">
              {getInitials(fullName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[10px] text-blue-200">Cardholder</p>
            <p className="font-display text-sm sm:text-base font-semibold text-white truncate">
              {fullName || 'Your Full Name'}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[10px] text-blue-200">Phone</p>
          <p className="font-mono text-xs sm:text-sm font-medium text-white tabular-nums">
            {phone || '+263 77 000 0000'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function BankCardPanel({ user, onUserUpdated }: BankCardPanelProps) {
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [accountId, setAccountId] = useState(user.accounts[0]?.id || '');
  const [fullName, setFullName] = useState(
    user.vaultProfile?.fullName || user.fullName || '',
  );
  const [phone, setPhone] = useState(user.vaultProfile?.phone || '');
  const [profilePhoto, setProfilePhoto] = useState<string>(user.profilePhoto || '');
  const [tagline, setTagline] = useState('QR Payment Card');
  const [finish, setFinish] = useState<CardFinish>('obsidian_emerald');
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedCardId, setSelectedCardId] = useState<string>(
    user.cards[0]?.id || '',
  );
  const [accessBusyId, setAccessBusyId] = useState('');

  const handleRespondAccess = async (
    requestId: string,
    action: 'approve' | 'deny' | 'revoke',
    approvedScopes?: CardAccessScope[],
    durationHours = 24,
  ) => {
    setAccessBusyId(requestId);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/cards/access/${encodeURIComponent(requestId)}/respond`,
        {
          method: 'POST',
          body: JSON.stringify({ action, approvedScopes, durationHours }),
        },
      );
      onUserUpdated(res.user);
      setNotice(
        action === 'approve'
          ? 'Permission granted. The requester can now open the approved section(s).'
          : action === 'deny'
            ? 'Permission request denied.'
            : 'Access revoked immediately.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update card permission.');
    } finally {
      setAccessBusyId('');
    }
  };

  const accessRequests: CardAccessRequest[] = user.cardAccessRequests || [];
  const pendingAccessCount = accessRequests.filter((r) => r.status === 'pending').length;

  const selectedCard: BankCardRecord | null =
    user.cards.find((c) => c.id === selectedCardId) || user.cards[0] || null;

  const selectedAccount =
    user.accounts.find((a) => a.id === accountId) || user.accounts[0];

  const handlePhotoUpload = (file: File | null) => {
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG, or WebP profile photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Center-crop square photo
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        setProfilePhoto(dataUrl);
      };
      img.onerror = () => setError('Could not read the selected image.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreating(true);
    try {
      const res = await apiRequest<{
        card: BankCardRecord;
        user: UserSessionPayload;
      }>('/api/cards', {
        method: 'POST',
        body: JSON.stringify({
          accountId: selectedAccount?.id,
          fullName: fullName.trim(),
          phone: phone.trim(),
          profilePhoto: profilePhoto || undefined,
          finish,
          tagline: tagline.trim() || 'QR Payment Card',
        }),
      });
      onUserUpdated(res.user);
      setSelectedCardId(res.card.id);
      setNotice('Your QR Bank Card is ready with your profile photo and signed payment QR code.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create bank card.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setError('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/cards/${cardId}`,
        { method: 'DELETE' },
      );
      onUserUpdated(res.user);
      if (selectedCardId === cardId) {
        setSelectedCardId(res.user.cards[0]?.id || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove card.');
    }
  };

  const handleCopyRef = async (card: BankCardRecord) => {
    await navigator.clipboard.writeText(
      `QR Banking Card\nName: ${card.fullName}\nPhone: ${card.phone}\nAccount: ${card.accountType} (${card.currency})\nPayment QR Ref: ${card.qrPayload}`,
    );
    setCopiedId(card.id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  const handleDownloadCardPng = async (card: BankCardRecord) => {
    setDownloading(true);
    setError('');
    try {
      const width = 1016;
      const height = 638;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const style =
        FINISH_OPTIONS.find((f) => f.id === card.finish) || FINISH_OPTIONS[0];

      // Rounded card clip
      const r = 36;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(width - r, 0);
      ctx.quadraticCurveTo(width, 0, width, r);
      ctx.lineTo(width, height - r);
      ctx.quadraticCurveTo(width, height, width - r, height);
      ctx.lineTo(r, height);
      ctx.quadraticCurveTo(0, height, 0, height - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.clip();

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, style.gradientColors[0]);
      bg.addColorStop(0.55, style.gradientColors[1]);
      bg.addColorStop(1, style.gradientColors[2]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Emerald glow accent
      const glow = ctx.createRadialGradient(width - 140, 80, 10, width - 140, 80, 340);
      glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
      glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Crisp border
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, width - 4, height - 4);

      // Top brand
      ctx.fillStyle = '#F2F7F4';
      ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('QR Banking', 60, 86);

      ctx.fillStyle = '#9BB0A5';
      ctx.font = '500 21px "DM Sans", system-ui, sans-serif';
      ctx.fillText(card.tagline || 'QR Payment Card', 60, 120);

      // Currency & account type
      ctx.textAlign = 'right';
      ctx.fillStyle = '#34D399';
      ctx.font = '600 28px "IBM Plex Mono", monospace';
      ctx.fillText(card.currency, width - 60, 84);
      ctx.fillStyle = '#9BB0A5';
      ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
      ctx.fillText(card.accountType.toUpperCase(), width - 60, 118);

      // EMV Chip
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(16,185,129,0.16)';
      ctx.strokeStyle = 'rgba(110,231,183,0.75)';
      ctx.lineWidth = 2.5;
      ctx.fillRect(60, 224, 84, 62);
      ctx.strokeRect(60, 224, 84, 62);

      // Masked card number & ref
      ctx.fillStyle = '#F2F7F4';
      ctx.font = '500 34px "IBM Plex Mono", monospace';
      ctx.fillText(card.cardNumberMasked, 60, 354);

      ctx.fillStyle = '#7E968A';
      ctx.font = '500 20px "IBM Plex Mono", monospace';
      ctx.fillText(`${card.qrReference}   EXP ${card.expiry}`, 60, 398);

      // Real scannable QR code on the right
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, card.qrPayload, {
        width: 244,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#04261B', light: '#FFFFFF' },
      });

      const qrBoxX = width - 60 - 268;
      const qrBoxY = 176;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrBoxX, qrBoxY, 268, 268);
      ctx.drawImage(qrCanvas, qrBoxX + 12, qrBoxY + 12, 244, 244);

      ctx.fillStyle = '#9BB0A5';
      ctx.font = '500 18px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCAN TO PAY', qrBoxX + 134, qrBoxY + 298);

      // Bottom hairline divider
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 492);
      ctx.lineTo(width - 60, 492);
      ctx.stroke();

      // Circular Profile Photo (or crisp initials fallback)
      const avatarX = 104;
      const avatarY = 556;
      const avatarR = 42;
      const cardPhoto = isSafeImageDataUrl(card.profilePhoto) ? card.profilePhoto : '';
      if (cardPhoto) {
        const avatarImg = new Image();
        await new Promise<void>((resolve) => {
          avatarImg.onload = () => resolve();
          avatarImg.onerror = () => resolve();
          avatarImg.src = cardPhoto;
        });
        ctx.save();
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(
          avatarImg,
          avatarX - avatarR,
          avatarY - avatarR,
          avatarR * 2,
          avatarR * 2,
        );
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.fill();
        ctx.fillStyle = '#6EE7B7';
        ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getInitials(card.fullName), avatarX, avatarY + 2);
        ctx.textBaseline = 'alphabetic';
      }
      ctx.beginPath();
      ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Cardholder Full Name
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7E968A';
      ctx.font = '500 17px "DM Sans", system-ui, sans-serif';
      ctx.fillText('CARDHOLDER', 166, 540);
      ctx.fillStyle = '#F2F7F4';
      ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(card.fullName, 166, 580);

      // Phone Number
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7E968A';
      ctx.font = '500 17px "DM Sans", system-ui, sans-serif';
      ctx.fillText('PHONE NUMBER', width - 60, 540);
      ctx.fillStyle = '#6EE7B7';
      ctx.font = '600 28px "IBM Plex Mono", monospace';
      ctx.fillText(card.phone, width - 60, 580);

      const link = document.createElement('a');
      link.download = `qr-banking-card-${card.qrReference}.png`;
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
      setError('Could not export card image.');
    } finally {
      setDownloading(false);
    }
  };

  const previewCard = selectedCard || {
    fullName: fullName || user.fullName,
    phone: phone || '+263 77 000 0000',
    cardNumberMasked: '•••• •••• •••• 0000',
    expiry: '12/30',
    currency: selectedAccount?.currency || 'USD',
    accountType: selectedAccount?.accountType || user.primaryAccountType,
    tagline,
    finish,
    qrPayload: user.generatedQrs[0]?.payload || 'QRB1.PREVIEW',
    qrReference: user.generatedQrs[0]?.reference || 'REF-CRD-NEW',
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Card Designer Form */}
        <form
          onSubmit={handleCreateCard}
          className="xl:col-span-5 bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-xl font-display font-semibold text-[#0F172A]">
              Create QR Bank Card
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              Issue a digital payment card displaying your profile photo, full name, phone number, and scannable payment QR code.
            </p>
          </div>

          <div className="flex items-center gap-4 p-3.5 bg-[#F4F7FB] border border-[#CBD8E8] rounded-xl">
            {isSafeImageDataUrl(profilePhoto) ? (
              <img
                src={profilePhoto}
                alt="Cardholder profile"
                className="w-14 h-14 rounded-full object-cover border-2 border-blue-500/70 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-300 flex items-center justify-center text-sm font-display font-bold text-blue-800 shrink-0">
                {getInitials(fullName || user.fullName)}
              </div>
            )}
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-medium text-[#0F172A]">Profile Photo</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handlePhotoUpload(e.target.files?.[0] || null);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-blue-700" />
                  {profilePhoto ? 'Change Photo' : 'Upload Photo'}
                </button>
                {profilePhoto && (
                  <button
                    type="button"
                    onClick={() => setProfilePhoto('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#475569] hover:text-amber-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="card-name" className="text-xs font-medium text-[#475569] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-700" />
              Full Name
            </label>
            <input
              id="card-name"
              type="text"
              required
              maxLength={48}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Cardholder full name"
              className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm text-[#0F172A]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="card-phone" className="text-xs font-medium text-[#475569] flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-blue-700" />
              Phone Number
            </label>
            <input
              id="card-phone"
              type="tel"
              required
              maxLength={28}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+263 77 123 4567"
              className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#0F172A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="card-account" className="text-xs font-medium text-[#475569]">
                Linked Account
              </label>
              <select
                id="card-account"
                value={selectedAccount?.id || ''}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
              >
                {user.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="card-tagline" className="text-xs font-medium text-[#475569]">
                Card Subtitle
              </label>
              <input
                id="card-tagline"
                type="text"
                maxLength={40}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="QR Payment Card"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2.5 text-sm text-[#0F172A]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#475569]">Card Finish</p>
            <div className="grid grid-cols-3 gap-2">
              {FINISH_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFinish(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    finish === opt.id
                      ? 'bg-blue-50 border-blue-600'
                      : 'bg-[#F4F7FB] border-[#DCE5F0] hover:border-[#BFDBFE]'
                  }`}
                >
                  <div
                    className={`h-4 rounded-sm mb-2 border ${opt.surfaceClass}`}
                  />
                  <p className="text-[11px] font-medium text-[#0F172A] leading-tight">
                    {opt.label}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-800">{error}</p>}
          {notice && <p className="text-xs text-blue-700">{notice}</p>}

          <button
            type="submit"
            disabled={creating || user.vaultLocked || user.emergencyLocked}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-[#64748B] rounded-lg transition-colors cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            {creating ? 'Issuing Bank Card...' : 'Issue QR Bank Card'}
          </button>

          {user.vaultLocked && (
            <p className="flex items-center justify-center gap-1.5 text-xs text-amber-800">
              <Lock className="w-3.5 h-3.5" />
              Unlock your Banking Vault to issue a new bank card.
            </p>
          )}
        </form>

        {/* Live Card Preview & Export Actions */}
        <div className="xl:col-span-7 bg-white border border-[#DCE5F0] rounded-2xl p-6 flex flex-col items-center justify-between gap-6">
          <div className="w-full flex items-center justify-between gap-4">
            <h3 className="text-base font-display font-semibold text-[#0F172A]">
              {selectedCard ? 'Issued Bank Card' : 'Live Card Preview'}
            </h3>
            <span className="text-xs text-[#64748B]">
              {selectedCard ? selectedCard.qrReference : 'Fill form & issue to generate signed QR'}
            </span>
          </div>

          <CardVisual
            fullName={selectedCard ? selectedCard.fullName : previewCard.fullName}
            phone={selectedCard ? selectedCard.phone : previewCard.phone}
            profilePhoto={selectedCard ? selectedCard.profilePhoto : profilePhoto}
            cardNumberMasked={previewCard.cardNumberMasked}
            expiry={previewCard.expiry}
            currency={previewCard.currency}
            accountType={previewCard.accountType}
            tagline={selectedCard ? selectedCard.tagline : tagline}
            finish={selectedCard ? selectedCard.finish : finish}
            qrPayload={previewCard.qrPayload}
            qrReference={previewCard.qrReference}
          />

          <div className="w-full space-y-3 pt-4 border-t border-[#DCE5F0]">
            {selectedCard && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => void handleDownloadCardPng(selectedCard)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {downloading ? 'Preparing PNG...' : 'Download Card PNG'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyRef(selectedCard)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#CBD8E8] rounded-lg transition-colors cursor-pointer"
                >
                  {copiedId === selectedCard.id ? (
                    <Check className="w-4 h-4 text-blue-700" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copiedId === selectedCard.id ? 'Copied' : 'Copy Card Details'}
                </button>
              </div>
            )}

            <p className="flex items-start gap-2 text-xs text-[#64748B] max-w-xl mx-auto">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>
                Scanning this card QR shows <strong>Money Transfer</strong> and <strong>Medical Aid</strong> — both stay strictly locked until you grant owner permission below. Your Vault PIN, password, and bank login credentials are never embedded.
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Saved Issued Cards */}
      {user.cards.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-base font-display font-semibold text-[#0F172A]">
            Your Issued Cards
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {user.cards.map((card) => (
              <div
                key={card.id}
                onClick={() => setSelectedCardId(card.id)}
                className={`p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  selectedCard?.id === card.id
                    ? 'bg-blue-50 border-blue-600'
                    : 'bg-white border-[#DCE5F0] hover:border-[#BFDBFE]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isSafeImageDataUrl(card.profilePhoto) ? (
                    <img
                      src={card.profilePhoto}
                      alt={card.fullName}
                      className="w-10 h-10 rounded-full object-cover border border-blue-400/60 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-xs font-display font-bold text-blue-800 shrink-0">
                      {getInitials(card.fullName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {card.fullName}
                    </p>
                    <p className="text-xs font-mono text-blue-700 mt-0.5 tabular-nums">
                      {card.phone}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1 font-mono tabular-nums">
                      {card.currency} · {card.qrReference}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteCard(card.id);
                  }}
                  className="p-2 text-[#64748B] hover:text-amber-800 hover:bg-amber-50 rounded-lg cursor-pointer shrink-0"
                  aria-label={`Remove card for ${card.fullName}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Owner Permission Requests & Approved Viewers */}
      <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-semibold text-[#0F172A] flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-700" />
              Owner Permission Requests
              {pendingAccessCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  {pendingAccessCount} pending
                </span>
              )}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              When someone scans your bank card QR code, they cannot enter your Money Transfer or Medical Aid details without your approval here.
            </p>
          </div>
          {user.vaultLocked && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              <ShieldAlert className="w-3.5 h-3.5" /> Unlock Vault to approve requests
            </span>
          )}
        </div>

        {accessRequests.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
            No one has requested permission to open your bank card QR yet.
          </p>
        ) : (
          <div className="space-y-3">
            {accessRequests.map((reqItem) => {
              const isBusy = accessBusyId === reqItem.id;
              const isPending = reqItem.status === 'pending';
              const isApproved = reqItem.status === 'approved';
              return (
                <div
                  key={reqItem.id}
                  className={`p-4 rounded-xl border space-y-3 ${
                    isPending
                      ? 'bg-amber-50/70 border-amber-200'
                      : isApproved
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-[#F8FAFC] border-[#DCE5F0]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {reqItem.requesterName}{' '}
                        <span className="text-xs font-normal text-[#64748B]">
                          ({reqItem.requesterEmail})
                        </span>
                      </p>
                      <p className="text-xs text-[#475569]">
                        Card: <span className="font-mono">{reqItem.cardReference}</span> · Reason:{' '}
                        {reqItem.reason}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {(isApproved ? reqItem.approvedScopes || reqItem.scopes : reqItem.scopes).map(
                          (scope) => (
                            <span
                              key={scope}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#CBD8E8] text-[10px] font-semibold text-[#0F172A]"
                            >
                              {scope === 'transfer' ? (
                                <Send className="w-2.5 h-2.5 text-blue-700" />
                              ) : (
                                <HeartPulse className="w-2.5 h-2.5 text-emerald-700" />
                              )}
                              {scope === 'transfer' ? 'Money Transfer' : 'Medical Aid'}
                            </span>
                          ),
                        )}
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#64748B]">
                          <Clock className="w-2.5 h-2.5" />
                          {new Date(reqItem.requestedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        isPending
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : isApproved
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {reqItem.status}
                    </span>
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-amber-200/80">
                      <button
                        type="button"
                        disabled={isBusy || user.vaultLocked || user.emergencyLocked}
                        onClick={() =>
                          void handleRespondAccess(reqItem.id, 'approve', ['transfer', 'medical_aid'])
                        }
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        Approve Both (24h)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || user.vaultLocked || user.emergencyLocked}
                        onClick={() =>
                          void handleRespondAccess(reqItem.id, 'approve', ['transfer'])
                        }
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 disabled:opacity-50 cursor-pointer"
                      >
                        Transfer Only
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || user.vaultLocked || user.emergencyLocked}
                        onClick={() =>
                          void handleRespondAccess(reqItem.id, 'approve', ['medical_aid'])
                        }
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-200 disabled:opacity-50 cursor-pointer"
                      >
                        Medical Aid Only
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || user.vaultLocked || user.emergencyLocked}
                        onClick={() => void handleRespondAccess(reqItem.id, 'deny')}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-50 cursor-pointer"
                      >
                        Deny
                      </button>
                    </div>
                  )}

                  {isApproved && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/80 text-[11px] text-emerald-900">
                      <span>
                        Expires:{' '}
                        {reqItem.expiresAt
                          ? new Date(reqItem.expiresAt).toLocaleString()
                          : '24h window'}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || user.vaultLocked || user.emergencyLocked}
                        onClick={() => void handleRespondAccess(reqItem.id, 'revoke')}
                        className="px-3 py-1 rounded-lg text-[11px] font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 cursor-pointer"
                      >
                        Revoke Access
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

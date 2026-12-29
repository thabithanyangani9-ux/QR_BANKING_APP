import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Briefcase, CreditCard, ShieldCheck, AlertTriangle, QrCode } from 'lucide-react';
import type { MedicalAidSubscription } from '../medicalAid';

interface MedicalAidCardViewProps {
  sub: MedicalAidSubscription;
  principalName: string;
}

export function MedicalAidCardView({ sub, principalName }: MedicalAidCardViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const payload =
      sub.qrPayload ||
      `MEDAID|${sub.provider}|${sub.membershipNumber}|${sub.status}|${principalName}`;
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: '#0F2744', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [sub.qrPayload, sub.provider, sub.membershipNumber, sub.status, principalName]);

  const isSuspended = sub.status === 'suspended_non_payment';
  const startLabel = new Date(sub.joinedAt).toLocaleDateString();
  const expiryLabel = sub.expiryDate
    ? new Date(sub.expiryDate).toLocaleDateString()
    : new Date(new Date(sub.joinedAt).getTime() + 365 * 24 * 3600 * 1000).toLocaleDateString();
  const profilePhoto = sub.profile?.profilePhoto;

  return (
    <div className="bg-gradient-to-br from-[#0F2744] via-[#1E3A5F] to-blue-800 text-white rounded-2xl p-5 sm:p-6 shadow-md space-y-4">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
        <div className="space-y-2.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
            <CreditCard className="w-4 h-4 text-emerald-300" />
            <span className="uppercase tracking-wider font-mono">Digital Medical Aid Card</span>
            {sub.medicalAidType && (
              <span className="px-2 py-0.5 rounded bg-white/15 text-blue-100 text-[10px] font-semibold">
                {sub.medicalAidType}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                isSuspended
                  ? 'bg-red-500/30 border border-red-300/50 text-red-100'
                  : 'bg-emerald-500/30 border border-emerald-300/50 text-emerald-100'
              }`}
            >
              {isSuspended ? (
                <AlertTriangle className="w-3 h-3" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              {isSuspended ? 'Suspended' : 'Active'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt={sub.profile?.fullName || principalName}
                className="w-12 h-12 rounded-xl object-cover border border-white/30 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center font-display font-bold text-lg shrink-0">
                {(sub.profile?.fullName || principalName).slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xl font-display font-bold tracking-wide truncate">
                {sub.provider} · {sub.planName}
              </p>
              <p className="text-xs text-blue-100">
                Principal: <strong className="text-white">{sub.profile?.fullName || principalName}</strong>
                <span className="font-mono text-blue-200 ml-1.5">(Suffix -00)</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-[11px]">
            <div>
              <p className="text-blue-200 uppercase font-mono text-[10px]">Member No.</p>
              <p className="font-mono font-bold text-white">{sub.membershipNumber}</p>
            </div>
            <div>
              <p className="text-blue-200 uppercase font-mono text-[10px]">Start Date</p>
              <p className="font-semibold text-white">{startLabel}</p>
            </div>
            <div>
              <p className="text-blue-200 uppercase font-mono text-[10px]">Expiry Date</p>
              <p className="font-semibold text-white">{expiryLabel}</p>
            </div>
            <div>
              <p className="text-blue-200 uppercase font-mono text-[10px]">Months Paid</p>
              <p className="font-semibold text-emerald-300">{sub.monthsPaid} month(s)</p>
            </div>
          </div>

          {sub.employmentStatus === 'employed' && sub.companyName ? (
            <p className="text-xs text-emerald-200 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              Employer: <strong className="text-white">{sub.companyName}</strong> ({sub.employerSharePercent ?? 50}% employer share)
            </p>
          ) : (
            <p className="text-xs text-blue-200">Self-Employed (100% member paid)</p>
          )}
        </div>

        {/* Scannable Hospital QR Code */}
        <div className="bg-white rounded-xl p-2.5 text-center shrink-0 self-start shadow-sm">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Hospital Verification QR Code"
              className="w-24 h-24 sm:w-28 sm:h-28 mx-auto rounded"
            />
          ) : (
            <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center bg-[#F4F7FB] rounded text-[#0F2744]">
              <QrCode className="w-8 h-8" />
            </div>
          )}
          <p className="text-[10px] font-semibold text-[#0F2744] mt-1 font-mono">
            Hospital Scan QR
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-white/15">
        <p className="text-[10px] uppercase tracking-wider text-blue-200 font-mono mb-2">
          People Registered on This Card ({sub.dependents.length + 1})
        </p>
        <div className="flex flex-wrap gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/20 text-[11px] font-medium text-white">
            {sub.profile?.fullName || principalName} · Principal (-00)
          </span>
          {sub.dependents.map((dep, idx) => (
            <span
              key={dep.id}
              className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] text-blue-100"
            >
              {dep.fullName} · {dep.relationship} (-{dep.memberSuffix || String(idx + 1).padStart(2, '0')})
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

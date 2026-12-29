import { useState } from 'react';
import {
  ShieldCheck,
  Award,
  FileText,
  UserCheck,
  Calendar,
  MapPin,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  QrCode,
  Lock,
  Sparkles,
} from 'lucide-react';
import type { UserSessionPayload } from '../types';

interface FounderCertificatePanelProps {
  user: UserSessionPayload;
}

export function FounderCertificatePanel({ user: _user }: FounderCertificatePanelProps) {
  const [copiedSerial, setCopiedSerial] = useState(false);
  const [copiedBio, setCopiedBio] = useState(false);

  const serialNumber = 'HM-QR-2026-DEV-0412-HARARE';
  const certificateText = `ORIGINAL FOUNDER & ARCHITECT CERTIFICATE\n\nApplication Name: HM QR Banking\nFounder & Lead Architect: Harmony Mugadza\nBirth Details: Born April 2012 in Harare, Zimbabwe\nDeployment Date: December 2026\nSystem Architecture: Full-stack Vite React SPA + Node.js Express Secure Ledger, AES-256-GCM Banking Vault, HM Sentinel Bridge, Harmzy AI (gemini-helium), and Deaf-Accessible Sign Language Studio.\n\nCertification Statement:\nThis document officially certifies that HM QR Banking was solely envisioned, architected, and built by Harmony Mugadza (born April 2012 in Harare, Zimbabwe) during December 2026. All source code, cryptographic signing protocols, merchant QR clearing pipelines, and voice/sign accessibility layers originate directly from the Mugz Tech / Harmony Mugadza engineering lineage.`;

  const copyToClipboard = (text: string, setter: (val: boolean) => void) => {
    void navigator.clipboard.writeText(text);
    setter(true);
    window.setTimeout(() => setter(false), 1800);
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Hero Certificate Card */}
      <div className="bg-gradient-to-br from-[#0F2744] via-[#1E3A8A] to-blue-900 rounded-3xl p-8 lg:p-12 text-white shadow-xl border border-blue-400/30 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/20 border border-blue-300/30 text-blue-200 text-xs font-semibold tracking-wide">
              <Award className="w-4 h-4 text-amber-300" />
              Official Founder &amp; Creator Certificate
            </div>
            <h2 className="text-3xl lg:text-4xl font-display font-bold tracking-tight">
              HM QR Banking
            </h2>
            <p className="text-blue-100 text-base leading-relaxed">
              Designed, coded, and engineered from the ground up by{' '}
              <strong className="text-white underline decoration-blue-400 underline-offset-4">
                Harmony Mugadza
              </strong>{' '}
              — born in Harare, Zimbabwe (April 2012), and published in December 2026.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-6 text-center shrink-0 space-y-2 min-w-[240px]">
            <QrCode className="w-12 h-12 text-blue-200 mx-auto" />
            <p className="text-[11px] font-mono tracking-wider text-blue-200 uppercase">
              Creator Serial
            </p>
            <p className="text-xs font-mono font-bold text-white tracking-wider">
              {serialNumber}
            </p>
            <button
              type="button"
              onClick={() => copyToClipboard(serialNumber, setCopiedSerial)}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-blue-900 bg-white hover:bg-blue-50 rounded-lg cursor-pointer transition-colors w-full justify-center"
            >
              {copiedSerial ? <Check className="w-3.5 h-3.5 text-blue-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSerial ? 'Copied Serial' : 'Copy Creator Serial'}
            </button>
          </div>
        </div>
      </div>

      {/* Creator Biography & Origin Dossier */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
            <UserCheck className="w-5 h-5 text-blue-700" />
          </div>
          <h3 className="text-base font-display font-semibold text-[#0F172A]">
            Lead Creator &amp; Architect
          </h3>
          <p className="text-sm font-semibold text-[#0F2744]">Harmony Mugadza</p>
          <p className="text-xs text-[#475569] leading-relaxed">
            Sole author and software engineer responsible for architectural design, cryptographic ledger security, bilingual support, and AI integration.
          </p>
        </div>

        <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
            <MapPin className="w-5 h-5 text-blue-700" />
          </div>
          <h3 className="text-base font-display font-semibold text-[#0F172A]">
            Origin &amp; Birth
          </h3>
          <p className="text-sm font-semibold text-[#0F2744]">Harare, Zimbabwe</p>
          <p className="text-xs text-[#475569] leading-relaxed">
            Born in <strong className="text-[#0F172A]">April 2012</strong> in Harare, Zimbabwe. Built with pride for local and global multi-currency digital finance.
          </p>
        </div>

        <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
            <Calendar className="w-5 h-5 text-blue-700" />
          </div>
          <h3 className="text-base font-display font-semibold text-[#0F172A]">
            Launch Timeline
          </h3>
          <p className="text-sm font-semibold text-[#0F2744]">December 2026</p>
          <p className="text-xs text-[#475569] leading-relaxed">
            Successfully coded, compiled, and deployed in <strong className="text-[#0F172A]">December 2026</strong> as a complete full-stack secure banking suite.
          </p>
        </div>
      </div>

      {/* Comprehensive Feature Registry & Technical Specifications */}
      <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 lg:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#DCE5F0] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
              <FileText className="w-4 h-4 text-blue-700" />
            </div>
            <div>
              <h3 className="text-base font-display font-semibold text-[#0F172A]">
                Official Feature &amp; Architecture Registry
              </h3>
              <p className="text-xs text-[#64748B]">
                Complete breakdown of built-in systems authored by Harmony Mugadza
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyToClipboard(certificateText, setCopiedBio)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer transition-colors"
          >
            {copiedBio ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedBio ? 'Copied Dossier' : 'Copy Dossier'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div className="space-y-4">
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                1. AES-256-GCM Banking Vault &amp; Emergency Lock
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Client/server sealed personal KYC, recovery phrase generation, offline recovery code rotation, and lost-phone emergency freeze.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-blue-700" />
                2. Signed QR Scanner &amp; Generator with Laser Sweep
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                HMAC-SHA256 signed `QRB1.` payment payloads, live camera view with laser beam sweep and glowing reticle, image upload decoding, and anti-fraud blocking.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-700" />
                3. Harmzy AI &amp; Deaf-Accessible Sign Language Studio
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Voice banking commands, multilingual assistant (`gemini-helium`), animated 3D avatar with lip-sync and hand gestures, and 24-sign ZSL/SASL/ASL/BSL sign language masterclass.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-blue-700" />
                4. HM Sentinel Cryptographic Companion Bridge
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Secure recovery-code pairing, signed `HMS1.` tokens, pairing QR codes, security alert snapshot sync, and companion verification endpoints.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-blue-700" />
                5. Vault Media Locker &amp; Direct Video Downloader
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Encrypted storage for songs, videos, and PDFs up to 100 MB with inline audio/video players and secure SSRF-safe HTTPS video downloading.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-700" />
                6. 8-Currency Support &amp; Formatted PDF Statements
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Multi-currency accounts and transactions (USD, ZWG, ZAR Rands, GBP, EUR, BWP, ZMW, MWK), Recharts cashflow breakdown charts, and branded PDF statements/receipts.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-blue-700" />
                7. Vault Chats &amp; Incoming QR Scan Alerts
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Peer-to-peer secure messaging with saved contacts, incoming scan acceptance/blocking, and in-chat QR scanning for swift connection.
              </p>
            </div>

            <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4 text-blue-700" />
                8. 8-Step Merchant Advanced Integration &amp; Bank Cards
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                Merchant account registration, API credentials generator, test payments, custom Bank Card studio with profile photo upload/export, and Google Pay linking.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

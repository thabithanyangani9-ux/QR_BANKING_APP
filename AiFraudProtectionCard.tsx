import { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { UserSessionPayload } from '../types';

export interface FraudAuditFinding {
  severity: 'Low' | 'Medium' | 'High';
  title: string;
  detail: string;
  action: string;
}

export interface FraudAuditReport {
  safetyScore: number;
  riskStatus: 'Protected' | 'Attention Needed' | 'Action Required';
  summary: string;
  findings: FraudAuditFinding[];
  recommendations: string[];
  checkedAt: string;
}

interface AiFraudProtectionCardProps {
  user: UserSessionPayload;
  onLockVault?: () => void;
}

export function AiFraudProtectionCard({ user, onLockVault }: AiFraudProtectionCardProps) {
  const [report, setReport] = useState<FraudAuditReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRunAudit = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ report: FraudAuditReport }>('/api/fraud/audit', {
        method: 'POST',
      });
      setReport(res.report);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not complete the AI Fraud Protection scan.',
      );
    } finally {
      setLoading(false);
    }
  };

  const scoreColor = (score: number) => {
    if (score >= 80) return 'text-blue-700';
    if (score >= 55) return 'text-amber-700';
    return 'text-red-700';
  };

  const badgeClasses = (severity: FraudAuditFinding['severity']) => {
    if (severity === 'High') return 'bg-red-50 border-red-200 text-red-900';
    if (severity === 'Medium') return 'bg-amber-50 border-amber-200 text-amber-900';
    return 'bg-blue-50 border-blue-200 text-blue-900';
  };

  return (
    <section className="bg-white border border-[#DCE5F0] rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#DCE5F0] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
          </div>
          <div>
            <h3 className="text-base font-display font-semibold text-[#0F2744] flex items-center gap-1.5">
              AI Fraud Protection Shield
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Scans your real transactions, blocked QRs, pending scans, and Vault defenses with Gemini AI to flag phishing, anomalies, and security gaps.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleRunAudit()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Scanning Account…' : report ? 'Run AI Scan Again' : 'Run AI Fraud Scan'}
        </button>
      </div>

      <div className="p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!report && !error && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-[#64748B]">Vault Guard</p>
              <p className="font-semibold text-[#0F2744] mt-0.5">
                {user.emergencyLocked ? 'Emergency Lock' : user.vaultLocked ? 'Locked' : 'Unlocked'}
              </p>
            </div>
            <div className="p-3 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-[#64748B]">Biometric Check</p>
              <p className="font-semibold text-[#0F2744] mt-0.5">
                {user.biometricEnabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
            <div className="p-3 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-[#64748B]">Blocked QRs</p>
              <p className="font-semibold text-[#0F2744] mt-0.5 tabular-nums">
                {user.blockedQrs.length}
              </p>
            </div>
            <div className="p-3 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
              <p className="text-[#64748B]">Pending Scans</p>
              <p className="font-semibold text-[#0F2744] mt-0.5 tabular-nums">
                {user.pendingQrScans.filter((s) => s.status === 'pending').length}
              </p>
            </div>
          </div>
        )}

        {report && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-[#DCE5F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {report.riskStatus === 'Protected' ? (
                    <CheckCircle2 className="w-4 h-4 text-blue-700" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                  )}
                  <span className="text-sm font-display font-bold text-[#0F2744]">
                    {report.riskStatus}
                  </span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{report.summary}</p>
                <p className="text-[11px] text-[#64748B]">
                  Checked {new Date(report.checkedAt).toLocaleString()}
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-[11px] text-[#64748B]">AI Safety Score</p>
                <p className={`text-3xl font-display font-bold tabular-nums ${scoreColor(report.safetyScore)}`}>
                  {Math.max(0, Math.min(100, Math.round(report.safetyScore)))}
                  <span className="text-sm font-medium text-[#64748B]">/100</span>
                </p>
              </div>
            </div>

            {report.findings.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Risk Findings
                </p>
                {report.findings.map((f, idx) => (
                  <div
                    key={`${f.title}-${idx}`}
                    className={`p-3.5 rounded-xl border text-xs space-y-1 ${badgeClasses(f.severity)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{f.title}</span>
                      <span className="font-mono text-[10px] uppercase">{f.severity}</span>
                    </div>
                    <p className="leading-relaxed opacity-90">{f.detail}</p>
                    {f.action && <p className="font-medium pt-0.5">Recommended: {f.action}</p>}
                  </div>
                ))}
              </div>
            )}

            {report.recommendations.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Next Steps
                </p>
                <ul className="space-y-1 text-xs text-[#334155]">
                  {report.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {onLockVault && !user.vaultLocked && !user.emergencyLocked && report.safetyScore < 70 && (
              <button
                type="button"
                onClick={onLockVault}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Banking Vault Now
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

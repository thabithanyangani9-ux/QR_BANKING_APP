import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Edit3,
  FileText,
  HeartPulse,
  HelpCircle,
  Info,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Siren,
  Trash2,
  User,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api';
import { formatMoney } from '../i18n';
import {
  DEPENDENT_RELATIONSHIPS,
  MEDICAL_AID_PLANS,
  MEDICAL_AID_TYPES,
  type MedicalAidEmploymentStatus,
  type MedicalAidPlanTier,
  type MedicalAidProvider,
  type MedicalAidRelationship,
  type MedicalAidSubscription,
  type MedicalAidType,
} from '../medicalAid';
import type { CurrencyCode, UserSessionPayload } from '../types';
import { MedicalAidCardView } from './MedicalAidCardView';
import {
  BenefitsTab,
  ClaimsTab,
  EmergencyTab,
  FindProviderTab,
  MemberProfileTab,
  PaymentsTab,
  PreAuthTab,
} from './MedicalAidTabs';

interface MedicalAidPanelProps {
  user: UserSessionPayload;
  onUserUpdated: (user: UserSessionPayload) => void;
}

type ActiveTabId =
  | 'card'
  | 'profile'
  | 'benefits'
  | 'claims'
  | 'providers'
  | 'preauth'
  | 'payments'
  | 'emergency';

const PROVIDERS: MedicalAidProvider[] = [
  'CIMAS',
  'First Mutual Health',
  'PSMAS',
  'Fidelity',
  'NASH',
  'Cellmed',
  'Bonvie',
];

const TIER_ORDER: MedicalAidPlanTier[] = ['basic', 'standard', 'comprehensive'];

interface DraftDependent {
  id: string;
  fullName: string;
  relationship: Exclude<MedicalAidRelationship, 'Principal Member'>;
  memberSuffix: string;
  nationalId: string;
  dateOfBirth: string;
}

function defaultExpiryDate(startIsoDate: string): string {
  const base = new Date(startIsoDate);
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  }
  base.setFullYear(base.getFullYear() + 1);
  return base.toISOString().slice(0, 10);
}

export function MedicalAidPanel({ user, onUserUpdated }: MedicalAidPanelProps) {
  const activeSub = user.medicalAid;
  const todayIso = new Date().toISOString().slice(0, 10);

  // Enrollment state
  const [provider, setProvider] = useState<MedicalAidProvider>('CIMAS');
  const [tier, setTier] = useState<MedicalAidPlanTier>('standard');
  const [medicalAidType, setMedicalAidType] = useState<MedicalAidType>('Family');
  const [employmentStatus, setEmploymentStatus] = useState<MedicalAidEmploymentStatus>('employed');
  const [companyName, setCompanyName] = useState('');
  const [employerSharePercent, setEmployerSharePercent] = useState(50);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [membershipNumber, setMembershipNumber] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [expiryDate, setExpiryDate] = useState(defaultExpiryDate(todayIso));
  const [draftDependents, setDraftDependents] = useState<DraftDependent[]>([]);

  // Draft dependent form inputs
  const [draftDepName, setDraftDepName] = useState('');
  const [draftDepRel, setDraftDepRel] =
    useState<Exclude<MedicalAidRelationship, 'Principal Member'>>('Spouse');
  const [draftDepSuffix, setDraftDepSuffix] = useState('');
  const [draftDepId, setDraftDepId] = useState('');
  const [draftDepDob, setDraftDepDob] = useState('');

  // Active membership state
  const [activeTab, setActiveTab] = useState<ActiveTabId>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Edit employer / plan details inline
  const [editingDetails, setEditingDetails] = useState(false);
  const [editType, setEditType] = useState<MedicalAidType>('Family');
  const [editEmpStatus, setEditEmpStatus] = useState<MedicalAidEmploymentStatus>('employed');
  const [editCompany, setEditCompany] = useState('');
  const [editShare, setEditShare] = useState(50);
  const [editMemberNo, setEditMemberNo] = useState('');

  // Active card add-dependent form
  const [newDepName, setNewDepName] = useState('');
  const [newDepRel, setNewDepRel] =
    useState<Exclude<MedicalAidRelationship, 'Principal Member'>>('Spouse');
  const [newDepSuffix, setNewDepSuffix] = useState('');
  const [newDepId, setNewDepId] = useState('');
  const [newDepDob, setNewDepDob] = useState('');

  const providerCatalog = MEDICAL_AID_PLANS[provider];
  const selectedPlan =
    providerCatalog.plans.find((p) => p.tier === tier) || providerCatalog.plans[1];
  const previewMonthly =
    currency === 'ZWG' ? selectedPlan.monthlyZwg : selectedPlan.monthlyUsd;
  const previewMemberShare =
    employmentStatus === 'employed'
      ? Math.round(previewMonthly * (1 - employerSharePercent / 100) * 100) / 100
      : previewMonthly;

  const openEditDetails = (sub: MedicalAidSubscription) => {
    setEditType(sub.medicalAidType || 'Individual');
    setEditEmpStatus(sub.employmentStatus || 'self_employed');
    setEditCompany(sub.companyName || '');
    setEditShare(sub.employerSharePercent ?? 50);
    setEditMemberNo(sub.membershipNumber || '');
    setEditingDetails(true);
    setError('');
    setNotice('');
  };

  const handleAddDraftDependent = () => {
    const trimmed = draftDepName.trim();
    if (!trimmed) {
      setError('Enter the full name of the spouse, child, or dependent.');
      return;
    }
    setError('');
    const autoSuffix = String(draftDependents.length + 1).padStart(2, '0');
    setDraftDependents((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fullName: trimmed,
        relationship: draftDepRel,
        memberSuffix: draftDepSuffix.trim() || autoSuffix,
        nationalId: draftDepId.trim(),
        dateOfBirth: draftDepDob.trim(),
      },
    ]);
    setDraftDepName('');
    setDraftDepSuffix('');
    setDraftDepId('');
    setDraftDepDob('');
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (employmentStatus === 'employed' && !companyName.trim()) {
      setError('Please enter your employer / company name.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/join', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          planTier: tier,
          medicalAidType,
          employmentStatus,
          companyName: employmentStatus === 'employed' ? companyName.trim() : '',
          employerSharePercent: employmentStatus === 'employed' ? employerSharePercent : 0,
          currency,
          membershipNumber: membershipNumber.trim() || undefined,
          startDate,
          expiryDate,
          dependents: draftDependents.map((d) => ({
            fullName: d.fullName,
            relationship: d.relationship,
            memberSuffix: d.memberSuffix,
            nationalId: d.nationalId,
            dateOfBirth: d.dateOfBirth,
          })),
        }),
      });
      onUserUpdated(res.user);
      setDraftDependents([]);
      setMembershipNumber('');
      setActiveTab('card');
      setNotice(`Welcome to ${provider}! Your digital Medical Aid Card with QR code is ready.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate medical aid plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editEmpStatus === 'employed' && !editCompany.trim()) {
      setError('Please enter your company name.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/details', {
        method: 'PATCH',
        body: JSON.stringify({
          medicalAidType: editType,
          employmentStatus: editEmpStatus,
          companyName: editEmpStatus === 'employed' ? editCompany.trim() : '',
          employerSharePercent: editEmpStatus === 'employed' ? editShare : 0,
          membershipNumber: editMemberNo.trim() || undefined,
        }),
      });
      onUserUpdated(res.user);
      setEditingDetails(false);
      setNotice('Membership and employer details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update membership details.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDependent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDepName.trim()) {
      setError('Enter the dependent’s full name.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/dependents', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newDepName.trim(),
          relationship: newDepRel,
          memberSuffix: newDepSuffix.trim() || undefined,
          nationalId: newDepId.trim(),
          dateOfBirth: newDepDob.trim(),
        }),
      });
      onUserUpdated(res.user);
      setNewDepName('');
      setNewDepSuffix('');
      setNewDepId('');
      setNewDepDob('');
      setNotice('Person registered on your Medical Aid Card.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add person to card.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDependent = async (depId: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/medical-aid/dependents/${encodeURIComponent(depId)}`,
        { method: 'DELETE' },
      );
      onUserUpdated(res.user);
      setNotice('Dependent removed from your card.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove dependent.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPlan = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/cancel', {
        method: 'POST',
      });
      onUserUpdated(res.user);
      setShowCancelConfirm(false);
      setNotice('Medical aid subscription cancelled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel medical aid plan.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: ActiveTabId; label: string; icon: typeof CreditCard }[] = [
    { id: 'card', label: 'Card & Dependents', icon: Users },
    { id: 'profile', label: 'Member Profile', icon: User },
    { id: 'benefits', label: 'Benefits & Balances', icon: Activity },
    { id: 'claims', label: 'Claims', icon: FileText },
    { id: 'providers', label: 'Find a Provider', icon: Search },
    { id: 'preauth', label: 'Pre-Authorisation', icon: ClipboardCheck },
    { id: 'payments', label: 'Payments', icon: Wallet },
    { id: 'emergency', label: 'Emergency', icon: Siren },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-[#0F172A]">
              Medical Aid &amp; Health Savings Club
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 max-w-2xl">
              Manage your digital hospital QR card, dependents, annual benefits, claims, Zimbabwe
              providers, pre-authorisations, monthly premiums, and emergency medical profile.
            </p>
          </div>
        </div>
        {activeSub && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (editingDetails ? setEditingDetails(false) : openEditDetails(activeSub))}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {editingDetails ? 'Close Editor' : 'Edit Employer / Type'}
            </button>
            {!showCancelConfirm ? (
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Plan
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                <span className="text-[11px] font-medium text-red-800">Confirm cancel?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCancelPlan()}
                  className="px-2 py-1 text-[11px] font-bold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="px-2 py-1 text-[11px] font-semibold text-[#475569] bg-white border border-[#CBD8E8] rounded cursor-pointer"
                >
                  Keep
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* ──────────────── ACTIVE MEMBERSHIP VIEW ──────────────── */}
      {activeSub ? (
        <div className="space-y-6">
          {/* Edit Employer / Membership Details Drawer */}
          {editingDetails && (
            <form
              onSubmit={handleSaveDetails}
              className="bg-white border border-blue-200 rounded-2xl p-5 space-y-4 shadow-xs"
            >
              <h3 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-700" />
                Update Employment, Company &amp; Medical Aid Type
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#475569]">
                  Medical Aid Type
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as MedicalAidType)}
                    className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                  >
                    {MEDICAL_AID_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#475569]">
                  Employment Status
                  <select
                    value={editEmpStatus}
                    onChange={(e) =>
                      setEditEmpStatus(e.target.value as MedicalAidEmploymentStatus)
                    }
                    className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="employed">Employed (Company Split)</option>
                    <option value="self_employed">Self-Employed (100% Member)</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#475569]">
                  Membership Number
                  <input
                    type="text"
                    value={editMemberNo}
                    onChange={(e) => setEditMemberNo(e.target.value)}
                    className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] font-mono"
                  />
                </label>
                {editEmpStatus === 'employed' && (
                  <label className="block space-y-1 text-xs font-medium text-[#475569]">
                    Employer Share (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={editShare}
                      onChange={(e) => setEditShare(Number(e.target.value))}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </label>
                )}
              </div>
              {editEmpStatus === 'employed' && (
                <label className="block space-y-1 text-xs font-medium text-[#475569]">
                  Company / Employer Name
                  <input
                    type="text"
                    required
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    placeholder="e.g. Econet Wireless Zimbabwe / Delta Corporation"
                    className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                  />
                </label>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Save Details
                </button>
                <button
                  type="button"
                  onClick={() => setEditingDetails(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Always-Visible Digital Medical Aid Card with Scannable Hospital QR Code */}
          <MedicalAidCardView sub={activeSub} principalName={user.fullName} />

          {/* Section Navigation Tabs */}
          <div className="flex flex-wrap gap-2 bg-white border border-[#DCE5F0] rounded-2xl p-2 shadow-xs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError('');
                    setNotice('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0F2744] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-[#F4F7FB] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Tab Content */}
          <div className="bg-white border border-[#DCE5F0] rounded-2xl p-5 sm:p-6 shadow-xs">
            {activeTab === 'card' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-700" />
                      Registered People on Your Card
                    </h4>
                    <span className="text-xs text-[#64748B]">
                      {activeSub.dependents.length + 1} member(s)
                    </span>
                  </div>

                  {/* Principal member row */}
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {activeSub.profile?.fullName || user.fullName}
                        <span className="ml-2 font-mono text-[11px] font-bold text-blue-800 bg-white border border-blue-200 px-1.5 py-0.5 rounded">
                          {activeSub.membershipNumber}-00
                        </span>
                      </p>
                      <p className="text-[11px] text-[#475569]">
                        Principal Member · ID: {activeSub.profile?.nationalIdMasked || 'Saved'}
                        {activeSub.profile?.dateOfBirth ? ` · DOB: ${activeSub.profile.dateOfBirth}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" /> Main
                    </span>
                  </div>

                  {/* Dependents */}
                  {activeSub.dependents.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-6 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
                      No spouse or children registered yet. Add dependents using the form on the right.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeSub.dependents.map((dep, idx) => {
                        const suffix = dep.memberSuffix || String(idx + 1).padStart(2, '0');
                        return (
                          <div
                            key={dep.id}
                            className="p-3.5 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#0F172A]">
                                {dep.fullName}
                                <span className="ml-2 font-mono text-[11px] font-bold text-[#0F2744] bg-white border border-[#CBD8E8] px-1.5 py-0.5 rounded">
                                  {activeSub.membershipNumber}-{suffix}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#475569]">
                                {dep.relationship}
                                {dep.dateOfBirth ? ` · DOB: ${dep.dateOfBirth}` : ''}
                                {dep.nationalIdMasked ? ` · ID: ${dep.nationalIdMasked}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRemoveDependent(dep.id)}
                              className="p-2 text-[#64748B] hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                              title="Remove dependent"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add Dependent Form */}
                <form
                  onSubmit={handleAddDependent}
                  className="lg:col-span-5 bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl p-5 space-y-3"
                >
                  <h4 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
                    <Plus className="w-4 h-4 text-emerald-700" />
                    Register Spouse / Child / Dependent
                  </h4>
                  <label className="block space-y-1 text-xs font-medium text-[#475569]">
                    Full Name
                    <input
                      type="text"
                      required
                      value={newDepName}
                      onChange={(e) => setNewDepName(e.target.value)}
                      placeholder="e.g. Rudo Mugadza"
                      className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs font-medium text-[#475569]">
                      Relationship
                      <select
                        value={newDepRel}
                        onChange={(e) =>
                          setNewDepRel(
                            e.target.value as Exclude<MedicalAidRelationship, 'Principal Member'>,
                          )
                        }
                        className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                      >
                        {DEPENDENT_RELATIONSHIPS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs font-medium text-[#475569]">
                      Member Suffix
                      <input
                        type="text"
                        value={newDepSuffix}
                        onChange={(e) => setNewDepSuffix(e.target.value)}
                        placeholder={String(activeSub.dependents.length + 1).padStart(2, '0')}
                        className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] font-mono"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs font-medium text-[#475569]">
                      Date of Birth
                      <input
                        type="date"
                        value={newDepDob}
                        onChange={(e) => setNewDepDob(e.target.value)}
                        className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium text-[#475569]">
                      National ID / Birth Entry
                      <input
                        type="text"
                        value={newDepId}
                        onChange={(e) => setNewDepId(e.target.value)}
                        placeholder="Optional"
                        className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    Add Person to Card
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'profile' && (
              <MemberProfileTab
                sub={activeSub}
                onUserUpdated={onUserUpdated}
                setNotice={setNotice}
                setError={setError}
              />
            )}

            {activeTab === 'benefits' && <BenefitsTab sub={activeSub} />}

            {activeTab === 'claims' && (
              <ClaimsTab
                sub={activeSub}
                onUserUpdated={onUserUpdated}
                setNotice={setNotice}
                setError={setError}
              />
            )}

            {activeTab === 'providers' && <FindProviderTab sub={activeSub} />}

            {activeTab === 'preauth' && (
              <PreAuthTab
                sub={activeSub}
                onUserUpdated={onUserUpdated}
                setNotice={setNotice}
                setError={setError}
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsTab
                sub={activeSub}
                onUserUpdated={onUserUpdated}
                setNotice={setNotice}
                setError={setError}
              />
            )}

            {activeTab === 'emergency' && (
              <EmergencyTab
                sub={activeSub}
                onUserUpdated={onUserUpdated}
                setNotice={setNotice}
                setError={setError}
              />
            )}
          </div>
        </div>
      ) : (
        /* ──────────────── ENROLLMENT VIEW ──────────────── */
        <form
          onSubmit={handleJoin}
          className="bg-white border border-[#DCE5F0] rounded-2xl p-6 shadow-xs space-y-6"
        >
          <div>
            <h3 className="text-base font-display font-bold text-[#0F172A]">
              Step 1: Choose Your Zimbabwe Medical Aid Provider
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mt-3">
              {PROVIDERS.map((prov) => {
                const selected = provider === prov;
                return (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setProvider(prov)}
                    className={`px-3 py-3 rounded-xl text-xs font-semibold border text-center transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0F2744] text-white border-[#0F2744] shadow-xs'
                        : 'bg-[#F4F7FB] text-[#0F172A] border-[#CBD8E8] hover:border-blue-400'
                    }`}
                  >
                    {prov}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B] mt-2">{providerCatalog.description}</p>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-display font-bold text-[#0F172A]">
                Step 2: Select a Plan Package
              </h3>
              <div className="inline-flex rounded-lg border border-[#CBD8E8] overflow-hidden text-xs">
                {(['USD', 'ZWG'] as CurrencyCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCurrency(code)}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      currency === code ? 'bg-blue-700 text-white' : 'bg-white text-[#475569]'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TIER_ORDER.map((t) => {
                const p = providerCatalog.plans.find((x) => x.tier === t)!;
                const price = currency === 'ZWG' ? p.monthlyZwg : p.monthlyUsd;
                const isSelected = tier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTier(t)}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/70 ring-1 ring-blue-700'
                        : 'border-[#DCE5F0] bg-[#F8FAFC] hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase font-semibold text-blue-700">
                        {t}
                      </span>
                      <span className="text-sm font-display font-bold text-[#0F172A] tabular-nums">
                        {formatMoney(price, currency)}/mo
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#0F172A]">{p.name}</p>
                    <p className="text-[11px] text-[#475569]">{p.description}</p>
                    <ul className="space-y-1 pt-1">
                      {p.covers.map((item) => (
                        <li
                          key={item}
                          className="text-[11px] text-[#334155] flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h3 className="text-base font-display font-bold text-[#0F172A]">
              Step 3: Employment, Card Dates &amp; Membership Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block space-y-1 text-xs font-medium text-[#475569]">
                Medical Aid Type
                <select
                  value={medicalAidType}
                  onChange={(e) => setMedicalAidType(e.target.value as MedicalAidType)}
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                >
                  {MEDICAL_AID_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#475569]">
                Employment Status
                <select
                  value={employmentStatus}
                  onChange={(e) =>
                    setEmploymentStatus(e.target.value as MedicalAidEmploymentStatus)
                  }
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                >
                  <option value="employed">Employed (Company Pays Share)</option>
                  <option value="self_employed">Self-Employed (You Pay 100%)</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#475569]">
                Member Number (Optional)
                <input
                  type="text"
                  value={membershipNumber}
                  onChange={(e) => setMembershipNumber(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A] font-mono"
                />
              </label>

              {employmentStatus === 'employed' && (
                <>
                  <label className="block space-y-1 text-xs font-medium text-[#475569] sm:col-span-2">
                    Company / Employer Name
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. Econet Wireless Zimbabwe"
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-medium text-[#475569]">
                    Company Pays (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={employerSharePercent}
                      onChange={(e) => setEmployerSharePercent(Number(e.target.value))}
                      className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                    />
                  </label>
                </>
              )}

              <label className="block space-y-1 text-xs font-medium text-[#475569]">
                Membership Start Date
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setExpiryDate(defaultExpiryDate(e.target.value));
                  }}
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#475569]">
                Card Expiry Date
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-xs text-[#0F172A]"
                />
              </label>
            </div>
          </div>

          {/* Step 4: Dependents */}
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <h3 className="text-base font-display font-bold text-[#0F172A]">
              Step 4: Register Family / Dependents on Card (Optional)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <input
                type="text"
                value={draftDepName}
                onChange={(e) => setDraftDepName(e.target.value)}
                placeholder="Full name"
                className="lg:col-span-2 bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
              />
              <select
                value={draftDepRel}
                onChange={(e) =>
                  setDraftDepRel(
                    e.target.value as Exclude<MedicalAidRelationship, 'Principal Member'>,
                  )
                }
                className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
              >
                {DEPENDENT_RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={draftDepSuffix}
                onChange={(e) => setDraftDepSuffix(e.target.value)}
                placeholder={`Suffix (${String(draftDependents.length + 1).padStart(2, '0')})`}
                className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] font-mono"
              />
              <input
                type="date"
                value={draftDepDob}
                onChange={(e) => setDraftDepDob(e.target.value)}
                aria-label="Dependent Date of Birth"
                className="bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
              />
              <button
                type="button"
                onClick={handleAddDraftDependent}
                className="inline-flex items-center justify-center gap-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg px-3 py-2 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {draftDependents.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {draftDependents.map((d) => (
                  <span
                    key={d.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F4F7FB] border border-[#CBD8E8] text-xs text-[#0F172A]"
                  >
                    <strong>{d.fullName}</strong> ({d.relationship}, -{d.memberSuffix})
                    <button
                      type="button"
                      onClick={() =>
                        setDraftDependents((prev) => prev.filter((item) => item.id !== d.id))
                      }
                      className="text-red-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl p-4">
            <div className="space-y-0.5">
              <p className="text-xs text-[#64748B]">
                Monthly Total: <strong>{formatMoney(previewMonthly, currency)}</strong> · Your Share:{' '}
                <strong className="text-emerald-700">
                  {formatMoney(previewMemberShare, currency)}/mo
                </strong>
              </p>
              <p className="text-[11px] text-[#475569]">
                Includes digital QR card, 7 benefit buckets, claims, provider finder,
                pre-authorisation &amp; emergency profile.
              </p>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-3 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs cursor-pointer shrink-0"
            >
              Activate {provider} Card
            </button>
          </div>
        </form>
      )}

      {/* ──────────────── EDUCATIONAL GUIDE ──────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DCE5F0] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="text-sm font-display font-bold text-[#0F172A] flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-700" />
            What Medical Aid Usually Covers
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#334155]">
            {[
              'GP visits & clinic consultations',
              'Hospital bed, theatre & operation',
              'Prescription pharmacy medicine',
              'Specialists (surgeon, paediatrician, etc.)',
              'Blood tests, X-rays, scans & ultrasounds',
              'Chronic meds (BP, diabetes, asthma, HIV)',
              'Dental & optical (depending on plan)',
              'Maternity & antenatal (after waiting period)',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-[#DCE5F0] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="text-sm font-display font-bold text-[#0F172A] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            What Medical Aid Does NOT Cover
          </h3>
          <ul className="space-y-2 text-xs text-[#334155]">
            <li>
              <strong>Waiting periods:</strong> First 3 months for general claims; 9–12 months for
              maternity or pre-existing conditions.
            </li>
            <li>
              <strong>Missed payments:</strong> Missing 2–3 monthly premiums suspends your card so
              you cannot use it.
            </li>
            <li>
              <strong>Yearly benefit limits:</strong> Once a limit (e.g. dental) is used up, you pay
              out of pocket until next year.
            </li>
            <li>
              <strong>Cosmetic surgery:</strong> Excluded unless medically required.
            </li>
          </ul>
        </div>
      </div>

      {/* Real-Life Example + Provider Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-display font-bold text-emerald-900 flex items-center gap-2">
            <Info className="w-4 h-4" /> Real-Life Example: Tafadzwa
          </h3>
          <p className="text-xs text-emerald-900/90 leading-relaxed">
            Tafadzwa pays <strong>$45/month</strong> for medical aid. One day he gets appendicitis
            and his hospital bill is <strong>$1,200</strong>.
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
              <p className="text-[10px] text-[#64748B]">Medical Aid Pays</p>
              <p className="text-base font-bold text-emerald-700">$1,000</p>
            </div>
            <div className="bg-white border border-amber-200 rounded-lg p-2.5">
              <p className="text-[10px] text-[#64748B]">Tafadzwa Shortfall</p>
              <p className="text-base font-bold text-amber-800">$200</p>
            </div>
          </div>
          <p className="text-[11px] text-emerald-900/80 pt-1">
            Tip: Always ask before treatment: “Do you accept my medical aid?” and “Will there be a
            shortfall?”
          </p>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#DCE5F0] rounded-2xl p-5 space-y-3 shadow-xs overflow-x-auto">
          <h3 className="text-sm font-display font-bold text-[#0F172A] flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-700" />
            CIMAS vs First Mutual vs PSMAS vs Cellmed vs Bonvie
          </h3>
          <table className="w-full text-xs text-left min-w-[480px]">
            <thead className="bg-[#F4F7FB] text-[#64748B]">
              <tr>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">Basic</th>
                <th className="px-3 py-2 font-medium">Standard</th>
                <th className="px-3 py-2 font-medium">Comprehensive</th>
                <th className="px-3 py-2 font-medium">Best For</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              <tr>
                <td className="px-3 py-2 font-semibold">CIMAS</td>
                <td className="px-3 py-2 tabular-nums">$32/mo</td>
                <td className="px-3 py-2 tabular-nums">$65/mo</td>
                <td className="px-3 py-2 tabular-nums">$130/mo</td>
                <td className="px-3 py-2 text-[#475569]">Widest private hospitals</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">First Mutual</td>
                <td className="px-3 py-2 tabular-nums">$28/mo</td>
                <td className="px-3 py-2 tabular-nums">$58/mo</td>
                <td className="px-3 py-2 tabular-nums">$115/mo</td>
                <td className="px-3 py-2 text-[#475569]">Families &amp; pharmacies</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">PSMAS</td>
                <td className="px-3 py-2 tabular-nums">$25/mo</td>
                <td className="px-3 py-2 tabular-nums">$50/mo</td>
                <td className="px-3 py-2 tabular-nums">$95/mo</td>
                <td className="px-3 py-2 text-[#475569]">Budget &amp; civil servants</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">Cellmed</td>
                <td className="px-3 py-2 tabular-nums">$29/mo</td>
                <td className="px-3 py-2 tabular-nums">$62/mo</td>
                <td className="px-3 py-2 tabular-nums">$125/mo</td>
                <td className="px-3 py-2 text-[#475569]">Corporate fast claims</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">Bonvie</td>
                <td className="px-3 py-2 tabular-nums">$27/mo</td>
                <td className="px-3 py-2 tabular-nums">$56/mo</td>
                <td className="px-3 py-2 tabular-nums">$112/mo</td>
                <td className="px-3 py-2 text-[#475569]">Modern wellness &amp; dental</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

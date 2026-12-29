import { useState } from 'react';
import {
  User,
  Upload,
  CheckCircle2,
  FileText,
  Search,
  MapPin,
  Phone,
  ClipboardCheck,
  Wallet,
  Siren,
  HeartPulse,
  Building2,
  Image as ImageIcon,
} from 'lucide-react';
import { apiRequest } from '../api';
import {
  BLOOD_GROUPS,
  EMERGENCY_CONTACTS,
  MEDICAL_AID_SERVICE_TYPES,
  MEDICAL_PROVIDER_DIRECTORY,
  type BloodGroup,
  type MedicalAidClaimStatus,
  type MedicalAidMemberProfile,
  type MedicalAidPaymentMethod,
  type MedicalAidSubscription,
} from '../medicalAid';
import { formatMoney, formatRelativeTime } from '../i18n';
import type { UserSessionPayload } from '../types';
import { compressImageFile } from './medicalAidImage';

const HOSPITAL_OPTIONS = [
  'Avenues Clinic (Harare)',
  'Borrowdale Trauma Centre (Harare)',
  'Parirenyatwa Group of Hospitals (Harare)',
  'West End Hospital (Harare)',
  'Mater Dei Hospital (Bulawayo)',
  'Midlands Private Hospital (Gweru)',
  'Murambi Garden Clinic (Mutare)',
  'Citmed Hospital & Clinic (Chitungwiza)',
];

interface CommonTabProps {
  sub: MedicalAidSubscription;
  onUserUpdated: (user: UserSessionPayload) => void;
  setNotice: (msg: string) => void;
  setError: (msg: string) => void;
}

/* ──────────────── 1. MEMBER PROFILE ──────────────── */
export function MemberProfileTab({ sub, onUserUpdated, setNotice, setError }: CommonTabProps) {
  const initial = sub.profile!;
  const [fullName, setFullName] = useState(initial?.fullName || '');
  const [dateOfBirth, setDateOfBirth] = useState(initial?.dateOfBirth || '');
  const [gender, setGender] = useState<MedicalAidMemberProfile['gender']>(initial?.gender || 'Prefer not to say');
  const [phone, setPhone] = useState(initial?.phone || '');
  const [email, setEmail] = useState(initial?.email || '');
  const [homeAddress, setHomeAddress] = useState(initial?.homeAddress || '');
  const [nationalId, setNationalId] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<string | null | undefined>(initial?.profilePhoto);
  const [busy, setBusy] = useState(false);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageFile(file, 320, 0.8);
      setProfilePhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process photo.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          dateOfBirth: dateOfBirth.trim(),
          gender,
          phone: phone.trim(),
          email: email.trim(),
          homeAddress: homeAddress.trim(),
          nationalId: nationalId.trim() || undefined,
          profilePhoto: profilePhoto === undefined ? undefined : profilePhoto,
        }),
      });
      onUserUpdated(res.user);
      setNationalId('');
      setNotice('Member profile saved and updated on your Medical Aid Card.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update member profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {profilePhoto ? (
            <img
              src={profilePhoto}
              alt={fullName}
              className="w-16 h-16 rounded-2xl object-cover border border-[#CBD8E8]"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <User className="w-7 h-7" />
            </div>
          )}
          <div className="space-y-1">
            <h4 className="text-sm font-display font-semibold text-[#0F172A]">Principal Member Profile</h4>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
                <input type="file" accept="image/*" className="sr-only" onChange={handlePhotoPick} />
              </label>
              {profilePhoto && (
                <button
                  type="button"
                  onClick={() => setProfilePhoto(null)}
                  className="text-xs text-amber-800 hover:text-red-700 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="text-xs text-[#64748B]">
          Saved National ID: <span className="font-mono font-semibold text-[#0F172A]">{initial?.nationalIdMasked || '••••'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Full Name
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Date of Birth
          <input
            type="date"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Gender
          <select
            value={gender}
            onChange={(e) => setGender(e.target.value as MedicalAidMemberProfile['gender'])}
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          >
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other">Other</option>
            <option value="Prefer not to say">Prefer not to say</option>
          </select>
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Phone Number
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+263 77 123 4567"
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Email Address
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          National ID Number (Stored Masked)
          <input
            type="text"
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value)}
            placeholder="e.g. 63-123456A78"
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>
      </div>

      <label className="block space-y-1 text-xs font-medium text-[#475569]">
        Home Address
        <input
          type="text"
          value={homeAddress}
          onChange={(e) => setHomeAddress(e.target.value)}
          placeholder="Street address, suburb, city"
          className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
        />
      </label>

      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
      >
        <CheckCircle2 className="w-4 h-4" />
        Save Member Profile
      </button>
    </form>
  );
}

/* ──────────────── 4. BENEFITS & BALANCES ──────────────── */
export function BenefitsTab({ sub }: { sub: MedicalAidSubscription }) {
  const benefits = sub.benefits;
  if (!benefits) return null;
  const rows = [
    benefits.outpatient,
    benefits.inpatient,
    benefits.dental,
    benefits.optical,
    benefits.pharmacy,
    benefits.maternity,
    benefits.chronic,
  ];
  const annualLeft = Math.max(0, sub.annualLimit - sub.usedAmount);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
          <p className="text-xs text-[#64748B]">Annual Overall Limit</p>
          <p className="text-xl font-display font-bold text-[#0F172A] tabular-nums mt-0.5">
            {formatMoney(sub.annualLimit, sub.currency)}
          </p>
        </div>
        <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl">
          <p className="text-xs text-[#64748B]">Total Utilized</p>
          <p className="text-xl font-display font-bold text-blue-700 tabular-nums mt-0.5">
            {formatMoney(sub.usedAmount, sub.currency)}
          </p>
        </div>
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
          <p className="text-xs text-emerald-800">Overall Balance Left</p>
          <p className="text-xl font-display font-bold text-emerald-800 tabular-nums mt-0.5">
            {formatMoney(annualLeft, sub.currency)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rows.map((b) => {
          const left = Math.max(0, b.limit - b.used);
          const pct = Math.min(100, Math.round((b.used / Math.max(1, b.limit)) * 100));
          return (
            <div key={b.label} className="p-4 bg-white border border-[#DCE5F0] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F172A]">{b.label}</p>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    b.covered
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {b.covered ? 'Covered' : 'Limited / Waiting'}
                </span>
              </div>
              <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div className="h-full bg-blue-700 rounded-full" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#64748B]">
                  Limit: <strong className="text-[#0F172A]">{formatMoney(b.limit, sub.currency)}</strong>
                </span>
                <span className="text-emerald-700 font-semibold">
                  Left: {formatMoney(left, sub.currency)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ──────────────── 5. CLAIMS ──────────────── */
export function ClaimsTab({ sub, onUserUpdated, setNotice, setError }: CommonTabProps) {
  const [hospital, setHospital] = useState(HOSPITAL_OPTIONS[0]);
  const [serviceType, setServiceType] = useState<string>(MEDICAL_AID_SERVICE_TYPES[1]);
  const [treatmentDate, setTreatmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [billedAmount, setBilledAmount] = useState('450');
  const [notes, setNotes] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const handleReceiptPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageFile(file, 640, 0.72);
      setReceiptPhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process receipt image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/claim', {
        method: 'POST',
        body: JSON.stringify({
          hospitalName: hospital,
          serviceType,
          treatmentDate,
          billedAmount: Number(billedAmount),
          receiptPhoto: receiptPhoto || undefined,
          notes: notes.trim(),
        }),
      });
      onUserUpdated(res.user);
      setNotes('');
      setReceiptPhoto('');
      setNotice('Claim submitted with status Pending. Your benefit balance has been updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit claim.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (claimId: string, status: MedicalAidClaimStatus) => {
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>(
        `/api/medical-aid/claims/${encodeURIComponent(claimId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
      onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update claim status.');
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'paid') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (status === 'approved') return 'bg-blue-100 text-blue-800 border-blue-300';
    if (status === 'rejected') return 'bg-red-100 text-red-800 border-red-300';
    return 'bg-amber-100 text-amber-800 border-amber-300';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-3.5 bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl p-5">
        <h4 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-700" /> Submit a Medical Claim
        </h4>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Doctor / Hospital Name
          <input
            type="text"
            required
            list="zw-hospital-list"
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />
          <datalist id="zw-hospital-list">
            {HOSPITAL_OPTIONS.map((h) => <option key={h} value={h} />)}
          </datalist>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Date of Treatment
            <input
              type="date"
              required
              value={treatmentDate}
              onChange={(e) => setTreatmentDate(e.target.value)}
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Amount Claimed ({sub.currency})
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={billedAmount}
              onChange={(e) => setBilledAmount(e.target.value)}
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] tabular-nums"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Benefit Category / Service
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          >
            {MEDICAL_AID_SERVICE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>

        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Diagnosis / Notes
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Consultation & blood test"
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />
        </label>

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#475569]">Receipt / Invoice Photo</p>
          <label className="flex items-center justify-center gap-2 border border-dashed border-[#94A3B8] bg-white hover:bg-blue-50/40 rounded-lg px-3 py-3 text-xs text-blue-800 cursor-pointer">
            <Upload className="w-4 h-4" />
            {receiptPhoto ? 'Replace Receipt Photo' : 'Upload Receipt / Invoice Photo'}
            <input type="file" accept="image/*" className="sr-only" onChange={handleReceiptPick} />
          </label>
          {receiptPhoto && (
            <div className="flex items-center justify-between gap-2 bg-white border border-[#DCE5F0] rounded-lg p-2">
              <img src={receiptPhoto} alt="Claim receipt preview" className="h-12 w-12 object-cover rounded" />
              <span className="text-[11px] text-emerald-700 font-medium flex-1">Receipt attached</span>
              <button
                type="button"
                onClick={() => setReceiptPhoto('')}
                className="text-[11px] text-amber-800 hover:text-red-700 cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Submit Claim
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-display font-semibold text-[#0F172A]">Submitted Claims</h4>
          <span className="text-xs text-[#64748B]">{sub.claims.length} claim(s)</span>
        </div>

        {sub.claims.length === 0 ? (
          <p className="text-xs text-[#64748B] py-10 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
            No claims submitted yet. Use the form to submit a hospital, pharmacy, dental, or GP claim with a receipt photo.
          </p>
        ) : (
          <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
            {sub.claims.map((claim) => (
              <div key={claim.id} className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      {claim.hospitalName} · <span className="font-mono text-[#64748B]">{claim.claimReference}</span>
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      {claim.serviceType} · Treatment: {claim.treatmentDate || new Date(claim.createdAt).toLocaleDateString()}
                    </p>
                    {claim.notes && <p className="text-[11px] text-[#64748B] mt-0.5">{claim.notes}</p>}
                  </div>
                  <div className="text-right space-y-1">
                    <p className="text-xs font-mono font-bold text-[#0F172A] tabular-nums">
                      {formatMoney(claim.billedAmount, claim.currency)}
                    </p>
                    <span className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${statusBadge(claim.status)}`}>
                      {claim.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                {claim.receiptPhoto && (
                  <div className="flex items-center gap-2">
                    <img src={claim.receiptPhoto} alt="Receipt" className="h-12 w-12 object-cover rounded border border-[#CBD8E8]" />
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                      <ImageIcon className="w-3.5 h-3.5" /> Receipt attached
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] text-[11px]">
                  <span className="text-emerald-700 font-medium">
                    Covered: {formatMoney(claim.coveredAmount, claim.currency)}
                  </span>
                  <span className="text-amber-800 font-medium">
                    Shortfall: {formatMoney(claim.shortfallAmount, claim.currency)}
                  </span>
                  <select
                    aria-label="Update claim status"
                    disabled={busy}
                    value={claim.status === 'pending' || claim.status === 'approved' || claim.status === 'rejected' || claim.status === 'paid' ? claim.status : 'pending'}
                    onChange={(e) => void handleStatusChange(claim.id, e.target.value as MedicalAidClaimStatus)}
                    className="bg-white border border-[#CBD8E8] rounded px-2 py-1 text-[11px] text-[#0F172A]"
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ──────────────── 6. FIND A PROVIDER ──────────────── */
export function FindProviderTab({ sub }: { sub: MedicalAidSubscription }) {
  const [category, setCategory] = useState<'All' | 'Hospital' | 'Doctor / Clinic' | 'Pharmacy' | 'Dentist'>('All');
  const [query, setQuery] = useState('');
  const [onlyMyAid, setOnlyMyAid] = useState(true);

  const filtered = MEDICAL_PROVIDER_DIRECTORY.filter((p) => {
    if (category !== 'All' && p.category !== category) return false;
    if (onlyMyAid && !p.acceptedAids.includes(sub.provider)) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.town.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by town or name (e.g. Harare, Bulawayo, Mutare, Gweru, Masvingo)…"
            className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg pl-9 pr-3 py-2 text-xs text-[#0F172A]"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#334155] shrink-0 px-3 py-2 bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg cursor-pointer">
          <input
            type="checkbox"
            checked={onlyMyAid}
            onChange={(e) => setOnlyMyAid(e.target.checked)}
          />
          Accepts {sub.provider}
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['All', 'Hospital', 'Doctor / Clinic', 'Pharmacy', 'Dentist'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              category === cat
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white text-[#475569] border-[#CBD8E8] hover:border-blue-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.length === 0 ? (
          <p className="text-xs text-[#64748B] md:col-span-2 py-8 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
            No providers matched your search. Try clearing the town filter or showing all medical aids.
          </p>
        ) : (
          filtered.map((p) => (
            <div key={p.id} className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    {p.name}
                  </p>
                  <p className="text-[11px] text-[#64748B]">{p.category} · {p.town}</p>
                </div>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  {p.town}
                </span>
              </div>
              <p className="text-xs text-[#475569]">{p.address}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={`tel:${p.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-blue-800 bg-white border border-[#CBD8E8] hover:border-blue-400 rounded-lg"
                >
                  <Phone className="w-3 h-3" /> {p.phone}
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.mapsQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  <MapPin className="w-3 h-3" /> Directions
                </a>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ──────────────── 7. PRE-AUTHORISATION ──────────────── */
export function PreAuthTab({ sub, onUserUpdated, setNotice, setError }: CommonTabProps) {
  const [procedureName, setProcedureName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [hospitalName, setHospitalName] = useState(HOSPITAL_OPTIONS[0]);
  const [expectedDate, setExpectedDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [estimatedCost, setEstimatedCost] = useState('1200');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const list = sub.preAuths || [];

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/pre-auth', {
        method: 'POST',
        body: JSON.stringify({
          procedureName: procedureName.trim(),
          doctorName: doctorName.trim(),
          hospitalName: hospitalName.trim(),
          expectedDate,
          estimatedCost: Number(estimatedCost),
          notes: notes.trim(),
        }),
      });
      onUserUpdated(res.user);
      setProcedureName('');
      setDoctorName('');
      setNotes('');
      setNotice('Pre-authorisation request logged with a unique authorisation number.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request pre-authorisation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleRequest} className="lg:col-span-5 space-y-3.5 bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl p-5">
        <h4 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-blue-700" /> Request Pre-Authorisation
        </h4>
        <p className="text-[11px] text-[#64748B]">
          Get written approval before a planned hospital admission or surgical operation.
        </p>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Procedure Name
          <input
            type="text"
            required
            value={procedureName}
            onChange={(e) => setProcedureName(e.target.value)}
            placeholder="e.g. Appendectomy / MRI Scan / Dental Crown"
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Doctor Name
          <input
            type="text"
            required
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            placeholder="e.g. Dr. T. Moyo"
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />
        </label>
        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Hospital / Facility
          <input
            type="text"
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Expected Date
            <input
              type="date"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A]"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Est. Cost ({sub.currency})
            <input
              type="number"
              min="0"
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(e.target.value)}
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] tabular-nums"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          Request Approval Number
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        <h4 className="text-sm font-display font-semibold text-[#0F172A]">Authorisation Requests</h4>
        {list.length === 0 ? (
          <p className="text-xs text-[#64748B] py-10 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
            No pre-authorisation requests yet.
          </p>
        ) : (
          <div className="space-y-3">
            {list.map((pa) => (
              <div key={pa.id} className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">{pa.procedureName}</p>
                    <p className="text-[11px] text-[#475569]">{pa.doctorName} · {pa.hospitalName}</p>
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                    {pa.authNumber}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between text-[11px] text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                  <span>Scheduled: {pa.expectedDate}</span>
                  <span>Est: {formatMoney(pa.estimatedCost, pa.currency)}</span>
                  <span className="capitalize font-semibold text-amber-800">{pa.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ──────────────── 8. PAYMENTS ──────────────── */
export function PaymentsTab({ sub, onUserUpdated, setNotice, setError }: CommonTabProps) {
  const [method, setMethod] = useState<MedicalAidPaymentMethod>('EcoCash');
  const [busy, setBusy] = useState(false);

  const memberShare =
    sub.employmentStatus === 'employed'
      ? Math.round(sub.monthlyPremium * (1 - (sub.employerSharePercent ?? 50) / 100) * 100) / 100
      : sub.monthlyPremium;
  const payments = sub.payments || [];

  const handlePayNow = async (selected: MedicalAidPaymentMethod) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/pay-monthly', {
        method: 'POST',
        body: JSON.stringify({ method: selected }),
      });
      onUserUpdated(res.user);
      setNotice(`Monthly premium of ${formatMoney(memberShare, sub.currency)} paid via ${selected}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1">
          <p className="text-xs text-[#64748B]">Monthly Premium Due</p>
          <p className="text-xl font-display font-bold text-[#0F172A] tabular-nums">
            {formatMoney(memberShare, sub.currency)}
          </p>
          {sub.employmentStatus === 'employed' && (
            <p className="text-[11px] text-emerald-700">
              Total {formatMoney(sub.monthlyPremium, sub.currency)} ({sub.employerSharePercent ?? 50}% employer paid)
            </p>
          )}
        </div>
        <div className="p-4 bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl space-y-1">
          <p className="text-xs text-[#64748B]">Next Due Date</p>
          <p className="text-xl font-display font-bold text-[#0F172A]">
            {new Date(sub.nextDueDate).toLocaleDateString()}
          </p>
          <p className="text-[11px] text-[#475569]">Avoid 2–3 month suspension</p>
        </div>
        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
          <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-blue-700" /> Pay Now
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(['EcoCash', 'USD', 'Bank Transfer'] as MedicalAidPaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`px-2 py-1.5 rounded text-[11px] font-semibold border cursor-pointer ${
                  method === m
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-[#334155] border-[#CBD8E8]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePayNow(method)}
            className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            Pay {formatMoney(memberShare, sub.currency)} via {method}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-display font-semibold text-[#0F172A]">Payment History</h4>
        {payments.length === 0 ? (
          <p className="text-xs text-[#64748B] py-8 text-center bg-[#F8FAFC] border border-[#DCE5F0] rounded-xl">
            No premium payments recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#DCE5F0] rounded-xl">
            <table className="w-full text-xs text-left min-w-[460px]">
              <thead className="bg-[#F4F7FB] text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Reference</th>
                  <th className="px-4 py-2.5 font-medium">Method</th>
                  <th className="px-4 py-2.5 font-medium">Period</th>
                  <th className="px-4 py-2.5 font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#0F172A]">{p.reference}</td>
                    <td className="px-4 py-2.5">{p.method}</td>
                    <td className="px-4 py-2.5">{p.periodLabel}</td>
                    <td className="px-4 py-2.5 font-semibold tabular-nums">{formatMoney(p.amount, p.currency)}</td>
                    <td className="px-4 py-2.5 text-emerald-700 font-semibold capitalize">{p.status}</td>
                    <td className="px-4 py-2.5 text-[#64748B]">{formatRelativeTime(p.paidAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ──────────────── 9. EMERGENCY ──────────────── */
export function EmergencyTab({ sub, onUserUpdated, setNotice, setError }: CommonTabProps) {
  const initial = sub.emergency || {
    nextOfKinName: '',
    nextOfKinPhone: '',
    bloodGroup: 'Unknown' as BloodGroup,
    allergies: 'None recorded',
  };
  const [nextOfKinName, setNextOfKinName] = useState(initial.nextOfKinName);
  const [nextOfKinPhone, setNextOfKinPhone] = useState(initial.nextOfKinPhone);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(initial.bloodGroup);
  const [allergies, setAllergies] = useState(initial.allergies);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ user: UserSessionPayload }>('/api/medical-aid/emergency', {
        method: 'PATCH',
        body: JSON.stringify({
          nextOfKinName: nextOfKinName.trim(),
          nextOfKinPhone: nextOfKinPhone.trim(),
          bloodGroup,
          allergies: allergies.trim() || 'None recorded',
        }),
      });
      onUserUpdated(res.user);
      setNotice('Emergency profile saved inside your Banking Vault.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save emergency info.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-4">
        <div className="p-5 bg-red-50 border border-red-200 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 text-red-800">
            <Siren className="w-5 h-5" />
            <h4 className="text-sm font-display font-bold">Emergency Dispatch &amp; Ambulance</h4>
          </div>
          <a
            href="tel:994"
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold text-white bg-red-700 hover:bg-red-800 shadow-sm"
          >
            <Phone className="w-4 h-4" /> Call Ambulance Now (994)
          </a>
          <div className="space-y-2 pt-1">
            {EMERGENCY_CONTACTS.map((c) => (
              <div key={c.name} className="flex items-center justify-between gap-2 bg-white border border-red-200/80 rounded-lg px-3 py-2">
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">{c.name}</p>
                  <p className="text-[10px] text-[#64748B]">{c.note}</p>
                </div>
                <a
                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                  className="text-xs font-mono font-bold text-red-700 hover:underline shrink-0"
                >
                  {c.phone}
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="lg:col-span-7 bg-[#F8FAFC] border border-[#DCE5F0] rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-display font-semibold text-[#0F172A] flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-red-600" /> Personal Emergency Profile
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Next of Kin Name
            <input
              type="text"
              value={nextOfKinName}
              onChange={(e) => setNextOfKinName(e.target.value)}
              placeholder="Full name"
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Next of Kin Phone
            <input
              type="tel"
              value={nextOfKinPhone}
              onChange={(e) => setNextOfKinPhone(e.target.value)}
              placeholder="+263 77 ..."
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#475569]">
            Blood Group
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
            >
              {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs font-medium text-[#475569]">
          Known Allergies &amp; Medical Alerts
          <textarea
            rows={3}
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder="e.g. Penicillin allergy, asthma, diabetic…"
            className="w-full bg-white border border-[#CBD8E8] rounded-lg px-3.5 py-2 text-sm text-[#0F172A]"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Save Emergency Profile
        </button>
      </form>
    </div>
  );
}

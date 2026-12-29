import type { CurrencyCode } from './types';

export type MedicalAidProvider =
  | 'CIMAS'
  | 'First Mutual Health'
  | 'PSMAS'
  | 'Fidelity'
  | 'NASH'
  | 'Cellmed'
  | 'Bonvie';

export type MedicalAidPlanTier = 'basic' | 'standard' | 'comprehensive';

export type MedicalAidEmploymentStatus = 'employed' | 'self_employed';

export type MedicalAidType =
  | 'Individual'
  | 'Family'
  | 'Corporate / Employer Group'
  | 'Student'
  | 'Senior / Pensioner';

export type MedicalAidRelationship =
  | 'Principal Member'
  | 'Spouse'
  | 'Child'
  | 'Parent'
  | 'Dependent';

export type MedicalAidClaimStatus = 'pending' | 'approved' | 'rejected' | 'paid';

export type MedicalAidPaymentMethod = 'EcoCash' | 'USD' | 'Bank Transfer';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';

export const BLOOD_GROUPS: BloodGroup[] = [
  'O+',
  'O-',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'Unknown',
];

export const MEDICAL_AID_TYPES: MedicalAidType[] = [
  'Individual',
  'Family',
  'Corporate / Employer Group',
  'Student',
  'Senior / Pensioner',
];

export const DEPENDENT_RELATIONSHIPS: Exclude<MedicalAidRelationship, 'Principal Member'>[] = [
  'Spouse',
  'Child',
  'Parent',
  'Dependent',
];

export const MEDICAL_AID_SERVICE_TYPES = [
  'Out-patient / GP Visit',
  'Hospital Admission',
  'Pharmacy Medicine',
  'Specialist',
  'Lab Tests & Scans',
  'Dental',
  'Optical / Glasses',
  'Maternity',
  'Chronic Medication',
] as const;

export type MedicalAidServiceType = (typeof MEDICAL_AID_SERVICE_TYPES)[number];

export interface MedicalAidMemberProfile {
  fullName: string;
  dateOfBirth: string;
  gender: 'Female' | 'Male' | 'Other' | 'Prefer not to say';
  phone: string;
  email: string;
  homeAddress: string;
  nationalIdMasked: string;
  hasNationalId: boolean;
  profilePhoto?: string;
}

export interface MedicalAidMember {
  id: string;
  fullName: string;
  relationship: MedicalAidRelationship;
  memberSuffix?: string;
  nationalIdMasked: string;
  dateOfBirth: string;
}

export interface MedicalAidBenefitBucket {
  label: string;
  limit: number;
  used: number;
  covered: boolean;
}

export interface MedicalAidBenefits {
  outpatient: MedicalAidBenefitBucket;
  inpatient: MedicalAidBenefitBucket;
  dental: MedicalAidBenefitBucket;
  optical: MedicalAidBenefitBucket;
  pharmacy: MedicalAidBenefitBucket;
  maternity: MedicalAidBenefitBucket;
  chronic: MedicalAidBenefitBucket;
}

export interface MedicalAidClaim {
  id: string;
  claimReference: string;
  providerName: string;
  serviceType: MedicalAidServiceType | string;
  treatmentDate?: string;
  billedAmount: number;
  coveredAmount: number;
  shortfallAmount: number;
  currency: CurrencyCode;
  status: MedicalAidClaimStatus | 'shortfall_due' | 'settled' | 'pending_verification';
  hospitalName: string;
  receiptPhoto?: string;
  createdAt: string;
  notes: string;
}

export interface MedicalAidPreAuth {
  id: string;
  authNumber: string;
  procedureName: string;
  doctorName: string;
  hospitalName: string;
  expectedDate: string;
  estimatedCost: number;
  currency: CurrencyCode;
  status: 'pending' | 'approved' | 'rejected';
  notes: string;
  createdAt: string;
}

export interface MedicalAidPaymentRecord {
  id: string;
  reference: string;
  amount: number;
  currency: CurrencyCode;
  method: MedicalAidPaymentMethod;
  periodLabel: string;
  status: 'paid' | 'pending';
  paidAt: string;
}

export interface MedicalAidEmergencyInfo {
  nextOfKinName: string;
  nextOfKinPhone: string;
  bloodGroup: BloodGroup;
  allergies: string;
}

export interface MedicalAidSubscription {
  id: string;
  provider: MedicalAidProvider;
  planTier: MedicalAidPlanTier;
  planName: string;
  medicalAidType?: MedicalAidType;
  employmentStatus?: MedicalAidEmploymentStatus;
  companyName?: string;
  employerSharePercent?: number;
  membershipNumber: string;
  monthlyPremium: number;
  currency: CurrencyCode;
  status: 'active' | 'suspended_non_payment' | 'pending_activation';
  monthsPaid: number;
  joinedAt: string;
  expiryDate?: string;
  nextDueDate: string;
  qrPayload?: string;
  profile?: MedicalAidMemberProfile;
  dependents: MedicalAidMember[];
  annualLimit: number;
  usedAmount: number;
  benefits?: MedicalAidBenefits;
  claims: MedicalAidClaim[];
  preAuths?: MedicalAidPreAuth[];
  payments?: MedicalAidPaymentRecord[];
  emergency?: MedicalAidEmergencyInfo;
}

export interface MedicalProviderDirectoryItem {
  id: string;
  name: string;
  category: 'Hospital' | 'Doctor / Clinic' | 'Pharmacy' | 'Dentist';
  town: string;
  address: string;
  phone: string;
  acceptedAids: MedicalAidProvider[];
  mapsQuery: string;
}

export const EMERGENCY_CONTACTS = [
  { name: 'Zimbabwe National Emergency', phone: '999', note: 'Police / Fire / Ambulance' },
  { name: 'Medical Ambulance (Toll-Free)', phone: '994', note: 'Public Ambulance Dispatch' },
  { name: 'MARS Ambulance Service', phone: '+263 24 270 0666', note: 'Private 24hr Trauma & Evacuation' },
  { name: 'ACE Air & Ambulance', phone: '+263 24 230 1301', note: 'Road & Air Emergency Response' },
  { name: 'Netstar / Rescue Control', phone: '+263 77 219 1111', note: '24/7 Emergency Medical Assist' },
];

export const MEDICAL_PROVIDER_DIRECTORY: MedicalProviderDirectoryItem[] = [
  {
    id: 'prov-avenues',
    name: 'Avenues Clinic',
    category: 'Hospital',
    town: 'Harare',
    address: 'cnr Baines Ave & Mazowe St, Harare',
    phone: '+263 24 225 1180',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'PSMAS', 'Fidelity', 'Cellmed', 'Bonvie'],
    mapsQuery: 'Avenues Clinic Baines Ave Harare Zimbabwe',
  },
  {
    id: 'prov-borrowdale-trauma',
    name: 'Borrowdale Trauma Centre',
    category: 'Hospital',
    town: 'Harare',
    address: '15 Borrowdale Road, Borrowdale, Harare',
    phone: '+263 24 288 6921',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'Cellmed', 'Bonvie', 'Fidelity'],
    mapsQuery: 'Borrowdale Trauma Centre Harare Zimbabwe',
  },
  {
    id: 'prov-west-end',
    name: 'West End Hospital',
    category: 'Hospital',
    town: 'Harare',
    address: '13 Baines Avenue, Harare',
    phone: '+263 24 279 3491',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'Fidelity', 'NASH'],
    mapsQuery: 'West End Hospital Harare Zimbabwe',
  },
  {
    id: 'prov-parirenyatwa',
    name: 'Parirenyatwa Group of Hospitals',
    category: 'Hospital',
    town: 'Harare',
    address: 'Mazowe Street, Harare',
    phone: '+263 24 270 1555',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'Fidelity', 'NASH', 'Cellmed', 'Bonvie'],
    mapsQuery: 'Parirenyatwa Hospital Harare Zimbabwe',
  },
  {
    id: 'prov-mater-dei',
    name: 'Mater Dei Hospital',
    category: 'Hospital',
    town: 'Bulawayo',
    address: '2nd Street Ext, Malindela, Bulawayo',
    phone: '+263 29 224 0000',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'PSMAS', 'Cellmed', 'Bonvie', 'Fidelity'],
    mapsQuery: 'Mater Dei Hospital Bulawayo Zimbabwe',
  },
  {
    id: 'prov-gweru-private',
    name: 'Midlands Private Hospital',
    category: 'Hospital',
    town: 'Gweru',
    address: '5th Street, CBD, Gweru',
    phone: '+263 54 222 1401',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'NASH', 'Fidelity'],
    mapsQuery: 'Midlands Private Hospital Gweru Zimbabwe',
  },
  {
    id: 'prov-mutare-prov',
    name: 'Murambi Garden Clinic',
    category: 'Doctor / Clinic',
    town: 'Mutare',
    address: '24 Murambi Drive, Mutare',
    phone: '+263 20 206 3214',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'Fidelity', 'Bonvie'],
    mapsQuery: 'Murambi Clinic Mutare Zimbabwe',
  },
  {
    id: 'prov-cimas-clinic-hre',
    name: 'CIMAS Medical Clinic CBD',
    category: 'Doctor / Clinic',
    town: 'Harare',
    address: 'Borrowdale / Samora Machel Ave, Harare',
    phone: '+263 24 277 3666',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'Cellmed'],
    mapsQuery: 'CIMAS Clinic Samora Machel Ave Harare',
  },
  {
    id: 'prov-chitungwiza-med',
    name: 'Citmed Hospital & Clinic',
    category: 'Doctor / Clinic',
    town: 'Chitungwiza',
    address: 'Zengeza 2 Shopping Centre, Chitungwiza',
    phone: '+263 27 023 1911',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'NASH', 'Bonvie'],
    mapsQuery: 'Citmed Chitungwiza Zimbabwe',
  },
  {
    id: 'prov-masvingo-clinic',
    name: 'Masvingo Family Care Clinic',
    category: 'Doctor / Clinic',
    town: 'Masvingo',
    address: 'Hughes Street, Masvingo',
    phone: '+263 39 226 4410',
    acceptedAids: ['PSMAS', 'CIMAS', 'First Mutual Health', 'NASH'],
    mapsQuery: 'Masvingo Medical Centre Zimbabwe',
  },
  {
    id: 'prov-qv-pharm-hre',
    name: 'QV Pharmacy (First Street)',
    category: 'Pharmacy',
    town: 'Harare',
    address: 'First Street Mall, Harare',
    phone: '+263 24 270 7821',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'PSMAS', 'Fidelity', 'Cellmed', 'Bonvie'],
    mapsQuery: 'QV Pharmacy First Street Harare Zimbabwe',
  },
  {
    id: 'prov-greenwood-pharm',
    name: 'Greenwood Pharmacy',
    category: 'Pharmacy',
    town: 'Harare',
    address: 'cnr 7th St & Herbert Chitepo Ave, Harare',
    phone: '+263 24 270 8491',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'PSMAS', 'Bonvie', 'Cellmed'],
    mapsQuery: 'Greenwood Pharmacy Harare Zimbabwe',
  },
  {
    id: 'prov-lancet-pharm-byo',
    name: 'MedExpress Pharmacy Bulawayo',
    category: 'Pharmacy',
    town: 'Bulawayo',
    address: 'Jason Moyo St & 9th Ave, Bulawayo',
    phone: '+263 29 288 4120',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'Fidelity', 'NASH'],
    mapsQuery: 'Jason Moyo Street Pharmacy Bulawayo Zimbabwe',
  },
  {
    id: 'prov-smile-dental-hre',
    name: 'Harare Dental & Implant Studio',
    category: 'Dentist',
    town: 'Harare',
    address: '108 Fife Avenue, Avenues, Harare',
    phone: '+263 24 279 4418',
    acceptedAids: ['CIMAS', 'First Mutual Health', 'Cellmed', 'Bonvie', 'Fidelity'],
    mapsQuery: 'Fife Avenue Dental Harare Zimbabwe',
  },
  {
    id: 'prov-byo-dental',
    name: 'Bulawayo Family Dental Centre',
    category: 'Dentist',
    town: 'Bulawayo',
    address: '45 Lobengula Street, Bulawayo',
    phone: '+263 29 266 5109',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'Bonvie'],
    mapsQuery: 'Bulawayo Dental Clinic Zimbabwe',
  },
  {
    id: 'prov-mutare-dental',
    name: 'Eastern Highlands Dental Practice',
    category: 'Dentist',
    town: 'Mutare',
    address: '12 Aerodrome Road, Mutare',
    phone: '+263 20 206 1882',
    acceptedAids: ['CIMAS', 'PSMAS', 'First Mutual Health', 'NASH'],
    mapsQuery: 'Mutare Dental Clinic Zimbabwe',
  },
];

export function buildDefaultBenefits(
  annualLimit: number,
  tier: MedicalAidPlanTier,
): MedicalAidBenefits {
  const round = (v: number) => Math.round(v * 100) / 100;
  if (tier === 'basic') {
    return {
      outpatient: { label: 'Out-patient / GP', limit: round(annualLimit * 0.08), used: 0, covered: false },
      inpatient: { label: 'In-patient / Hospital', limit: round(annualLimit * 0.72), used: 0, covered: true },
      dental: { label: 'Dental', limit: round(annualLimit * 0.02), used: 0, covered: false },
      optical: { label: 'Optical / Glasses', limit: round(annualLimit * 0.02), used: 0, covered: false },
      pharmacy: { label: 'Pharmacy / Drugs', limit: round(annualLimit * 0.08), used: 0, covered: true },
      maternity: { label: 'Maternity', limit: round(annualLimit * 0.04), used: 0, covered: false },
      chronic: { label: 'Chronic Medication', limit: round(annualLimit * 0.04), used: 0, covered: false },
    };
  }
  if (tier === 'standard') {
    return {
      outpatient: { label: 'Out-patient / GP', limit: round(annualLimit * 0.16), used: 0, covered: true },
      inpatient: { label: 'In-patient / Hospital', limit: round(annualLimit * 0.50), used: 0, covered: true },
      dental: { label: 'Dental', limit: round(annualLimit * 0.04), used: 0, covered: true },
      optical: { label: 'Optical / Glasses', limit: round(annualLimit * 0.04), used: 0, covered: true },
      pharmacy: { label: 'Pharmacy / Drugs', limit: round(annualLimit * 0.12), used: 0, covered: true },
      maternity: { label: 'Maternity', limit: round(annualLimit * 0.07), used: 0, covered: true },
      chronic: { label: 'Chronic Medication', limit: round(annualLimit * 0.07), used: 0, covered: true },
    };
  }
  return {
    outpatient: { label: 'Out-patient / GP', limit: round(annualLimit * 0.18), used: 0, covered: true },
    inpatient: { label: 'In-patient / Hospital', limit: round(annualLimit * 0.42), used: 0, covered: true },
    dental: { label: 'Dental', limit: round(annualLimit * 0.06), used: 0, covered: true },
    optical: { label: 'Optical / Glasses', limit: round(annualLimit * 0.05), used: 0, covered: true },
    pharmacy: { label: 'Pharmacy / Drugs', limit: round(annualLimit * 0.11), used: 0, covered: true },
    maternity: { label: 'Maternity', limit: round(annualLimit * 0.09), used: 0, covered: true },
    chronic: { label: 'Chronic Medication', limit: round(annualLimit * 0.09), used: 0, covered: true },
  };
}

export function mapServiceToBenefitKey(serviceType: string): keyof MedicalAidBenefits {
  const s = serviceType.toLowerCase();
  if (s.includes('dental')) return 'dental';
  if (s.includes('optical') || s.includes('glass') || s.includes('eye')) return 'optical';
  if (s.includes('pharmacy') || s.includes('medicine') || s.includes('drug')) return 'pharmacy';
  if (s.includes('maternity') || s.includes('delivery')) return 'maternity';
  if (s.includes('chronic')) return 'chronic';
  if (s.includes('out-patient') || s.includes('gp') || s.includes('consultation') || s.includes('lab') || s.includes('scan')) {
    return 'outpatient';
  }
  return 'inpatient';
}

export const MEDICAL_AID_PLANS: Record<
  MedicalAidProvider,
  {
    name: string;
    description: string;
    badgeColor: string;
    plans: {
      tier: MedicalAidPlanTier;
      name: string;
      monthlyUsd: number;
      monthlyZwg: number;
      annualLimitUsd: number;
      description: string;
      covers: string[];
    }[];
  }
> = {
  CIMAS: {
    name: 'CIMAS Health Group',
    description: 'Zimbabwe premier medical aid society with extensive private hospital and clinic networks.',
    badgeColor: 'bg-blue-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'CIMAS Basic Hospital Plan',
        monthlyUsd: 32,
        monthlyZwg: 115000,
        annualLimitUsd: 15000,
        description: 'Covers private and mission hospital admissions, surgical procedures, and emergency ward stays.',
        covers: ['Hospital admissions', 'Surgeries & theatre', 'Emergency stabilization'],
      },
      {
        tier: 'standard',
        name: 'CIMAS Standard MedCare',
        monthlyUsd: 65,
        monthlyZwg: 235000,
        annualLimitUsd: 35000,
        description: 'Balanced coverage for hospital admissions, general practitioner visits, and routine prescription medicine.',
        covers: ['Hospital admissions', 'GP consultations', 'Prescription medicine', 'Basic lab tests & X-rays'],
      },
      {
        tier: 'comprehensive',
        name: 'CIMAS Executive Comprehensive',
        monthlyUsd: 130,
        monthlyZwg: 470000,
        annualLimitUsd: 85000,
        description: 'All-inclusive medical aid covering specialists, maternity, chronic care, optical, dental, and private room stays.',
        covers: ['Private hospital rooms', 'GP & Specialists', 'Chronic illness (BP, Diabetes, HIV)', 'Dental & Optical', 'Maternity cover'],
      },
    ],
  },
  'First Mutual Health': {
    name: 'First Mutual Health',
    description: 'Reliable healthcare fund offering flexible family-focused wellness plans and direct pharmacy billing.',
    badgeColor: 'bg-indigo-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'First Mutual Vital Hospital Plan',
        monthlyUsd: 28,
        monthlyZwg: 98000,
        annualLimitUsd: 12000,
        description: 'Affordable inpatient hospital protection for individuals and young families.',
        covers: ['Inpatient hospital beds', 'Surgeries', 'Accident emergency care'],
      },
      {
        tier: 'standard',
        name: 'First Mutual Prime Health',
        monthlyUsd: 58,
        monthlyZwg: 210000,
        annualLimitUsd: 30000,
        description: 'Balanced outpatient and inpatient plan with wide clinic acceptance across Harare and Bulawayo.',
        covers: ['Hospital admission', 'GP visits', 'Standard pharmacy medicines', 'Pathology & radiology'],
      },
      {
        tier: 'comprehensive',
        name: 'First Mutual Prestige Health',
        monthlyUsd: 115,
        monthlyZwg: 415000,
        annualLimitUsd: 75000,
        description: 'Top-tier health cover including specialist referrals, dental, optical, and emergency evacuation support.',
        covers: ['Hospital & ICU', 'Specialist consultations', 'Dental & Optical limits', 'Chronic meds', 'Maternity care'],
      },
    ],
  },
  PSMAS: {
    name: 'PSMAS (Public Service Medical Aid Society)',
    description: 'Widely accessible medical aid fund trusted by civil servants and corporate members nationwide.',
    badgeColor: 'bg-emerald-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'PSMAS Standard Care',
        monthlyUsd: 25,
        monthlyZwg: 90000,
        annualLimitUsd: 10000,
        description: 'Core hospitalisation and public/mission clinic support.',
        covers: ['Hospital ward stay', 'Emergency procedures'],
      },
      {
        tier: 'standard',
        name: 'PSMAS Enhanced Care',
        monthlyUsd: 50,
        monthlyZwg: 180000,
        annualLimitUsd: 25000,
        description: 'Standard medical aid covering doctor visits, hospital care, and essential medicines.',
        covers: ['Hospital admission', 'GP visits', 'Prescription drugs', 'Lab blood tests'],
      },
      {
        tier: 'comprehensive',
        name: 'PSMAS Premier Health',
        monthlyUsd: 95,
        monthlyZwg: 345000,
        annualLimitUsd: 60000,
        description: 'Full medical coverage for families, specialists, chronic care, and dental/optical benefits.',
        covers: ['Private hospital care', 'Specialists & GP', 'Chronic disease management', 'Dental & Optical'],
      },
    ],
  },
  Cellmed: {
    name: 'Cellmed Health Medical Fund',
    description: 'Corporate and private health fund known for fast digital claims and direct clinic networks.',
    badgeColor: 'bg-cyan-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'Cellmed Core Hospital',
        monthlyUsd: 29,
        monthlyZwg: 105000,
        annualLimitUsd: 14000,
        description: 'Essential private hospitalisation and emergency surgical cover.',
        covers: ['Hospital admissions', 'Emergency trauma', 'Theatre fees'],
      },
      {
        tier: 'standard',
        name: 'Cellmed Smart Care',
        monthlyUsd: 62,
        monthlyZwg: 225000,
        annualLimitUsd: 34000,
        description: 'Outpatient doctor visits, prescriptions, scans, and inpatient protection.',
        covers: ['GP visits', 'Hospital beds', 'Pharmacy prescriptions', 'Pathology & X-rays'],
      },
      {
        tier: 'comprehensive',
        name: 'Cellmed Platinum',
        monthlyUsd: 125,
        monthlyZwg: 450000,
        annualLimitUsd: 80000,
        description: 'High-limit medical cover including maternity, dental, optical, and chronic therapy.',
        covers: ['Private rooms & ICU', 'Specialists', 'Maternity', 'Dental & Optical', 'Chronic meds'],
      },
    ],
  },
  Bonvie: {
    name: 'Bonvie Medical Aid Scheme',
    description: 'Modern Zimbabwean medical aid scheme delivering flexible family wellness and dental/optical cover.',
    badgeColor: 'bg-teal-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'Bonvie Vital',
        monthlyUsd: 27,
        monthlyZwg: 97000,
        annualLimitUsd: 12500,
        description: 'Starter hospital and emergency cover designed for individuals and young families.',
        covers: ['Hospital stays', 'Emergency care', 'Acute surgeries'],
      },
      {
        tier: 'standard',
        name: 'Bonvie Plus',
        monthlyUsd: 56,
        monthlyZwg: 202000,
        annualLimitUsd: 29000,
        description: 'Everyday clinic, pharmacy, lab test, and inpatient hospital protection.',
        covers: ['GP visits', 'Hospital care', 'Prescription drugs', 'Diagnostic labs'],
      },
      {
        tier: 'comprehensive',
        name: 'Bonvie Prestige',
        monthlyUsd: 112,
        monthlyZwg: 405000,
        annualLimitUsd: 70000,
        description: 'Full family coverage including specialist care, maternity, dental, optical, and chronic care.',
        covers: ['Private hospital', 'Specialists', 'Dental & Optical', 'Maternity', 'Chronic medication'],
      },
    ],
  },
  Fidelity: {
    name: 'Fidelity Life Health',
    description: 'Robust health savings club and medical insurance designed for working professionals and families.',
    badgeColor: 'bg-amber-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'Fidelity Hospital Plan',
        monthlyUsd: 30,
        monthlyZwg: 110000,
        annualLimitUsd: 14000,
        description: 'Essential hospital admission cover.',
        covers: ['Inpatient surgery', 'Hospital ward accommodation'],
      },
      {
        tier: 'standard',
        name: 'Fidelity Family Shield',
        monthlyUsd: 60,
        monthlyZwg: 220000,
        annualLimitUsd: 32000,
        description: 'Covers family GP consultations, pharmacy medicine, and hospital stays.',
        covers: ['Hospital admission', 'GP visits', 'Medicine', 'Diagnostic scans'],
      },
      {
        tier: 'comprehensive',
        name: 'Fidelity Elite Health',
        monthlyUsd: 120,
        monthlyZwg: 435000,
        annualLimitUsd: 80000,
        description: 'Comprehensive healthcare with full specialist, chronic, dental, and maternity benefits.',
        covers: ['Private hospital & ICU', 'Specialists', 'Chronic meds', 'Dental & Optical', 'Maternity'],
      },
    ],
  },
  NASH: {
    name: 'NASH (National Association of Societies Health)',
    description: 'Community-centric health savings club model tailored for affordable cooperative medical access.',
    badgeColor: 'bg-purple-700 text-white',
    plans: [
      {
        tier: 'basic',
        name: 'NASH Community Basic',
        monthlyUsd: 20,
        monthlyZwg: 72000,
        annualLimitUsd: 8000,
        description: 'Affordable community health plan covering clinic visits and emergency hospital admissions.',
        covers: ['Clinic visits', 'Emergency admission'],
      },
      {
        tier: 'standard',
        name: 'NASH Community Standard',
        monthlyUsd: 45,
        monthlyZwg: 165000,
        annualLimitUsd: 22000,
        description: 'Balanced family healthcare coverage for clinics, pharmacies, and hospitals.',
        covers: ['Hospital care', 'GP consultations', 'Basic pharmacy medicine'],
      },
      {
        tier: 'comprehensive',
        name: 'NASH Community Comprehensive',
        monthlyUsd: 85,
        monthlyZwg: 310000,
        annualLimitUsd: 50000,
        description: 'Full health savings club plan covering family specialists, chronic medicine, and dental care.',
        covers: ['Hospitalisation', 'Specialists', 'Chronic care', 'Dental & Optical'],
      },
    ],
  },
};

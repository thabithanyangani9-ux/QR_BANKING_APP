import type { MedicalAidSubscription } from './medicalAid';

export type SupportedLanguage =
  | 'en'
  | 'sn'
  | 'nd'
  | 'xh'
  | 'sw'
  | 'fr'
  | 'pt'
  | 'zu';

export type CurrencyCode = 'USD' | 'ZWG' | 'ZAR' | 'GBP' | 'EUR' | 'BWP' | 'ZMW' | 'MWK';

export type AccountType = 'personal' | 'business' | 'merchant' | 'google_pay';

export type QrCodeType =
  | 'personal'
  | 'payment'
  | 'merchant'
  | 'request'
  | 'bank_transfer';

export type TransactionStatus = 'completed' | 'failed' | 'blocked';

export type TransactionDirection = 'sent' | 'received';

export interface BankAccount {
  id: string;
  userId: string;
  accountType: AccountType;
  label: string;
  accountNumberMasked: string;
  currency: CurrencyCode;
  balance: number;
  bankPartner: string;
  isDefault: boolean;
  createdAt: string;
}

export interface PaymentLimits {
  perTransactionUSD: number;
  dailyUSD: number;
  perTransactionZWG: number;
  dailyZWG: number;
}

export interface TrustedDevice {
  id: string;
  name: string;
  platform: string;
  locationHint: string;
  addedAt: string;
  lastActiveAt: string;
  current: boolean;
}

export interface BlockedQrEntry {
  id: string;
  reference: string;
  label: string;
  reason: string;
  blockedAt: string;
}

export interface VaultAuditEntry {
  id: string;
  event: string;
  detail: string;
  category: 'auth' | 'vault' | 'payment' | 'security' | 'qr';
  timestamp: string;
  status: 'info' | 'success' | 'warning';
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type:
    | 'payment_received'
    | 'payment_sent'
    | 'payment_failed'
    | 'security'
    | 'system'
    | 'qr_scan'
    | 'chat';
  read: boolean;
  createdAt: string;
  reference?: string;
}

export interface TransactionRecord {
  id: string;
  reference: string;
  idempotencyKey: string;
  direction: TransactionDirection;
  qrType: QrCodeType;
  counterpartyName: string;
  counterpartyHandle: string;
  counterpartyType: AccountType;
  accountId: string;
  accountLabel: string;
  amount: number;
  fee: number;
  currency: CurrencyCode;
  note: string;
  status: TransactionStatus;
  failureReason?: string;
  verificationMethod: 'PIN' | 'Biometric';
  riskLevel: 'Low' | 'Medium' | 'Elevated';
  createdAt: string;
  receiptHash: string;
}

export interface GeneratedQrRecord {
  id: string;
  reference: string;
  payload: string;
  type: QrCodeType;
  label: string;
  accountId: string;
  currency: CurrencyCode;
  fixedAmount?: number;
  note?: string;
  expiresAt: string;
  createdAt: string;
  active: boolean;
}

export interface ResolvedQrPreview {
  reference: string;
  payload: string;
  type: QrCodeType;
  verified: boolean;
  blocked: boolean;
  expired: boolean;
  receiverUserId?: string;
  receiverHasPaymentMethod?: boolean;
  receiverName: string;
  receiverHandle: string;
  receiverAccountType: AccountType;
  bankPartner: string;
  currency: CurrencyCode;
  fixedAmount?: number;
  note?: string;
  riskLevel: 'Low' | 'Medium' | 'Elevated';
  riskWarning?: string;
  merchantRequestId?: string;
  integrationMode?: 'test' | 'live';
  providerName?: string;
  paymentRequestStatus?: 'pending' | 'authorized' | 'verified' | 'failed';
  isBankCard?: boolean;
  cardId?: string;
  cardHolderName?: string;
  cardMasked?: string;
  hasMedicalAid?: boolean;
  cardAccessStatus?: 'owner' | 'none' | 'pending' | 'approved' | 'denied' | 'revoked';
  cardAccessRequestId?: string;
  cardAccessApprovedScopes?: CardAccessScope[];
}

export type CardAccessScope = 'transfer' | 'medical_aid';

export type CardAccessStatus = 'pending' | 'approved' | 'denied' | 'revoked';

export interface CardAccessRequest {
  id: string;
  cardId: string;
  cardReference: string;
  cardLabel: string;
  ownerUserId: string;
  ownerName: string;
  requesterUserId: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhoto?: string;
  scopes: CardAccessScope[];
  approvedScopes?: CardAccessScope[];
  reason: string;
  status: CardAccessStatus;
  requestedAt: string;
  respondedAt?: string;
  expiresAt?: string;
}

export interface CardAccessTransferDetails {
  receiverName: string;
  receiverHandle: string;
  accountType: AccountType;
  bankPartner: string;
  currency: CurrencyCode;
  cardNumberMasked: string;
  qrReference: string;
  qrPayload: string;
  hasPaymentMethod: boolean;
}

export interface CardAccessMedicalAidDetails {
  provider: string;
  planName: string;
  medicalAidType: string;
  membershipNumber: string;
  status: string;
  joinedAt: string;
  expiryDate?: string;
  employmentStatus?: string;
  companyName?: string;
  principalName: string;
  dependentsCount: number;
  dependents: {
    id: string;
    fullName: string;
    relationship: string;
    memberSuffix?: string;
    dateOfBirth?: string;
  }[];
  annualLimit: number;
  usedAmount: number;
  currency: CurrencyCode;
  benefits?: MedicalAidSubscription['benefits'];
  emergency?: MedicalAidSubscription['emergency'];
}

export interface CardAccessDetailsResponse {
  accessStatus: 'owner' | 'approved';
  requestId?: string;
  approvedScopes: CardAccessScope[];
  expiresAt?: string;
  cardHolderName: string;
  cardMasked: string;
  cardReference: string;
  transfer?: CardAccessTransferDetails;
  medicalAid?: CardAccessMedicalAidDetails | null;
}

export type CardFinish = 'obsidian_emerald' | 'carbon_matte' | 'forest_glass';

export interface BankCardRecord {
  id: string;
  userId: string;
  accountId: string;
  accountType: AccountType;
  currency: CurrencyCode;
  fullName: string;
  phone: string;
  profilePhoto?: string;
  cardNumberMasked: string;
  expiry: string;
  finish: CardFinish;
  tagline: string;
  qrId: string;
  qrReference: string;
  qrPayload: string;
  createdAt: string;
}

export interface DecryptedVaultProfile {
  fullName: string;
  phone: string;
  nationalIdMasked: string;
  kycStatus: 'Verified' | 'Pending Review';
  dateOfBirth: string;
  residentialCity: string;
  primaryAccountType: AccountType;
  encryptedAt: string;
}

export type PaymentMethodType =
  | 'bank_account'
  | 'mobile_money'
  | 'debit_card'
  | 'credit_card'
  | 'google_pay';

export interface SavedPaymentMethod {
  id: string;
  type: PaymentMethodType;
  providerName: string;
  accountHolderName: string;
  accountNumberMasked: string;
  branchName: string;
  branchOrSwiftMasked: string;
  phoneNumber: string;
  currency: CurrencyCode;
  isDefault: boolean;
  addedAt: string;
}

export interface QrScanRequest {
  id: string;
  qrReference: string;
  qrLabel: string;
  scannerUserId: string;
  scannerName: string;
  scannerEmail: string;
  scannerPhoto?: string;
  scannerHasPaymentMethod: boolean;
  scannedAt: string;
  status: 'pending' | 'saved_to_chat' | 'ignored' | 'blocked';
}

export interface VaultChatMessage {
  id: string;
  chatId: string;
  senderUserId: string;
  senderName: string;
  text: string;
  createdAt: string;
  kind?: 'text' | 'system';
}

export interface VaultChatThread {
  id: string;
  peerUserId: string;
  peerName: string;
  peerEmail: string;
  peerPhoto?: string;
  peerHasPaymentMethod: boolean;
  peerQrReference?: string;
  blocked: boolean;
  blockedByMe: boolean;
  createdAt: string;
  updatedAt: string;
  messages: VaultChatMessage[];
}

export type MerchantIntegrationMode = 'test' | 'live';

export type MerchantLiveAccessStatus = 'not_requested' | 'pending_review';

export interface MerchantIntegrationProfile {
  businessName: string;
  ownerFullName: string;
  isAdultConfirmed: boolean;
  emailVerified: boolean;
  settlementAccountId?: string;
  providerName: string;
  integrationName: string;
  returnUrl: string;
  webhookUrl: string;
  currency: CurrencyCode;
  mode: MerchantIntegrationMode;
  credentialsConfigured: boolean;
  integrationIdMasked?: string;
  integrationKeyFingerprint?: string;
  testPaymentVerified: boolean;
  liveAccessStatus: MerchantLiveAccessStatus;
  liveAccessRequestedAt?: string;
  updatedAt: string;
}

export interface MerchantPaymentRequest {
  id: string;
  merchantUserId: string;
  merchantName: string;
  reference: string;
  qrPayload: string;
  amount: number;
  currency: CurrencyCode;
  description: string;
  providerName: string;
  mode: MerchantIntegrationMode;
  status: 'pending' | 'authorized' | 'verified' | 'failed';
  payerUserId?: string;
  payerName?: string;
  payerEmail?: string;
  authorizedAt?: string;
  verifiedAt?: string;
  verificationRef?: string;
  createdAt: string;
  expiresAt: string;
}

export interface SentinelConnectionInfo {
  connected: boolean;
  sentinelLabel: string;
  sentinelAccountId?: string;
  tokenFingerprint: string;
  scopes: string[];
  linkedAt: string;
  lastSyncAt?: string;
  webhookSynced: boolean;
  webhookConfigured: boolean;
}

export interface UserSessionPayload {
  id: string;
  email: string;
  fullName: string;
  profilePhoto?: string;
  language: SupportedLanguage;
  primaryAccountType: AccountType;
  biometricEnabled: boolean;
  vaultLocked: boolean;
  emergencyLocked: boolean;
  kycStatus: 'Verified' | 'Pending Review';
  limits: PaymentLimits;
  hasPaymentMethod: boolean;
  paymentMethods: SavedPaymentMethod[];
  pendingQrScans: QrScanRequest[];
  vaultChats: VaultChatThread[];
  merchantIntegration: MerchantIntegrationProfile | null;
  merchantPaymentRequests: MerchantPaymentRequest[];
  sentinelConnection: SentinelConnectionInfo | null;
  medicalAid?: MedicalAidSubscription | null;
  accounts: BankAccount[];
  cards: BankCardRecord[];
  cardAccessRequests: CardAccessRequest[];
  transactions: TransactionRecord[];
  notifications: NotificationItem[];
  trustedDevices: TrustedDevice[];
  blockedQrs: BlockedQrEntry[];
  generatedQrs: GeneratedQrRecord[];
  auditLog: VaultAuditEntry[];
  vaultProfile: DecryptedVaultProfile | null;
}

export interface DirectoryRecipient {
  id: string;
  name: string;
  handle: string;
  accountType: AccountType;
  qrType: QrCodeType;
  currency: CurrencyCode;
  suggestedAmount?: number;
  bankPartner: string;
  note: string;
  payload: string;
  reference: string;
  suspicious?: boolean;
}

export interface HarmzyMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

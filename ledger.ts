import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCIES,
  getCurrencyFee,
  getEffectiveLimits,
  isSupportedCurrency,
} from '../src/currencies.ts';
import {
  BLOOD_GROUPS,
  DEPENDENT_RELATIONSHIPS,
  MEDICAL_AID_PLANS,
  MEDICAL_AID_TYPES,
  buildDefaultBenefits,
  mapServiceToBenefitKey,
  type BloodGroup,
  type MedicalAidClaim,
  type MedicalAidClaimStatus,
  type MedicalAidEmergencyInfo,
  type MedicalAidEmploymentStatus,
  type MedicalAidMemberProfile,
  type MedicalAidPaymentMethod,
  type MedicalAidPaymentRecord,
  type MedicalAidPlanTier,
  type MedicalAidPreAuth,
  type MedicalAidProvider,
  type MedicalAidRelationship,
  type MedicalAidSubscription,
  type MedicalAidType,
} from '../src/medicalAid.ts';
import { formatMoney } from '../src/i18n.ts';
import type {
  AccountType,
  BankAccount,
  BankCardRecord,
  BlockedQrEntry,
  CardAccessDetailsResponse,
  CardAccessMedicalAidDetails,
  CardAccessRequest,
  CardAccessScope,
  CardAccessTransferDetails,
  CardFinish,
  CurrencyCode,
  DecryptedVaultProfile,
  DirectoryRecipient,
  GeneratedQrRecord,
  MerchantIntegrationMode,
  MerchantIntegrationProfile,
  MerchantPaymentRequest,
  NotificationItem,
  PaymentLimits,
  PaymentMethodType,
  QrCodeType,
  QrScanRequest,
  ResolvedQrPreview,
  SavedPaymentMethod,
  SentinelConnectionInfo,
  SupportedLanguage,
  TransactionRecord,
  TrustedDevice,
  UserSessionPayload,
  VaultAuditEntry,
  VaultChatMessage,
  VaultChatThread,
} from '../src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const LEDGER_FILE = path.join(DATA_DIR, 'ledger.json');

const ACCOUNT_TYPES: AccountType[] = ['personal', 'business', 'merchant', 'google_pay'];
const PAYMENT_METHOD_TYPES: PaymentMethodType[] = [
  'bank_account',
  'mobile_money',
  'debit_card',
  'credit_card',
  'google_pay',
];
const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'en',
  'sn',
  'nd',
  'xh',
  'sw',
  'fr',
  'pt',
  'zu',
];
const QR_TYPES: QrCodeType[] = [
  'personal',
  'payment',
  'merchant',
  'request',
  'bank_transfer',
];
const CARD_FINISHES: CardFinish[] = [
  'obsidian_emerald',
  'carbon_matte',
  'forest_glass',
];

const FX_PER_USD: Record<CurrencyCode, number> = {
  USD: 1,
  ZWG: 3600,
  ZAR: 18.5,
  GBP: 0.79,
  EUR: 0.92,
  BWP: 13.5,
  ZMW: 26,
  MWK: 1750,
};

const BANK_PARTNER_BY_TYPE: Record<AccountType, string> = {
  personal: 'CBZ Touch / Local Bank Partner',
  business: 'CBZ Corporate / Local Bank Partner',
  merchant: 'HM Merchant Settlement',
  google_pay: 'Google Pay Wallet',
};

const SAFE_PHOTO_REGEX =
  /^(data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+|https:\/\/([a-z0-9-]+\.)*googleusercontent\.com\/[^\s"'<>]+)$/i;

export class BankingLedgerError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'LEDGER_ERROR') {
    super(message);
    this.name = 'BankingLedgerError';
    this.status = status;
    this.code = code;
  }
}

interface EncryptedBlob {
  iv: string;
  tag: string;
  data: string;
}

interface SecretHash {
  salt: string;
  hash: string;
}

interface RegistrationTicket {
  email: string;
  displayName: string;
  photoUrl?: string;
  purpose: 'signin' | 'register' | 'recover';
  expiresAt: number;
}

interface SessionRecord {
  tokenHash: string;
  userId: string;
  deviceId: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: number;
}

interface StoredMerchantSecrets {
  integrationIdEncrypted: EncryptedBlob;
  integrationKeyEncrypted: EncryptedBlob;
  integrationIdMasked: string;
  integrationKeyFingerprint: string;
}

interface StoredSentinelRecord {
  sentinelLabel: string;
  sentinelAccountId?: string;
  tokenHash: string;
  tokenFingerprint: string;
  scopes: string[];
  linkedAt: string;
  lastSyncAt?: string;
  webhookSynced: boolean;
}

interface StoredUser {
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
  pinHash: SecretHash;
  passwordHash: SecretHash;
  recoveryHash: SecretHash;
  vaultProfileEncrypted: EncryptedBlob;
  limits: PaymentLimits;
  paymentMethods: SavedPaymentMethod[];
  paymentMethodSecrets: Record<string, EncryptedBlob>;
  pendingQrScans: QrScanRequest[];
  vaultChats: VaultChatThread[];
  merchantIntegration: MerchantIntegrationProfile | null;
  merchantSecrets: StoredMerchantSecrets | null;
  merchantPaymentRequests: MerchantPaymentRequest[];
  sentinel: StoredSentinelRecord | null;
  medicalAid?: MedicalAidSubscription;
  accounts: BankAccount[];
  cards: BankCardRecord[];
  cardAccessRequests?: CardAccessRequest[];
  transactions: TransactionRecord[];
  notifications: NotificationItem[];
  trustedDevices: TrustedDevice[];
  blockedQrs: BlockedQrEntry[];
  generatedQrs: GeneratedQrRecord[];
  auditLog: VaultAuditEntry[];
  createdAt: string;
}

interface PersistedState {
  version: number;
  users: StoredUser[];
  sessions: SessionRecord[];
}

interface ParsedQrPayload {
  v: string;
  ref: string;
  type: QrCodeType;
  uid?: string;
  acc?: string;
  cur?: CurrencyCode;
  amt?: number;
  note?: string;
  lbl?: string;
  exp?: number;
  mreq?: string;
  cid?: string;
  sig?: string;
}

function randomDigits(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += crypto.randomInt(0, 10).toString();
  }
  return out;
}

function hashSecret(value: string): SecretHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(value, salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecret(value: string, stored: SecretHash): boolean {
  if (!value || !stored?.salt || !stored?.hash) return false;
  const derived = crypto.scryptSync(value, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function normalizeRecoveryCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function generateRecoveryCode(): string {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `HM-${seg()}-${seg()}-${seg()}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function maskTail(value: string, visible = 4): string {
  const clean = String(value || '').replace(/\s+/g, '');
  if (!clean) return '••••';
  if (clean.length <= visible) return `•••• ${clean}`;
  return `•••• ${clean.slice(-visible)}`;
}

function safeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 10)}`;
}

function formatExpiry(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = String((now.getFullYear() + 4) % 100).padStart(2, '0');
  return `${mm}/${yy}`;
}

function estimateMedicalAidAmount(usdValue: number, zwgValue: number, currency: CurrencyCode): number {
  if (currency === 'USD') return usdValue;
  if (currency === 'ZWG') return zwgValue;
  return Math.round(usdValue * FX_PER_USD[currency] * 100) / 100;
}

const SCAM_NOTE_REGEX =
  /(prize|lottery|double your|crypto doubling|unlock fee|advance fee|gift card|urgent release|wire fee|guaranteed profit|claim reward)/i;

const DIRECTORY_SEED: Array<{
  id: string;
  name: string;
  handle: string;
  accountType: AccountType;
  qrType: QrCodeType;
  currency: CurrencyCode;
  suggestedAmount?: number;
  bankPartner: string;
  note: string;
  reference: string;
  suspicious?: boolean;
}> = [
  {
    id: 'dir-tm-picknpay',
    name: 'TM Pick n Pay Harare',
    handle: '@tmpicknpay.zw',
    accountType: 'merchant',
    qrType: 'merchant',
    currency: 'USD',
    suggestedAmount: 24.5,
    bankPartner: 'HM Merchant Settlement',
    note: 'Groceries & household checkout',
    reference: 'DIR-TMPNP-001',
  },
  {
    id: 'dir-zesa',
    name: 'ZETDC Prepaid Electricity',
    handle: '@zesa.power',
    accountType: 'business',
    qrType: 'payment',
    currency: 'ZWG',
    suggestedAmount: 5500,
    bankPartner: 'CBZ Corporate / Local Bank Partner',
    note: 'Prepaid meter top-up',
    reference: 'DIR-ZESA-002',
  },
  {
    id: 'dir-cimas',
    name: 'CIMAS Medical Aid Society',
    handle: '@cimas.health',
    accountType: 'business',
    qrType: 'payment',
    currency: 'USD',
    suggestedAmount: 65,
    bankPartner: 'CBZ Corporate / Local Bank Partner',
    note: 'Monthly medical aid contribution',
    reference: 'DIR-CIMAS-003',
  },
  {
    id: 'dir-tendai',
    name: 'Tendai Moyo',
    handle: '@tendai.moyo',
    accountType: 'personal',
    qrType: 'personal',
    currency: 'ZAR',
    suggestedAmount: 450,
    bankPartner: 'CBZ Touch / Local Bank Partner',
    note: 'Family support transfer',
    reference: 'DIR-TENDAI-004',
  },
  {
    id: 'dir-gpay-store',
    name: 'Avondale Tech & Gadgets',
    handle: '@avondaletech.gpay',
    accountType: 'google_pay',
    qrType: 'merchant',
    currency: 'USD',
    suggestedAmount: 85,
    bankPartner: 'Google Pay Wallet',
    note: 'Accessories checkout via Google Pay',
    reference: 'DIR-GPAY-005',
  },
  {
    id: 'dir-flagged',
    name: 'Fast Prize Claim Desk',
    handle: '@unverified.promo',
    accountType: 'personal',
    qrType: 'request',
    currency: 'USD',
    suggestedAmount: 300,
    bankPartner: 'Unverified External Rail',
    note: 'Urgent unlock fee to claim lottery prize',
    reference: 'DIR-FLAG-999',
    suspicious: true,
  },
];

export class BankingLedgerStore {
  private users: Map<string, StoredUser> = new Map();
  private usersByEmail: Map<string, string> = new Map();
  private sessions: Map<string, SessionRecord> = new Map();
  private tickets: Map<string, RegistrationTicket> = new Map();
  private masterKey: Buffer;
  private signingKey: Buffer;
  private persistEnabled: boolean;

  constructor() {
    this.persistEnabled = true;
    const rawKey = process.env.LEDGER_ENCRYPTION_KEY?.trim() || '';
    if (rawKey.length >= 16) {
      this.masterKey = crypto.createHash('sha256').update(rawKey).digest();
      this.signingKey = crypto
        .createHmac('sha256', this.masterKey)
        .update('hm-qr-banking-signing-v1')
        .digest();
    } else {
      // Ephemeral process secret derived once and stored locally only in data/.key (gitignored)
      const keyPath = path.join(DATA_DIR, '.ledger-key');
      let loaded: Buffer | null = null;
      try {
        if (fs.existsSync(keyPath)) {
          const hex = fs.readFileSync(keyPath, 'utf8').trim();
          if (/^[0-9a-f]{64}$/i.test(hex)) {
            loaded = Buffer.from(hex, 'hex');
          }
        }
      } catch {
        loaded = null;
      }
      if (loaded) {
        this.masterKey = loaded;
      } else {
        this.masterKey = crypto.randomBytes(32);
        try {
          fs.mkdirSync(DATA_DIR, { recursive: true });
          fs.writeFileSync(keyPath, this.masterKey.toString('hex'), { mode: 0o600 });
        } catch {
          // fallback to in-memory if filesystem read-only
        }
      }
      this.signingKey = crypto
        .createHmac('sha256', this.masterKey)
        .update('hm-qr-banking-signing-v1')
        .digest();
    }
    this.loadFromDisk();
  }

  private encryptJson(value: unknown): EncryptedBlob {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    };
  }

  private decryptJson<T>(blob: EncryptedBlob): T {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.masterKey,
      Buffer.from(blob.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(blob.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(blob.data, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  }

  private signQrCore(core: string): string {
    return crypto
      .createHmac('sha256', this.signingKey)
      .update(core)
      .digest('hex')
      .slice(0, 16);
  }

  private encodeQrPayload(data: Omit<ParsedQrPayload, 'sig'>): string {
    const core = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
    const sig = this.signQrCore(core);
    return `HMQR1.${core}.${sig}`;
  }

  private decodeQrPayload(raw: string): { parsed: ParsedQrPayload | null; verified: boolean } {
    const text = String(raw || '').trim();
    if (!text) return { parsed: null, verified: false };
    if (text.startsWith('HMQR1.')) {
      const parts = text.split('.');
      if (parts.length !== 3) return { parsed: null, verified: false };
      const [, core, sig] = parts;
      const expected = this.signQrCore(core);
      const validSig =
        sig.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
      try {
        const parsed = JSON.parse(Buffer.from(core, 'base64url').toString('utf8')) as ParsedQrPayload;
        return { parsed, verified: validSig };
      } catch {
        return { parsed: null, verified: false };
      }
    }
    return { parsed: null, verified: false };
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(LEDGER_FILE)) return;
      const raw = fs.readFileSync(LEDGER_FILE, 'utf8');
      const state = JSON.parse(raw) as PersistedState;
      if (!Array.isArray(state?.users)) return;
      for (const user of state.users) {
        if (!user?.id || !user?.email) continue;
        this.users.set(user.id, user);
        this.usersByEmail.set(user.email.toLowerCase(), user.id);
      }
      if (Array.isArray(state.sessions)) {
        const now = Date.now();
        for (const sess of state.sessions) {
          if (sess?.tokenHash && sess.expiresAt > now && this.users.has(sess.userId)) {
            this.sessions.set(sess.tokenHash, sess);
          }
        }
      }
    } catch (err) {
      console.warn('[Ledger] Starting fresh ledger state:', err instanceof Error ? err.message : err);
    }
  }

  private saveToDisk(): void {
    if (!this.persistEnabled) return;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const payload: PersistedState = {
        version: 1,
        users: Array.from(this.users.values()),
        sessions: Array.from(this.sessions.values()).filter((s) => s.expiresAt > Date.now()),
      };
      const tmp = `${LEDGER_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, LEDGER_FILE);
    } catch (err) {
      console.warn('[Ledger] Could not persist ledger:', err instanceof Error ? err.message : err);
    }
  }

  private pushAudit(
    user: StoredUser,
    event: string,
    detail: string,
    category: VaultAuditEntry['category'],
    status: VaultAuditEntry['status'],
  ): void {
    user.auditLog.unshift({
      id: safeId('aud'),
      event,
      detail,
      category,
      timestamp: new Date().toISOString(),
      status,
    });
    if (user.auditLog.length > 80) {
      user.auditLog.length = 80;
    }
  }

  private pushNotification(
    user: StoredUser,
    title: string,
    message: string,
    type: NotificationItem['type'],
    reference?: string,
  ): void {
    user.notifications.unshift({
      id: safeId('ntf'),
      title,
      message,
      type,
      read: false,
      createdAt: new Date().toISOString(),
      reference,
    });
    if (user.notifications.length > 80) {
      user.notifications.length = 80;
    }
  }

  private issueSession(user: StoredUser, deviceName?: string): { sessionToken: string; deviceId: string } {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const now = new Date().toISOString();
    const deviceId = safeId('dev');
    const cleanName = String(deviceName || 'Web Browser Session').trim().slice(0, 64) || 'Web Browser Session';

    for (const d of user.trustedDevices) {
      d.current = false;
    }
    user.trustedDevices.unshift({
      id: deviceId,
      name: cleanName,
      platform: 'Web Vault',
      locationHint: 'Verified Google Sign-In',
      addedAt: now,
      lastActiveAt: now,
      current: true,
    });
    if (user.trustedDevices.length > 10) {
      user.trustedDevices.length = 10;
    }

    const session: SessionRecord = {
      tokenHash,
      userId: user.id,
      deviceId,
      createdAt: now,
      lastActiveAt: now,
      expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
    };
    this.sessions.set(tokenHash, session);
    return { sessionToken: rawToken, deviceId };
  }

  private requireSession(token: string): { session: SessionRecord; user: StoredUser } {
    const clean = String(token || '').trim();
    if (!clean) {
      throw new BankingLedgerError(401, 'Authentication required. Please sign in.', 'UNAUTHORIZED');
    }
    const tokenHash = sha256Hex(clean);
    const session = this.sessions.get(tokenHash);
    if (!session || session.expiresAt <= Date.now()) {
      throw new BankingLedgerError(401, 'Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
    }
    const user = this.users.get(session.userId);
    if (!user) {
      throw new BankingLedgerError(401, 'Account not found.', 'USER_NOT_FOUND');
    }
    session.lastActiveAt = new Date().toISOString();
    return { session, user };
  }

  private requireUnlockedVault(token: string): { session: SessionRecord; user: StoredUser } {
    const ctx = this.requireSession(token);
    if (ctx.user.emergencyLocked) {
      throw new BankingLedgerError(
        423,
        'Your Banking Vault is under Emergency Lock. Unlock it with your PIN or password first.',
        'VAULT_EMERGENCY_LOCKED',
      );
    }
    if (ctx.user.vaultLocked) {
      throw new BankingLedgerError(
        423,
        'Your Banking Vault is locked. Unlock it to continue.',
        'VAULT_LOCKED',
      );
    }
    return ctx;
  }

  private serializeSentinel(sentinel: StoredSentinelRecord | null): SentinelConnectionInfo | null {
    if (!sentinel) return null;
    return {
      connected: true,
      sentinelLabel: sentinel.sentinelLabel,
      sentinelAccountId: sentinel.sentinelAccountId,
      tokenFingerprint: sentinel.tokenFingerprint,
      scopes: [...sentinel.scopes],
      linkedAt: sentinel.linkedAt,
      lastSyncAt: sentinel.lastSyncAt,
      webhookSynced: sentinel.webhookSynced,
      webhookConfigured: Boolean(process.env.HM_SENTINEL_WEBHOOK_URL?.trim()),
    };
  }

  private serializeUser(
    user: StoredUser,
    currentDeviceId: string,
    vaultUnlocked: boolean,
  ): UserSessionPayload {
    const isUnlocked = vaultUnlocked && !user.vaultLocked && !user.emergencyLocked;
    let vaultProfile: DecryptedVaultProfile | null = null;
    if (isUnlocked) {
      try {
        vaultProfile = this.decryptJson<DecryptedVaultProfile>(user.vaultProfileEncrypted);
      } catch {
        vaultProfile = null;
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      profilePhoto: user.profilePhoto,
      language: user.language,
      primaryAccountType: user.primaryAccountType,
      biometricEnabled: user.biometricEnabled,
      vaultLocked: user.vaultLocked,
      emergencyLocked: user.emergencyLocked,
      kycStatus: user.kycStatus,
      limits: { ...user.limits },
      hasPaymentMethod: user.paymentMethods.length > 0,
      paymentMethods: isUnlocked ? user.paymentMethods.map((m) => ({ ...m })) : [],
      pendingQrScans: user.pendingQrScans.map((s) => ({ ...s })),
      vaultChats: isUnlocked
        ? user.vaultChats.map((c) => ({
            ...c,
            messages: c.messages.map((m) => ({ ...m })),
          }))
        : [],
      merchantIntegration: user.merchantIntegration ? { ...user.merchantIntegration } : null,
      merchantPaymentRequests: user.merchantPaymentRequests.map((r) => ({ ...r })),
      sentinelConnection: this.serializeSentinel(user.sentinel),
      medicalAid: isUnlocked && user.medicalAid ? this.hydrateMedicalAid(user, user.medicalAid) : null,
      accounts: user.accounts.map((a) => ({ ...a })),
      cards: isUnlocked ? user.cards.map((c) => ({ ...c })) : [],
      cardAccessRequests: Array.isArray(user.cardAccessRequests)
        ? user.cardAccessRequests.map((r) => ({
            ...r,
            scopes: [...r.scopes],
            approvedScopes: r.approvedScopes ? [...r.approvedScopes] : undefined,
          }))
        : [],
      transactions: user.transactions.map((t) => ({ ...t })),
      notifications: user.notifications.map((n) => ({ ...n })),
      trustedDevices: user.trustedDevices.map((d) => ({
        ...d,
        current: d.id === currentDeviceId,
      })),
      blockedQrs: user.blockedQrs.map((b) => ({ ...b })),
      generatedQrs: user.generatedQrs.map((q) => ({ ...q })),
      auditLog: user.auditLog.map((a) => ({ ...a })),
      vaultProfile,
    };
  }

  private createBankAccountRecord(
    user: StoredUser,
    accountType: AccountType,
    currency: CurrencyCode,
    label: string,
    isDefault = false,
  ): BankAccount {
    return {
      id: safeId('acc'),
      userId: user.id,
      accountType,
      label: label.trim().slice(0, 60) || `${accountType} ${currency}`,
      accountNumberMasked: maskTail(randomDigits(10), 4),
      currency,
      balance: 0,
      bankPartner: BANK_PARTNER_BY_TYPE[accountType],
      isDefault,
      createdAt: new Date().toISOString(),
    };
  }

  createVerifiedGoogleTicket(
    identity: { email: string; displayName: string; photoUrl?: string },
    purpose: 'signin' | 'register' | 'recover' = 'signin',
  ): {
    exists: boolean;
    email: string;
    displayName: string;
    photoUrl?: string;
    registrationToken: string;
  } {
    const email = String(identity.email || '').trim().toLowerCase();
    if (!email) {
      throw new BankingLedgerError(400, 'Verified Google email is required.', 'EMAIL_REQUIRED');
    }
    const displayName = String(identity.displayName || email.split('@')[0] || 'Customer')
      .trim()
      .slice(0, 64);
    const photoUrl =
      identity.photoUrl && SAFE_PHOTO_REGEX.test(identity.photoUrl)
        ? identity.photoUrl
        : undefined;

    const existingId = this.usersByEmail.get(email);
    const existing = existingId ? this.users.get(existingId) : undefined;
    if (existing && photoUrl && !existing.profilePhoto) {
      existing.profilePhoto = photoUrl;
      this.saveToDisk();
    }

    // Purge expired tickets
    const now = Date.now();
    for (const [k, v] of this.tickets.entries()) {
      if (v.expiresAt <= now) this.tickets.delete(k);
    }

    const registrationToken = crypto.randomBytes(24).toString('base64url');
    this.tickets.set(registrationToken, {
      email,
      displayName,
      photoUrl,
      purpose,
      expiresAt: now + 15 * 60 * 1000,
    });

    return {
      exists: Boolean(existing),
      email,
      displayName: existing?.fullName || displayName,
      photoUrl: existing?.profilePhoto || photoUrl,
      registrationToken,
    };
  }

  register(input: Record<string, unknown>): { sessionToken: string; user: UserSessionPayload } {
    const regToken = String(input.registrationToken || '').trim();
    const ticket = this.tickets.get(regToken);
    if (!ticket || ticket.expiresAt <= Date.now()) {
      throw new BankingLedgerError(
        401,
        'Your Google verification expired. Please sign in with Google again.',
        'REGISTRATION_TICKET_INVALID',
      );
    }
    if (this.usersByEmail.has(ticket.email)) {
      throw new BankingLedgerError(
        409,
        'An account with this Google email already exists. Please sign in instead.',
        'ACCOUNT_EXISTS',
      );
    }

    const vaultPin = String(input.vaultPin || '').trim();
    if (!/^\d{4,6}$/.test(vaultPin)) {
      throw new BankingLedgerError(400, 'Vault PIN must be 4 to 6 digits.', 'INVALID_PIN');
    }
    const vaultPassword = String(input.vaultPassword || '').trim();
    if (vaultPassword.length < 6) {
      throw new BankingLedgerError(
        400,
        'Vault password must be at least 6 characters.',
        'INVALID_PASSWORD',
      );
    }
    const rawRecovery = normalizeRecoveryCode(String(input.recoveryPhrase || ''));
    if (rawRecovery.length < 8) {
      throw new BankingLedgerError(
        400,
        'Recovery phrase / code must be at least 8 characters.',
        'INVALID_RECOVERY_CODE',
      );
    }

    const fullName = String(input.fullName || ticket.displayName).trim().slice(0, 64);
    const phone = String(input.phone || '').trim().slice(0, 32);
    const nationalId = String(input.nationalId || '').trim().slice(0, 32);
    const dateOfBirth = String(input.dateOfBirth || '').trim().slice(0, 20);
    const residentialCity = String(input.residentialCity || 'Harare').trim().slice(0, 60);

    const language: SupportedLanguage = SUPPORTED_LANGUAGES.includes(
      input.language as SupportedLanguage,
    )
      ? (input.language as SupportedLanguage)
      : 'en';
    const primaryAccountType: AccountType = ACCOUNT_TYPES.includes(
      input.primaryAccountType as AccountType,
    )
      ? (input.primaryAccountType as AccountType)
      : 'personal';
    const startingCurrency: CurrencyCode = isSupportedCurrency(input.startingCurrency)
      ? input.startingCurrency
      : 'USD';

    const now = new Date().toISOString();
    const userId = safeId('usr');
    const profile: DecryptedVaultProfile = {
      fullName,
      phone,
      nationalIdMasked: nationalId ? maskTail(nationalId, 4) : '••••',
      kycStatus: nationalId ? 'Verified' : 'Pending Review',
      dateOfBirth,
      residentialCity,
      primaryAccountType,
      encryptedAt: now,
    };

    const user: StoredUser = {
      id: userId,
      email: ticket.email,
      fullName,
      profilePhoto: ticket.photoUrl,
      language,
      primaryAccountType,
      biometricEnabled: Boolean(input.biometricEnabled),
      vaultLocked: false,
      emergencyLocked: false,
      kycStatus: profile.kycStatus,
      pinHash: hashSecret(vaultPin),
      passwordHash: hashSecret(vaultPassword),
      recoveryHash: hashSecret(rawRecovery),
      vaultProfileEncrypted: this.encryptJson(profile),
      limits: {
        perTransactionUSD: CURRENCY_META.USD.defaultPerTxLimit,
        dailyUSD: CURRENCY_META.USD.defaultDailyLimit,
        perTransactionZWG: CURRENCY_META.ZWG.defaultPerTxLimit,
        dailyZWG: CURRENCY_META.ZWG.defaultDailyLimit,
      },
      paymentMethods: [],
      paymentMethodSecrets: {},
      pendingQrScans: [],
      vaultChats: [],
      merchantIntegration: null,
      merchantSecrets: null,
      merchantPaymentRequests: [],
      sentinel: null,
      accounts: [],
      cards: [],
      cardAccessRequests: [],
      transactions: [],
      notifications: [],
      trustedDevices: [],
      blockedQrs: [],
      generatedQrs: [],
      auditLog: [],
      createdAt: now,
    };

    const primaryLabel =
      primaryAccountType === 'google_pay'
        ? `Google Pay (${startingCurrency})`
        : `${primaryAccountType.charAt(0).toUpperCase() + primaryAccountType.slice(1)} (${startingCurrency})`;
    user.accounts.push(
      this.createBankAccountRecord(user, primaryAccountType, startingCurrency, primaryLabel, true),
    );
    if (startingCurrency !== 'ZWG') {
      user.accounts.push(
        this.createBankAccountRecord(user, 'personal', 'ZWG', 'Personal ZWG Wallet', false),
      );
    } else {
      user.accounts.push(
        this.createBankAccountRecord(user, 'personal', 'USD', 'Personal USD Wallet', false),
      );
    }

    this.pushAudit(
      user,
      'Vault Created',
      `Created AES-256-GCM encrypted banking vault (${startingCurrency}, ${primaryAccountType}).`,
      'auth',
      'success',
    );
    this.pushNotification(
      user,
      'Welcome to HM QR Banking',
      'Link a real bank account, EcoCash/mobile money, card, or Google Pay in Bank Details before transacting.',
      'system',
    );

    this.users.set(user.id, user);
    this.usersByEmail.set(user.email, user.id);
    this.tickets.delete(regToken);

    const { sessionToken, deviceId } = this.issueSession(user, String(input.deviceName || ''));
    this.saveToDisk();
    return {
      sessionToken,
      user: this.serializeUser(user, deviceId, true),
    };
  }

  login(input: {
    email: string;
    credential: string;
    mode?: 'pin' | 'password';
    deviceName?: string;
  }): { sessionToken: string; user: UserSessionPayload } {
    const email = String(input.email || '').trim().toLowerCase();
    const userId = this.usersByEmail.get(email);
    const user = userId ? this.users.get(userId) : undefined;
    if (!user) {
      throw new BankingLedgerError(
        404,
        'No vault found for this Google account. Please create a new vault.',
        'ACCOUNT_NOT_FOUND',
      );
    }

    const mode = input.mode === 'password' ? 'password' : 'pin';
    const credential = String(input.credential || '').trim();
    const ok =
      mode === 'password'
        ? verifySecret(credential, user.passwordHash)
        : verifySecret(credential, user.pinHash);

    if (!ok) {
      this.pushAudit(
        user,
        'Failed Vault Sign-In',
        `Rejected ${mode.toUpperCase()} verification attempt.`,
        'security',
        'warning',
      );
      this.saveToDisk();
      throw new BankingLedgerError(
        401,
        `Incorrect Vault ${mode === 'password' ? 'password' : 'PIN'}.`,
        'INVALID_CREDENTIAL',
      );
    }

    user.vaultLocked = false;
    user.emergencyLocked = false;
    const { sessionToken, deviceId } = this.issueSession(user, input.deviceName);
    this.pushAudit(
      user,
      'Vault Sign-In',
      `Signed in with verified Google account and ${mode.toUpperCase()}.`,
      'auth',
      'success',
    );
    this.saveToDisk();
    return {
      sessionToken,
      user: this.serializeUser(user, deviceId, true),
    };
  }

  recoverVault(input: {
    registrationToken: string;
    recoveryPhrase: string;
    newPin: string;
    connectSentinel?: boolean;
    sentinelLabel?: string;
    deviceName?: string;
  }): {
    sessionToken: string;
    user: UserSessionPayload;
    sentinelPairing?: {
      sentinelToken: string;
      tokenFingerprint: string;
      sentinelLabel: string;
    };
  } {
    const regToken = String(input.registrationToken || '').trim();
    const ticket = this.tickets.get(regToken);
    if (!ticket || ticket.expiresAt <= Date.now()) {
      throw new BankingLedgerError(
        401,
        'Google verification expired. Please verify your Google account again.',
        'REGISTRATION_TICKET_INVALID',
      );
    }
    const userId = this.usersByEmail.get(ticket.email);
    const user = userId ? this.users.get(userId) : undefined;
    if (!user) {
      throw new BankingLedgerError(404, 'No banking vault exists for this Google email.', 'USER_NOT_FOUND');
    }

    const phrase = normalizeRecoveryCode(String(input.recoveryPhrase || ''));
    if (!verifySecret(phrase, user.recoveryHash)) {
      this.pushAudit(
        user,
        'Failed Recovery Attempt',
        'Invalid recovery code provided during vault recovery.',
        'security',
        'warning',
      );
      this.saveToDisk();
      throw new BankingLedgerError(401, 'Recovery code does not match this vault.', 'INVALID_RECOVERY_CODE');
    }

    const newPin = String(input.newPin || '').trim();
    if (!/^\d{4,6}$/.test(newPin)) {
      throw new BankingLedgerError(400, 'New Vault PIN must be 4 to 6 digits.', 'INVALID_PIN');
    }

    user.pinHash = hashSecret(newPin);
    user.vaultLocked = false;
    user.emergencyLocked = false;

    let sentinelPairing:
      | { sentinelToken: string; tokenFingerprint: string; sentinelLabel: string }
      | undefined;

    if (input.connectSentinel) {
      const label = String(input.sentinelLabel || 'HM Sentinel Guard').trim().slice(0, 60);
      const sentinelToken = `HMS_${crypto.randomBytes(24).toString('base64url')}`;
      const tokenFingerprint = sha256Hex(sentinelToken).slice(0, 12).toUpperCase();
      user.sentinel = {
        sentinelLabel: label,
        tokenHash: sha256Hex(sentinelToken),
        tokenFingerprint,
        scopes: ['security:read', 'audit:sync', 'alerts:receive'],
        linkedAt: new Date().toISOString(),
        webhookSynced: false,
      };
      sentinelPairing = { sentinelToken, tokenFingerprint, sentinelLabel: label };
      this.pushAudit(
        user,
        'HM Sentinel Linked',
        `Paired ${label} during verified vault recovery (${tokenFingerprint}).`,
        'security',
        'success',
      );
    }

    this.pushAudit(
      user,
      'Vault Recovered',
      'Vault PIN reset and emergency locks cleared using verified recovery code.',
      'auth',
      'success',
    );
    this.tickets.delete(regToken);
    const { sessionToken, deviceId } = this.issueSession(user, input.deviceName);
    this.saveToDisk();
    return {
      sessionToken,
      user: this.serializeUser(user, deviceId, true),
      sentinelPairing,
    };
  }

  logout(token: string): void {
    const tokenHash = sha256Hex(String(token || '').trim());
    this.sessions.delete(tokenHash);
    this.saveToDisk();
  }

  getMe(token: string): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    return this.serializeUser(user, session.deviceId, !user.vaultLocked && !user.emergencyLocked);
  }

  lockVault(token: string, emergency: boolean): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    user.vaultLocked = true;
    if (emergency) {
      user.emergencyLocked = true;
      for (const [k, s] of this.sessions.entries()) {
        if (s.userId === user.id && k !== session.tokenHash) {
          this.sessions.delete(k);
        }
      }
      user.trustedDevices = user.trustedDevices.filter((d) => d.id === session.deviceId);
      this.pushNotification(
        user,
        'Emergency Lock Engaged',
        'All other devices have been revoked and outgoing payments are paused.',
        'security',
      );
    }
    this.pushAudit(
      user,
      emergency ? 'Emergency Vault Lock' : 'Vault Locked',
      emergency
        ? 'Suspended payments and revoked other sessions.'
        : 'Encrypted personal details and cards hidden until unlocked.',
      'vault',
      emergency ? 'warning' : 'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, false);
  }

  unlockVault(
    token: string,
    credential: string,
    mode: 'pin' | 'password' = 'pin',
  ): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    const clean = String(credential || '').trim();
    const ok =
      mode === 'password'
        ? verifySecret(clean, user.passwordHash)
        : verifySecret(clean, user.pinHash);

    if (!ok) {
      this.pushAudit(
        user,
        'Failed Vault Unlock',
        `Incorrect ${mode.toUpperCase()} supplied.`,
        'security',
        'warning',
      );
      this.saveToDisk();
      throw new BankingLedgerError(
        401,
        `Incorrect Vault ${mode === 'password' ? 'password' : 'PIN'}.`,
        'INVALID_CREDENTIAL',
      );
    }

    user.vaultLocked = false;
    user.emergencyLocked = false;
    this.pushAudit(user, 'Vault Unlocked', `Unlocked using ${mode.toUpperCase()}.`, 'vault', 'success');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateSettings(token: string, patch: Record<string, unknown>): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    if (SUPPORTED_LANGUAGES.includes(patch.language as SupportedLanguage)) {
      user.language = patch.language as SupportedLanguage;
    }
    if (typeof patch.biometricEnabled === 'boolean') {
      user.biometricEnabled = patch.biometricEnabled;
    }
    if (patch.limits && typeof patch.limits === 'object') {
      const l = patch.limits as Partial<PaymentLimits>;
      if (Number.isFinite(Number(l.perTransactionUSD)) && Number(l.perTransactionUSD) > 0) {
        user.limits.perTransactionUSD = Math.round(Number(l.perTransactionUSD) * 100) / 100;
      }
      if (Number.isFinite(Number(l.dailyUSD)) && Number(l.dailyUSD) > 0) {
        user.limits.dailyUSD = Math.round(Number(l.dailyUSD) * 100) / 100;
      }
      if (Number.isFinite(Number(l.perTransactionZWG)) && Number(l.perTransactionZWG) > 0) {
        user.limits.perTransactionZWG = Math.round(Number(l.perTransactionZWG) * 100) / 100;
      }
      if (Number.isFinite(Number(l.dailyZWG)) && Number(l.dailyZWG) > 0) {
        user.limits.dailyZWG = Math.round(Number(l.dailyZWG) * 100) / 100;
      }
    }
    this.pushAudit(user, 'Settings Updated', 'Updated vault security or limit preferences.', 'vault', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, !user.vaultLocked && !user.emergencyLocked);
  }

  revokeDevice(token: string, deviceId: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const target = user.trustedDevices.find((d) => d.id === deviceId);
    if (!target) {
      throw new BankingLedgerError(404, 'Trusted device not found.', 'DEVICE_NOT_FOUND');
    }
    if (target.id === session.deviceId) {
      throw new BankingLedgerError(400, 'Cannot revoke the active session device.', 'CANNOT_REVOKE_CURRENT');
    }
    user.trustedDevices = user.trustedDevices.filter((d) => d.id !== deviceId);
    for (const [k, s] of this.sessions.entries()) {
      if (s.userId === user.id && s.deviceId === deviceId) {
        this.sessions.delete(k);
      }
    }
    this.pushAudit(user, 'Device Revoked', `Revoked trusted device "${target.name}".`, 'security', 'warning');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  connectSentinelWithRecoveryCode(
    token: string,
    input: { recoveryCode: string; sentinelLabel?: string; sentinelAccountId?: string },
  ): { sentinelToken: string; tokenFingerprint: string; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const code = normalizeRecoveryCode(String(input.recoveryCode || ''));
    if (!verifySecret(code, user.recoveryHash)) {
      this.pushAudit(
        user,
        'HM Sentinel Link Rejected',
        'Invalid recovery code provided when pairing HM Sentinel.',
        'security',
        'warning',
      );
      this.saveToDisk();
      throw new BankingLedgerError(401, 'Recovery code does not match your vault.', 'INVALID_RECOVERY_CODE');
    }

    const sentinelLabel = String(input.sentinelLabel || 'HM Sentinel Guard').trim().slice(0, 60);
    const sentinelAccountId = String(input.sentinelAccountId || '').trim().slice(0, 80) || undefined;
    const sentinelToken = `HMS_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenFingerprint = sha256Hex(sentinelToken).slice(0, 12).toUpperCase();

    user.sentinel = {
      sentinelLabel,
      sentinelAccountId,
      tokenHash: sha256Hex(sentinelToken),
      tokenFingerprint,
      scopes: ['security:read', 'audit:sync', 'alerts:receive'],
      linkedAt: new Date().toISOString(),
      webhookSynced: false,
    };
    this.pushAudit(
      user,
      'HM Sentinel Connected',
      `Linked ${sentinelLabel} with recovery code verification (${tokenFingerprint}).`,
      'security',
      'success',
    );
    this.pushNotification(
      user,
      'HM Sentinel Linked',
      `Pairing token ${tokenFingerprint} issued for ${sentinelLabel}.`,
      'security',
    );
    this.saveToDisk();
    return {
      sentinelToken,
      tokenFingerprint,
      user: this.serializeUser(user, session.deviceId, true),
    };
  }

  buildSentinelSnapshot(token: string): {
    snapshot: Record<string, unknown>;
    signature: string;
    algorithm: string;
  } {
    const { user } = this.requireUnlockedVault(token);
    if (!user.sentinel) {
      throw new BankingLedgerError(400, 'HM Sentinel is not connected yet.', 'SENTINEL_NOT_CONNECTED');
    }
    const snapshot = {
      app: 'HM QR Banking',
      userId: user.id,
      email: user.email,
      sentinelLabel: user.sentinel.sentinelLabel,
      tokenFingerprint: user.sentinel.tokenFingerprint,
      generatedAt: new Date().toISOString(),
      posture: {
        vaultLocked: user.vaultLocked,
        emergencyLocked: user.emergencyLocked,
        biometricEnabled: user.biometricEnabled,
        blockedQrCount: user.blockedQrs.length,
        trustedDevicesCount: user.trustedDevices.length,
        pendingScansCount: user.pendingQrScans.filter((s) => s.status === 'pending').length,
        hasPaymentMethod: user.paymentMethods.length > 0,
      },
      recentSecurityEvents: user.auditLog.slice(0, 10).map((a) => ({
        event: a.event,
        category: a.category,
        status: a.status,
        timestamp: a.timestamp,
      })),
    };
    const signature = crypto
      .createHmac('sha256', this.signingKey)
      .update(JSON.stringify(snapshot))
      .digest('hex');
    return { snapshot, signature, algorithm: 'HMAC-SHA256' };
  }

  markSentinelSynced(token: string, webhookSynced: boolean): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.sentinel) {
      throw new BankingLedgerError(400, 'HM Sentinel is not connected.', 'SENTINEL_NOT_CONNECTED');
    }
    user.sentinel.lastSyncAt = new Date().toISOString();
    user.sentinel.webhookSynced = webhookSynced;
    this.pushAudit(
      user,
      'HM Sentinel Snapshot Synced',
      webhookSynced ? 'Signed security snapshot pushed to webhook.' : 'Signed security snapshot created locally.',
      'security',
      'success',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  disconnectSentinel(token: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    user.sentinel = null;
    this.pushAudit(
      user,
      'HM Sentinel Disconnected',
      'Revoked HM Sentinel pairing tokens.',
      'security',
      'warning',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  rotateRecoveryCode(
    token: string,
    input: { currentPin?: string; currentRecoveryCode?: string; keepSentinelLink?: boolean },
  ): { newRecoveryCode: string; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const pinOk = input.currentPin ? verifySecret(String(input.currentPin).trim(), user.pinHash) : false;
    const recOk = input.currentRecoveryCode
      ? verifySecret(normalizeRecoveryCode(input.currentRecoveryCode), user.recoveryHash)
      : false;
    if (!pinOk && !recOk) {
      throw new BankingLedgerError(
        401,
        'Enter your current Vault PIN or recovery code to rotate it.',
        'INVALID_CREDENTIAL',
      );
    }

    const newRecoveryCode = generateRecoveryCode();
    user.recoveryHash = hashSecret(normalizeRecoveryCode(newRecoveryCode));
    if (!input.keepSentinelLink) {
      user.sentinel = null;
    }
    this.pushAudit(
      user,
      'Recovery Code Rotated',
      'Generated a new vault recovery code and invalidated the previous code.',
      'security',
      'warning',
    );
    this.saveToDisk();
    return {
      newRecoveryCode,
      user: this.serializeUser(user, session.deviceId, true),
    };
  }

  verifySentinelInbound(input: {
    email?: string;
    recoveryCode?: string;
    sentinelToken?: string;
    sentinelLabel?: string;
    sentinelAccountId?: string;
  }): {
    verified: boolean;
    userId: string;
    email: string;
    sentinelLabel: string;
    tokenFingerprint: string;
    connected: boolean;
  } {
    const email = String(input.email || '').trim().toLowerCase();
    const userId = this.usersByEmail.get(email);
    const user = userId ? this.users.get(userId) : undefined;
    if (!user) {
      throw new BankingLedgerError(404, 'Account not found.', 'USER_NOT_FOUND');
    }

    if (input.sentinelToken && user.sentinel) {
      const tokenHash = sha256Hex(String(input.sentinelToken).trim());
      if (tokenHash === user.sentinel.tokenHash) {
        return {
          verified: true,
          userId: user.id,
          email: user.email,
          sentinelLabel: user.sentinel.sentinelLabel,
          tokenFingerprint: user.sentinel.tokenFingerprint,
          connected: true,
        };
      }
      throw new BankingLedgerError(401, 'Invalid HM Sentinel pairing token.', 'INVALID_SENTINEL_TOKEN');
    }

    if (input.recoveryCode) {
      const code = normalizeRecoveryCode(input.recoveryCode);
      if (!verifySecret(code, user.recoveryHash)) {
        throw new BankingLedgerError(401, 'Invalid recovery code.', 'INVALID_RECOVERY_CODE');
      }
      const label = String(input.sentinelLabel || 'HM Sentinel Guard').trim().slice(0, 60);
      const token = `HMS_${crypto.randomBytes(24).toString('base64url')}`;
      const fingerprint = sha256Hex(token).slice(0, 12).toUpperCase();
      user.sentinel = {
        sentinelLabel: label,
        sentinelAccountId: input.sentinelAccountId ? String(input.sentinelAccountId).slice(0, 80) : undefined,
        tokenHash: sha256Hex(token),
        tokenFingerprint: fingerprint,
        scopes: ['security:read', 'audit:sync', 'alerts:receive'],
        linkedAt: new Date().toISOString(),
        webhookSynced: false,
      };
      this.saveToDisk();
      return {
        verified: true,
        userId: user.id,
        email: user.email,
        sentinelLabel: label,
        tokenFingerprint: fingerprint,
        connected: true,
      };
    }

    throw new BankingLedgerError(400, 'Provide a recoveryCode or sentinelToken.', 'MISSING_CREDENTIALS');
  }

  getDirectory(): DirectoryRecipient[] {
    return DIRECTORY_SEED.map((item) => ({
      ...item,
      payload: this.encodeQrPayload({
        v: '1',
        ref: item.reference,
        type: item.qrType,
        cur: item.currency,
        amt: item.suggestedAmount,
        lbl: item.name,
        note: item.note,
      }),
    }));
  }

  resolveQr(token: string, payload: unknown): ResolvedQrPreview {
    const { user } = this.requireSession(token);
    const raw = String(payload || '').trim();
    if (!raw) {
      throw new BankingLedgerError(400, 'QR payload is empty.', 'EMPTY_QR');
    }

    const { parsed, verified } = this.decodeQrPayload(raw);
    const reference = parsed?.ref || `EXT-${sha256Hex(raw).slice(0, 8).toUpperCase()}`;
    const blocked = user.blockedQrs.some(
      (b) => b.reference.toLowerCase() === reference.toLowerCase(),
    );

    if (parsed) {
      const currency: CurrencyCode = isSupportedCurrency(parsed.cur) ? parsed.cur : 'USD';
      const expired = typeof parsed.exp === 'number' && parsed.exp < Date.now();
      const dirEntry = DIRECTORY_SEED.find((d) => d.reference === parsed.ref);

      // Look up registered user if uid present
      const receiver = parsed.uid ? this.users.get(parsed.uid) : undefined;
      let merchantReq: MerchantPaymentRequest | undefined;
      if (parsed.mreq) {
        for (const candidate of this.users.values()) {
          const hit = candidate.merchantPaymentRequests.find((r) => r.id === parsed.mreq);
          if (hit) {
            merchantReq = hit;
            break;
          }
        }
      }

      if (receiver && receiver.id !== user.id) {
        const existingScan = receiver.pendingQrScans.find(
          (s) => s.scannerUserId === user.id && s.qrReference === reference && s.status === 'pending',
        );
        if (!existingScan) {
          receiver.pendingQrScans.unshift({
            id: safeId('scn'),
            qrReference: reference,
            qrLabel: parsed.lbl || receiver.fullName,
            scannerUserId: user.id,
            scannerName: user.fullName,
            scannerEmail: user.email,
            scannerPhoto: user.profilePhoto,
            scannerHasPaymentMethod: user.paymentMethods.length > 0,
            scannedAt: new Date().toISOString(),
            status: 'pending',
          });
          this.pushNotification(
            receiver,
            'QR Code Scanned',
            `${user.fullName} scanned your QR (${reference}). Save to Vault Chats or block if unrecognized.`,
            'qr_scan',
            reference,
          );
          this.saveToDisk();
        }
      }

      const suspiciousText = SCAM_NOTE_REGEX.test(String(parsed.note || '')) || Boolean(dirEntry?.suspicious);
      const riskLevel: ResolvedQrPreview['riskLevel'] =
        blocked || !verified || suspiciousText
          ? 'Elevated'
          : expired
            ? 'Medium'
            : 'Low';

      const riskWarning = blocked
        ? 'This QR code is blocked inside your Banking Vault.'
        : !verified
          ? 'QR signature could not be verified. Treat with caution.'
          : suspiciousText
            ? 'Unusual payment note detected (potential advance fee or prize scam).'
            : expired
              ? 'This QR code has expired. Request a fresh QR before paying.'
              : undefined;

      const cardMatch = receiver
        ? receiver.cards.find(
            (c) =>
              c.qrReference === reference || (parsed.cid ? c.id === parsed.cid : false),
          )
        : undefined;

      let cardAccessStatus: ResolvedQrPreview['cardAccessStatus'];
      let cardAccessRequestId: string | undefined;
      let cardAccessApprovedScopes: CardAccessScope[] | undefined;

      if (cardMatch && receiver) {
        if (receiver.id === user.id) {
          cardAccessStatus = 'owner';
          cardAccessApprovedScopes = ['transfer', 'medical_aid'];
        } else {
          const list = Array.isArray(receiver.cardAccessRequests)
            ? receiver.cardAccessRequests
            : [];
          const latest = list.find(
            (r) => r.cardId === cardMatch.id && r.requesterUserId === user.id,
          );
          if (!latest) {
            cardAccessStatus = 'none';
          } else if (
            latest.status === 'approved' &&
            latest.expiresAt &&
            new Date(latest.expiresAt).getTime() < Date.now()
          ) {
            cardAccessStatus = 'revoked';
            cardAccessRequestId = latest.id;
          } else {
            cardAccessStatus = latest.status;
            cardAccessRequestId = latest.id;
            if (latest.status === 'approved') {
              cardAccessApprovedScopes = latest.approvedScopes || latest.scopes;
            }
          }
        }
      }

      return {
        reference,
        payload: raw,
        type: QR_TYPES.includes(parsed.type) ? parsed.type : 'payment',
        verified,
        blocked,
        expired,
        receiverUserId: receiver?.id,
        receiverHasPaymentMethod: receiver ? receiver.paymentMethods.length > 0 : true,
        receiverName: merchantReq?.merchantName || receiver?.fullName || parsed.lbl || dirEntry?.name || 'Verified Recipient',
        receiverHandle: dirEntry?.handle || (receiver ? `@${receiver.email.split('@')[0]}` : '@hm.recipient'),
        receiverAccountType: receiver?.primaryAccountType || dirEntry?.accountType || 'personal',
        bankPartner: dirEntry?.bankPartner || BANK_PARTNER_BY_TYPE[receiver?.primaryAccountType || 'personal'],
        currency: merchantReq?.currency || currency,
        fixedAmount: merchantReq?.amount ?? parsed.amt,
        note: merchantReq?.description || parsed.note || dirEntry?.note,
        riskLevel,
        riskWarning,
        merchantRequestId: merchantReq?.id,
        integrationMode: merchantReq?.mode,
        providerName: merchantReq?.providerName,
        paymentRequestStatus: merchantReq?.status,
        isBankCard: Boolean(cardMatch),
        cardId: cardMatch?.id,
        cardHolderName: cardMatch?.fullName,
        cardMasked: cardMatch?.cardNumberMasked,
        hasMedicalAid: cardMatch && receiver ? Boolean(receiver.medicalAid) : undefined,
        cardAccessStatus,
        cardAccessRequestId,
        cardAccessApprovedScopes,
      };
    }

    // Unrecognized external string QR
    const suspicious = SCAM_NOTE_REGEX.test(raw);
    return {
      reference,
      payload: raw,
      type: 'payment',
      verified: false,
      blocked,
      expired: false,
      receiverName: 'Unverified External QR',
      receiverHandle: '@external',
      receiverAccountType: 'personal',
      bankPartner: 'Unverified External Rail',
      currency: 'USD',
      note: raw.slice(0, 120),
      riskLevel: blocked || suspicious ? 'Elevated' : 'Medium',
      riskWarning: blocked
        ? 'This QR code is blocked inside your Banking Vault.'
        : 'External QR code is not signed by HM QR Banking. Double-check before sending money.',
    };
  }

  blockQr(token: string, reference: string, label?: string, reason?: string): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    const cleanRef = String(reference || '').trim().slice(0, 80);
    if (!cleanRef) {
      throw new BankingLedgerError(400, 'QR reference is required.', 'REFERENCE_REQUIRED');
    }
    if (!user.blockedQrs.some((b) => b.reference.toLowerCase() === cleanRef.toLowerCase())) {
      user.blockedQrs.unshift({
        id: safeId('blk'),
        reference: cleanRef,
        label: String(label || cleanRef).trim().slice(0, 80),
        reason: String(reason || 'Blocked manually by user').trim().slice(0, 160),
        blockedAt: new Date().toISOString(),
      });
      this.pushAudit(user, 'QR Code Blocked', `Blocked QR reference ${cleanRef}.`, 'qr', 'warning');
      this.saveToDisk();
    }
    return this.serializeUser(user, session.deviceId, !user.vaultLocked && !user.emergencyLocked);
  }

  unblockQr(token: string, reference: string): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    const cleanRef = String(reference || '').trim();
    user.blockedQrs = user.blockedQrs.filter(
      (b) => b.reference.toLowerCase() !== cleanRef.toLowerCase(),
    );
    this.pushAudit(user, 'QR Code Unblocked', `Removed block on ${cleanRef}.`, 'qr', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, !user.vaultLocked && !user.emergencyLocked);
  }

  generateQr(
    token: string,
    input: {
      type?: QrCodeType;
      accountId?: string;
      label?: string;
      fixedAmount?: number;
      note?: string;
      ttlMinutes?: number;
    },
  ): { qr: GeneratedQrRecord; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const account =
      user.accounts.find((a) => a.id === input.accountId) ||
      user.accounts.find((a) => a.isDefault) ||
      user.accounts[0];
    if (!account) {
      throw new BankingLedgerError(400, 'Open a bank account before generating a QR code.', 'NO_ACCOUNT');
    }

    const type: QrCodeType = QR_TYPES.includes(input.type as QrCodeType)
      ? (input.type as QrCodeType)
      : 'payment';
    const ttlMinutes = Math.max(5, Math.min(43200, Number(input.ttlMinutes) || 1440));
    const expMs = Date.now() + ttlMinutes * 60 * 1000;
    const reference = `HM-${type.slice(0, 3).toUpperCase()}-${randomDigits(6)}`;
    const fixedAmount =
      input.fixedAmount !== undefined && Number(input.fixedAmount) > 0
        ? Math.round(Number(input.fixedAmount) * 100) / 100
        : undefined;
    const label = String(input.label || `${user.fullName} (${account.currency})`).trim().slice(0, 64);
    const note = input.note ? String(input.note).trim().slice(0, 120) : undefined;

    const payload = this.encodeQrPayload({
      v: '1',
      ref: reference,
      type,
      uid: user.id,
      acc: account.id,
      cur: account.currency,
      amt: fixedAmount,
      note,
      lbl: label,
      exp: expMs,
    });

    const record: GeneratedQrRecord = {
      id: safeId('qr'),
      reference,
      payload,
      type,
      label,
      accountId: account.id,
      currency: account.currency,
      fixedAmount,
      note,
      expiresAt: new Date(expMs).toISOString(),
      createdAt: new Date().toISOString(),
      active: true,
    };
    user.generatedQrs.unshift(record);
    if (user.generatedQrs.length > 50) user.generatedQrs.length = 50;
    this.pushAudit(user, 'QR Generated', `Created ${type} QR (${reference}, ${account.currency}).`, 'qr', 'success');
    this.saveToDisk();
    return { qr: record, user: this.serializeUser(user, session.deviceId, true) };
  }

  createCard(
    token: string,
    input: {
      accountId?: string;
      fullName?: string;
      phone?: string;
      profilePhoto?: string;
      finish?: CardFinish;
      tagline?: string;
    },
  ): { card: BankCardRecord; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const account =
      user.accounts.find((a) => a.id === input.accountId) ||
      user.accounts.find((a) => a.isDefault) ||
      user.accounts[0];
    if (!account) {
      throw new BankingLedgerError(400, 'Create a bank account first.', 'NO_ACCOUNT');
    }

    const photo =
      input.profilePhoto && SAFE_PHOTO_REGEX.test(input.profilePhoto)
        ? input.profilePhoto
        : user.profilePhoto;
    const finish: CardFinish = CARD_FINISHES.includes(input.finish as CardFinish)
      ? (input.finish as CardFinish)
      : 'obsidian_emerald';
    const fullName = String(input.fullName || user.fullName).trim().slice(0, 60);
    const phone = String(input.phone || '').trim().slice(0, 32);
    const tagline = String(input.tagline || 'QR Payment Card').trim().slice(0, 40);

    const cardId = safeId('crd');
    const qrRef = `HM-CRD-${randomDigits(6)}`;
    const qrPayload = this.encodeQrPayload({
      v: '1',
      ref: qrRef,
      type: 'personal',
      uid: user.id,
      acc: account.id,
      cid: cardId,
      cur: account.currency,
      lbl: fullName,
      note: tagline,
    });

    const card: BankCardRecord = {
      id: cardId,
      userId: user.id,
      accountId: account.id,
      accountType: account.accountType,
      currency: account.currency,
      fullName,
      phone,
      profilePhoto: photo,
      cardNumberMasked: `•••• •••• •••• ${randomDigits(4)}`,
      expiry: formatExpiry(),
      finish,
      tagline,
      qrId: safeId('qr'),
      qrReference: qrRef,
      qrPayload,
      createdAt: new Date().toISOString(),
    };
    user.cards.unshift(card);
    this.pushAudit(user, 'Bank Card Issued', `Issued QR bank card ${card.cardNumberMasked} (${account.currency}).`, 'vault', 'success');
    this.saveToDisk();
    return { card, user: this.serializeUser(user, session.deviceId, true) };
  }

  deleteCard(token: string, cardId: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    user.cards = user.cards.filter((c) => c.id !== cardId);
    if (Array.isArray(user.cardAccessRequests)) {
      user.cardAccessRequests = user.cardAccessRequests.filter((r) => r.cardId !== cardId);
    }
    this.pushAudit(user, 'Bank Card Removed', `Removed card ${cardId}.`, 'vault', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  private buildCardTransferDetails(
    owner: StoredUser,
    card: BankCardRecord,
  ): CardAccessTransferDetails {
    return {
      receiverName: card.fullName || owner.fullName,
      receiverHandle: `@${owner.email.split('@')[0]}`,
      accountType: card.accountType,
      bankPartner: BANK_PARTNER_BY_TYPE[card.accountType],
      currency: card.currency,
      cardNumberMasked: card.cardNumberMasked,
      qrReference: card.qrReference,
      qrPayload: card.qrPayload,
      hasPaymentMethod: owner.paymentMethods.length > 0,
    };
  }

  private buildCardMedicalAidDetails(
    owner: StoredUser,
  ): CardAccessMedicalAidDetails | null {
    if (!owner.medicalAid) return null;
    const sub = this.hydrateMedicalAid(owner, owner.medicalAid);
    return {
      provider: sub.provider,
      planName: sub.planName,
      medicalAidType: sub.medicalAidType || 'Individual',
      membershipNumber: sub.membershipNumber,
      status: sub.status,
      joinedAt: sub.joinedAt,
      expiryDate: sub.expiryDate,
      employmentStatus: sub.employmentStatus,
      companyName: sub.companyName,
      principalName: sub.profile?.fullName || owner.fullName,
      dependentsCount: sub.dependents.length,
      dependents: sub.dependents.map((d) => ({
        id: d.id,
        fullName: d.fullName,
        relationship: d.relationship,
        memberSuffix: d.memberSuffix,
        dateOfBirth: d.dateOfBirth,
      })),
      annualLimit: sub.annualLimit,
      usedAmount: sub.usedAmount,
      currency: sub.currency,
      benefits: sub.benefits,
      emergency: sub.emergency,
    };
  }

  requestCardAccess(
    token: string,
    input: { qrPayload?: string; scopes?: CardAccessScope[]; reason?: string },
  ): { request: CardAccessRequest; accessStatus: 'pending' | 'approved' | 'owner' } {
    const { user } = this.requireSession(token);
    const raw = String(input.qrPayload || '').trim();
    if (!raw) {
      throw new BankingLedgerError(400, 'Bank card QR payload is required.', 'EMPTY_QR');
    }
    const { parsed, verified } = this.decodeQrPayload(raw);
    if (!parsed || !verified || !parsed.uid) {
      throw new BankingLedgerError(
        400,
        'Only verified HM QR Banking bank cards can request owner permission.',
        'INVALID_CARD_QR',
      );
    }
    const owner = this.users.get(parsed.uid);
    const card = owner?.cards.find(
      (c) => c.qrReference === parsed.ref || (parsed.cid ? c.id === parsed.cid : false),
    );
    if (!owner || !card) {
      throw new BankingLedgerError(404, 'Bank card not found for this QR code.', 'CARD_NOT_FOUND');
    }

    const allowedScopes: CardAccessScope[] = ['transfer', 'medical_aid'];
    const rawScopes: unknown[] = Array.isArray(input.scopes) ? input.scopes : allowedScopes;
    const scopes = Array.from(
      new Set(
        rawScopes.filter(
          (s): s is CardAccessScope =>
            typeof s === 'string' && allowedScopes.includes(s as CardAccessScope),
        ),
      ),
    );
    if (!scopes.length) {
      throw new BankingLedgerError(
        400,
        'Select at least one section (Money Transfer or Medical Aid) to request.',
        'SCOPES_REQUIRED',
      );
    }

    if (owner.id === user.id) {
      return {
        accessStatus: 'owner',
        request: {
          id: `owner-${card.id}`,
          cardId: card.id,
          cardReference: card.qrReference,
          cardLabel: card.fullName,
          ownerUserId: owner.id,
          ownerName: owner.fullName,
          requesterUserId: user.id,
          requesterName: user.fullName,
          requesterEmail: user.email,
          requesterPhoto: user.profilePhoto,
          scopes,
          approvedScopes: ['transfer', 'medical_aid'],
          reason: 'Card owner self-view',
          status: 'approved',
          requestedAt: new Date().toISOString(),
          respondedAt: new Date().toISOString(),
        },
      };
    }

    if (!Array.isArray(owner.cardAccessRequests)) {
      owner.cardAccessRequests = [];
    }

    // Reuse active pending request from same requester if present
    const existingPending = owner.cardAccessRequests.find(
      (r) => r.cardId === card.id && r.requesterUserId === user.id && r.status === 'pending',
    );
    if (existingPending) {
      existingPending.scopes = scopes;
      existingPending.reason = String(input.reason || existingPending.reason || '').trim().slice(0, 160);
      existingPending.requestedAt = new Date().toISOString();
      this.saveToDisk();
      return { request: existingPending, accessStatus: 'pending' };
    }

    const request: CardAccessRequest = {
      id: safeId('creq'),
      cardId: card.id,
      cardReference: card.qrReference,
      cardLabel: `${card.fullName} (${card.cardNumberMasked})`,
      ownerUserId: owner.id,
      ownerName: owner.fullName,
      requesterUserId: user.id,
      requesterName: user.fullName,
      requesterEmail: user.email,
      requesterPhoto: user.profilePhoto,
      scopes,
      reason: String(input.reason || '').trim().slice(0, 160) || 'Requested via Bank Card QR scan',
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };
    owner.cardAccessRequests.unshift(request);
    if (owner.cardAccessRequests.length > 60) owner.cardAccessRequests.length = 60;

    const scopeLabel = scopes
      .map((s) => (s === 'transfer' ? 'Money Transfer' : 'Medical Aid'))
      .join(' & ');
    this.pushNotification(
      owner,
      'Bank Card Permission Request',
      `${user.fullName} scanned your card (${card.qrReference}) and asked for access to ${scopeLabel}. Open Bank Card to approve or deny.`,
      'security',
      card.qrReference,
    );
    this.pushAudit(
      owner,
      'Card Access Requested',
      `${user.fullName} requested ${scopeLabel} access on card ${card.qrReference}.`,
      'security',
      'warning',
    );
    this.saveToDisk();
    return { request, accessStatus: 'pending' };
  }

  respondToCardAccess(
    token: string,
    requestId: string,
    input: {
      action: 'approve' | 'deny' | 'revoke';
      approvedScopes?: CardAccessScope[];
      durationHours?: number;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!Array.isArray(user.cardAccessRequests)) {
      user.cardAccessRequests = [];
    }
    const reqRecord = user.cardAccessRequests.find((r) => r.id === requestId);
    if (!reqRecord || reqRecord.ownerUserId !== user.id) {
      throw new BankingLedgerError(
        404,
        'Permission request not found on your bank cards.',
        'REQUEST_NOT_FOUND',
      );
    }

    const now = new Date().toISOString();
    const requester = this.users.get(reqRecord.requesterUserId);

    if (input.action === 'approve') {
      const allowedScopes: CardAccessScope[] = ['transfer', 'medical_aid'];
      const chosen = Array.isArray(input.approvedScopes)
        ? input.approvedScopes.filter((s): s is CardAccessScope => allowedScopes.includes(s))
        : reqRecord.scopes;
      if (!chosen.length) {
        throw new BankingLedgerError(
          400,
          'Choose at least one permission to grant.',
          'SCOPES_REQUIRED',
        );
      }
      const hours = Math.max(1, Math.min(168, Number(input.durationHours) || 24));
      reqRecord.status = 'approved';
      reqRecord.approvedScopes = Array.from(new Set(chosen));
      reqRecord.respondedAt = now;
      reqRecord.expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

      const scopeLabel = reqRecord.approvedScopes
        .map((s) => (s === 'transfer' ? 'Money Transfer' : 'Medical Aid'))
        .join(' & ');
      this.pushAudit(
        user,
        'Card Access Approved',
        `Granted ${reqRecord.requesterName} access to ${scopeLabel} on ${reqRecord.cardReference} for ${hours}h.`,
        'security',
        'success',
      );
      if (requester) {
        this.pushNotification(
          requester,
          'Card Permission Approved',
          `${user.fullName} approved your access to ${scopeLabel} on card ${reqRecord.cardReference}.`,
          'security',
          reqRecord.cardReference,
        );
      }
    } else if (input.action === 'deny') {
      reqRecord.status = 'denied';
      reqRecord.approvedScopes = [];
      reqRecord.respondedAt = now;
      this.pushAudit(
        user,
        'Card Access Denied',
        `Denied ${reqRecord.requesterName} access to card ${reqRecord.cardReference}.`,
        'security',
        'info',
      );
    } else {
      reqRecord.status = 'revoked';
      reqRecord.approvedScopes = [];
      reqRecord.respondedAt = now;
      reqRecord.expiresAt = now;
      this.pushAudit(
        user,
        'Card Access Revoked',
        `Revoked ${reqRecord.requesterName}'s access to card ${reqRecord.cardReference}.`,
        'security',
        'warning',
      );
    }

    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  getCardAccessDetails(token: string, requestId: string): CardAccessDetailsResponse {
    const { user } = this.requireSession(token);
    let owner: StoredUser | undefined;
    let reqRecord: CardAccessRequest | undefined;

    for (const candidate of this.users.values()) {
      const hit = (candidate.cardAccessRequests || []).find((r) => r.id === requestId);
      if (hit) {
        owner = candidate;
        reqRecord = hit;
        break;
      }
    }

    if (!owner || !reqRecord) {
      throw new BankingLedgerError(404, 'Permission request not found.', 'REQUEST_NOT_FOUND');
    }
    if (reqRecord.requesterUserId !== user.id && reqRecord.ownerUserId !== user.id) {
      throw new BankingLedgerError(
        403,
        'You are not authorized to view this card permission request.',
        'FORBIDDEN',
      );
    }
    if (reqRecord.status !== 'approved') {
      throw new BankingLedgerError(
        403,
        `Card owner has not granted permission (current status: ${reqRecord.status}).`,
        'PERMISSION_REQUIRED',
      );
    }
    if (reqRecord.expiresAt && new Date(reqRecord.expiresAt).getTime() < Date.now()) {
      reqRecord.status = 'revoked';
      this.saveToDisk();
      throw new BankingLedgerError(
        403,
        'Card owner permission has expired. Please request permission again.',
        'PERMISSION_EXPIRED',
      );
    }

    const card = owner.cards.find((c) => c.id === reqRecord!.cardId);
    if (!card) {
      throw new BankingLedgerError(404, 'Bank card no longer exists.', 'CARD_NOT_FOUND');
    }

    const approvedScopes = reqRecord.approvedScopes || reqRecord.scopes;
    return {
      accessStatus: owner.id === user.id ? 'owner' : 'approved',
      requestId: reqRecord.id,
      approvedScopes,
      expiresAt: reqRecord.expiresAt,
      cardHolderName: card.fullName,
      cardMasked: card.cardNumberMasked,
      cardReference: card.qrReference,
      transfer: approvedScopes.includes('transfer')
        ? this.buildCardTransferDetails(owner, card)
        : undefined,
      medicalAid: approvedScopes.includes('medical_aid')
        ? this.buildCardMedicalAidDetails(owner)
        : undefined,
    };
  }

  getOwnerCardAccessDetails(token: string, cardId: string): CardAccessDetailsResponse {
    const { user } = this.requireUnlockedVault(token);
    const card = user.cards.find((c) => c.id === cardId);
    if (!card) {
      throw new BankingLedgerError(404, 'Bank card not found in your unlocked vault.', 'CARD_NOT_FOUND');
    }
    return {
      accessStatus: 'owner',
      approvedScopes: ['transfer', 'medical_aid'],
      cardHolderName: card.fullName,
      cardMasked: card.cardNumberMasked,
      cardReference: card.qrReference,
      transfer: this.buildCardTransferDetails(user, card),
      medicalAid: this.buildCardMedicalAidDetails(user),
    };
  }

  sendPayment(
    token: string,
    input: {
      qrPayload: string;
      fromAccountId: string;
      amount: number;
      currency?: CurrencyCode;
      note?: string;
      verificationMethod: 'PIN' | 'Biometric';
      pin?: string;
      idempotencyKey?: string;
    },
  ): { transaction: TransactionRecord; duplicate: boolean; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);

    if (input.idempotencyKey) {
      const existing = user.transactions.find((t) => t.idempotencyKey === input.idempotencyKey);
      if (existing) {
        return {
          transaction: existing,
          duplicate: true,
          user: this.serializeUser(user, session.deviceId, true),
        };
      }
    }

    if (input.verificationMethod === 'PIN') {
      if (!verifySecret(String(input.pin || '').trim(), user.pinHash)) {
        throw new BankingLedgerError(401, 'Incorrect Vault PIN. Payment cancelled.', 'INVALID_PIN');
      }
    } else if (!user.biometricEnabled) {
      throw new BankingLedgerError(400, 'Enable biometric verification in Vault settings first.', 'BIOMETRIC_DISABLED');
    }

    const preview = this.resolveQr(token, input.qrPayload);
    if (preview.blocked) {
      throw new BankingLedgerError(403, 'This QR code is blocked inside your Banking Vault.', 'QR_BLOCKED');
    }
    if (preview.expired) {
      throw new BankingLedgerError(400, 'This QR code has expired. Request a new code.', 'QR_EXPIRED');
    }

    const account = user.accounts.find((a) => a.id === input.fromAccountId) || user.accounts[0];
    if (!account) {
      throw new BankingLedgerError(400, 'Funding account not found.', 'ACCOUNT_NOT_FOUND');
    }

    const currency: CurrencyCode = isSupportedCurrency(input.currency)
      ? input.currency
      : preview.currency;
    const amount = Math.round(Number(input.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BankingLedgerError(400, 'Enter a valid payment amount greater than zero.', 'INVALID_AMOUNT');
    }

    const limits = getEffectiveLimits(currency, user.limits);
    if (amount > limits.perTransaction) {
      throw new BankingLedgerError(
        400,
        `Amount exceeds your per-transaction limit of ${formatMoney(limits.perTransaction, currency)}.`,
        'LIMIT_EXCEEDED',
      );
    }

    const fee = getCurrencyFee(currency);
    const total = Math.round((amount + fee) * 100) / 100;
    const nowIso = new Date().toISOString();
    const reference = `TX-${randomDigits(8)}`;
    const idempotencyKey = input.idempotencyKey || safeId('idem');
    const receiptHash = sha256Hex(`${reference}|${amount}|${currency}|${nowIso}`).slice(0, 16).toUpperCase();

    const failedNoMethod = user.paymentMethods.length === 0;
    const tx: TransactionRecord = {
      id: safeId('tx'),
      reference,
      idempotencyKey,
      direction: 'sent',
      qrType: preview.type,
      counterpartyName: preview.receiverName,
      counterpartyHandle: preview.receiverHandle,
      counterpartyType: preview.receiverAccountType,
      accountId: account.id,
      accountLabel: account.label,
      amount,
      fee,
      currency,
      note: String(input.note || preview.note || '').trim().slice(0, 120),
      status: failedNoMethod ? 'failed' : 'completed',
      failureReason: failedNoMethod
        ? 'No real payment method linked in Bank Details yet.'
        : undefined,
      verificationMethod: input.verificationMethod,
      riskLevel: preview.riskLevel,
      createdAt: nowIso,
      receiptHash,
    };

    user.transactions.unshift(tx);
    if (tx.status === 'completed') {
      account.balance = Math.round((account.balance - total) * 100) / 100;
      if (preview.receiverUserId && preview.receiverUserId !== user.id) {
        const receiver = this.users.get(preview.receiverUserId);
        if (receiver) {
          const recvAcc =
            receiver.accounts.find((a) => a.currency === currency) || receiver.accounts[0];
          if (recvAcc) {
            recvAcc.balance = Math.round((recvAcc.balance + amount) * 100) / 100;
          }
          receiver.transactions.unshift({
            ...tx,
            id: safeId('tx'),
            direction: 'received',
            counterpartyName: user.fullName,
            counterpartyHandle: `@${user.email.split('@')[0]}`,
            counterpartyType: user.primaryAccountType,
            accountId: recvAcc?.id || '',
            accountLabel: recvAcc?.label || 'Primary Wallet',
            fee: 0,
          });
          this.pushNotification(
            receiver,
            'Payment Received',
            `Received ${formatMoney(amount, currency)} from ${user.fullName}.`,
            'payment_received',
            reference,
          );
        }
      }
      this.pushNotification(
        user,
        'Payment Sent',
        `Sent ${formatMoney(amount, currency)} to ${preview.receiverName} (fee ${formatMoney(fee, currency)}).`,
        'payment_sent',
        reference,
      );
      this.pushAudit(
        user,
        'QR Payment Completed',
        `${reference}: Sent ${formatMoney(amount, currency)} to ${preview.receiverName}.`,
        'payment',
        'success',
      );
    } else {
      this.pushNotification(
        user,
        'Payment Failed',
        tx.failureReason || 'Payment could not be completed.',
        'payment_failed',
        reference,
      );
    }

    this.saveToDisk();
    if (tx.status === 'failed') {
      throw new BankingLedgerError(
        400,
        tx.failureReason || 'Link a bank account, card, mobile money, or Google Pay in Bank Details before transacting.',
        'NO_PAYMENT_METHOD',
      );
    }

    return {
      transaction: tx,
      duplicate: false,
      user: this.serializeUser(user, session.deviceId, true),
    };
  }

  addPaymentMethod(token: string, input: Record<string, unknown>): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const type: PaymentMethodType = PAYMENT_METHOD_TYPES.includes(input.type as PaymentMethodType)
      ? (input.type as PaymentMethodType)
      : 'bank_account';
    const providerName = String(
      input.providerName || (type === 'google_pay' ? 'Google Pay' : ''),
    )
      .trim()
      .slice(0, 80);
    const accountHolderName = String(input.accountHolderName || user.fullName)
      .trim()
      .slice(0, 80);
    const accountNumber = String(input.accountNumber || '').trim();
    if (!providerName || !accountHolderName || !accountNumber) {
      throw new BankingLedgerError(
        400,
        'Provider name, account holder name, and account/wallet number are required.',
        'MISSING_FIELDS',
      );
    }
    const currency: CurrencyCode = isSupportedCurrency(input.currency) ? input.currency : 'USD';
    const branchName = String(input.branchName || '').trim().slice(0, 80);
    const branchOrSwiftCode = String(input.branchOrSwiftCode || '').trim().slice(0, 40);
    const phoneNumber = String(input.phoneNumber || '').trim().slice(0, 32);

    const id = safeId('pm');
    const isDefault = user.paymentMethods.length === 0;
    const method: SavedPaymentMethod = {
      id,
      type,
      providerName,
      accountHolderName,
      accountNumberMasked: maskTail(accountNumber, 4),
      branchName,
      branchOrSwiftMasked: branchOrSwiftCode ? maskTail(branchOrSwiftCode, 3) : '',
      phoneNumber,
      currency,
      isDefault,
      addedAt: new Date().toISOString(),
    };

    user.paymentMethods.unshift(method);
    user.paymentMethodSecrets[id] = this.encryptJson({
      accountNumber,
      branchOrSwiftCode,
      phoneNumber,
    });
    this.pushAudit(
      user,
      'Payment Method Added',
      `Encrypted and linked ${providerName} (${method.accountNumberMasked}, ${currency}).`,
      'vault',
      'success',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  deletePaymentMethod(token: string, methodId: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    user.paymentMethods = user.paymentMethods.filter((m) => m.id !== methodId);
    delete user.paymentMethodSecrets[methodId];
    if (user.paymentMethods.length > 0 && !user.paymentMethods.some((m) => m.isDefault)) {
      user.paymentMethods[0].isDefault = true;
    }
    this.pushAudit(user, 'Payment Method Removed', `Deleted payment method ${methodId}.`, 'vault', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  setDefaultPaymentMethod(token: string, methodId: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const hit = user.paymentMethods.find((m) => m.id === methodId);
    if (!hit) {
      throw new BankingLedgerError(404, 'Payment method not found.', 'METHOD_NOT_FOUND');
    }
    for (const m of user.paymentMethods) {
      m.isDefault = m.id === methodId;
    }
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  respondToQrScan(
    token: string,
    scanId: string,
    action: 'save_chat' | 'ignore' | 'block',
  ): { chatId?: string; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const scan = user.pendingQrScans.find((s) => s.id === scanId);
    if (!scan) {
      throw new BankingLedgerError(404, 'QR scan alert not found.', 'SCAN_NOT_FOUND');
    }

    if (action === 'ignore') {
      scan.status = 'ignored';
      this.saveToDisk();
      return { user: this.serializeUser(user, session.deviceId, true) };
    }

    if (action === 'block') {
      scan.status = 'blocked';
      this.blockQr(token, scan.qrReference, scan.scannerName, 'Scanner blocked from Vault alert');
      this.saveToDisk();
      return { user: this.serializeUser(user, session.deviceId, true) };
    }

    scan.status = 'saved_to_chat';
    let thread = user.vaultChats.find((c) => c.peerUserId === scan.scannerUserId);
    if (!thread) {
      const now = new Date().toISOString();
      thread = {
        id: safeId('cht'),
        peerUserId: scan.scannerUserId,
        peerName: scan.scannerName,
        peerEmail: scan.scannerEmail,
        peerPhoto: scan.scannerPhoto,
        peerHasPaymentMethod: scan.scannerHasPaymentMethod,
        peerQrReference: scan.qrReference,
        blocked: false,
        blockedByMe: false,
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: safeId('msg'),
            chatId: '',
            senderUserId: 'system',
            senderName: 'HM Vault',
            text: `Secure chat opened after QR scan ${scan.qrReference}.`,
            createdAt: now,
            kind: 'system',
          },
        ],
      };
      thread.messages[0].chatId = thread.id;
      user.vaultChats.unshift(thread);
    }
    this.saveToDisk();
    return { chatId: thread.id, user: this.serializeUser(user, session.deviceId, true) };
  }

  startVaultChatFromQr(
    token: string,
    qrPayload: string,
  ): { chatId: string; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    const preview = this.resolveQr(token, qrPayload);
    const peerId = preview.receiverUserId || `peer-${sha256Hex(preview.reference).slice(0, 8)}`;

    let thread = user.vaultChats.find(
      (c) => c.peerUserId === peerId || c.peerQrReference === preview.reference,
    );
    if (!thread) {
      const now = new Date().toISOString();
      const chatId = safeId('cht');
      thread = {
        id: chatId,
        peerUserId: peerId,
        peerName: preview.receiverName,
        peerEmail: preview.receiverHandle,
        peerHasPaymentMethod: Boolean(preview.receiverHasPaymentMethod),
        peerQrReference: preview.reference,
        blocked: false,
        blockedByMe: false,
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: safeId('msg'),
            chatId,
            senderUserId: 'system',
            senderName: 'HM Vault',
            text: `Contact verified via QR (${preview.reference}).`,
            createdAt: now,
            kind: 'system',
          },
        ],
      };
      user.vaultChats.unshift(thread);
      this.pushAudit(user, 'Vault Chat Started', `Added ${preview.receiverName} from QR scan.`, 'qr', 'success');
      this.saveToDisk();
    }
    return { chatId: thread.id, user: this.serializeUser(user, session.deviceId, true) };
  }

  sendChatMessage(token: string, chatId: string, text: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const thread = user.vaultChats.find((c) => c.id === chatId);
    if (!thread) {
      throw new BankingLedgerError(404, 'Vault chat thread not found.', 'CHAT_NOT_FOUND');
    }
    if (thread.blocked) {
      throw new BankingLedgerError(403, 'This contact is blocked inside your Vault.', 'CHAT_BLOCKED');
    }
    const clean = String(text || '').trim().slice(0, 1000);
    if (!clean) {
      throw new BankingLedgerError(400, 'Message cannot be empty.', 'EMPTY_MESSAGE');
    }
    const now = new Date().toISOString();
    const message: VaultChatMessage = {
      id: safeId('msg'),
      chatId: thread.id,
      senderUserId: user.id,
      senderName: user.fullName,
      text: clean,
      createdAt: now,
      kind: 'text',
    };
    thread.messages.push(message);
    thread.updatedAt = now;

    // Deliver to peer if peer is a registered user
    const peer = this.users.get(thread.peerUserId);
    if (peer) {
      let peerThread = peer.vaultChats.find((c) => c.peerUserId === user.id);
      if (!peerThread) {
        const peerChatId = safeId('cht');
        peerThread = {
          id: peerChatId,
          peerUserId: user.id,
          peerName: user.fullName,
          peerEmail: user.email,
          peerPhoto: user.profilePhoto,
          peerHasPaymentMethod: user.paymentMethods.length > 0,
          blocked: false,
          blockedByMe: false,
          createdAt: now,
          updatedAt: now,
          messages: [],
        };
        peer.vaultChats.unshift(peerThread);
      }
      if (!peerThread.blocked) {
        peerThread.messages.push({ ...message, id: safeId('msg'), chatId: peerThread.id });
        peerThread.updatedAt = now;
        this.pushNotification(peer, 'New Vault Message', `${user.fullName}: ${clean.slice(0, 80)}`, 'chat');
      }
    }

    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  blockChatParticipant(token: string, chatId: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const thread = user.vaultChats.find((c) => c.id === chatId);
    if (!thread) {
      throw new BankingLedgerError(404, 'Vault chat thread not found.', 'CHAT_NOT_FOUND');
    }
    thread.blocked = true;
    thread.blockedByMe = true;
    if (thread.peerQrReference) {
      this.blockQr(token, thread.peerQrReference, thread.peerName, 'Blocked from Vault Chats');
    }
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  saveMerchantProfile(token: string, input: Record<string, unknown>): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const businessName = String(input.businessName || '').trim().slice(0, 80);
    const ownerFullName = String(input.ownerFullName || user.fullName).trim().slice(0, 80);
    if (!businessName) {
      throw new BankingLedgerError(400, 'Business name is required.', 'MISSING_BUSINESS_NAME');
    }
    const currency: CurrencyCode = isSupportedCurrency(input.currency) ? input.currency : 'USD';
    const existing = user.merchantIntegration;
    user.merchantIntegration = {
      businessName,
      ownerFullName,
      isAdultConfirmed: Boolean(input.isAdultConfirmed),
      emailVerified: true,
      settlementAccountId: input.settlementAccountId ? String(input.settlementAccountId) : existing?.settlementAccountId,
      providerName: String(input.providerName || 'Paynow / Local Merchant Rail').trim().slice(0, 80),
      integrationName: String(input.integrationName || `${businessName} QR Checkout`).trim().slice(0, 80),
      returnUrl: String(input.returnUrl || '').trim().slice(0, 240),
      webhookUrl: String(input.webhookUrl || '').trim().slice(0, 240),
      currency,
      mode: existing?.mode || 'test',
      credentialsConfigured: existing?.credentialsConfigured || false,
      integrationIdMasked: existing?.integrationIdMasked,
      integrationKeyFingerprint: existing?.integrationKeyFingerprint,
      testPaymentVerified: existing?.testPaymentVerified || false,
      liveAccessStatus: existing?.liveAccessStatus || 'not_requested',
      liveAccessRequestedAt: existing?.liveAccessRequestedAt,
      updatedAt: new Date().toISOString(),
    };
    this.pushAudit(user, 'Merchant Profile Saved', `Updated merchant profile for ${businessName}.`, 'vault', 'success');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  saveMerchantCredentials(token: string, input: Record<string, unknown>): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.merchantIntegration) {
      throw new BankingLedgerError(400, 'Save your merchant profile first.', 'MERCHANT_PROFILE_REQUIRED');
    }
    const integrationId = String(input.integrationId || '').trim();
    const integrationKey = String(input.integrationKey || '').trim();
    if (!integrationId || !integrationKey) {
      throw new BankingLedgerError(400, 'Integration ID and Integration Key are required.', 'MISSING_CREDENTIALS');
    }
    const mode: MerchantIntegrationMode = input.mode === 'live' ? 'live' : 'test';
    const maskedId = maskTail(integrationId, 4);
    const fingerprint = sha256Hex(integrationKey).slice(0, 12).toUpperCase();
    user.merchantSecrets = {
      integrationIdEncrypted: this.encryptJson(integrationId),
      integrationKeyEncrypted: this.encryptJson(integrationKey),
      integrationIdMasked: maskedId,
      integrationKeyFingerprint: fingerprint,
    };
    user.merchantIntegration = {
      ...user.merchantIntegration,
      mode,
      credentialsConfigured: true,
      integrationIdMasked: maskedId,
      integrationKeyFingerprint: fingerprint,
      updatedAt: new Date().toISOString(),
    };
    this.pushAudit(user, 'Merchant Credentials Sealed', `Encrypted integration credentials (${mode.toUpperCase()} mode).`, 'security', 'success');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  createMerchantPaymentRequest(
    token: string,
    input: { amount?: number; currency?: CurrencyCode; description?: string },
  ): { request: MerchantPaymentRequest; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.merchantIntegration) {
      throw new BankingLedgerError(400, 'Configure your merchant profile first.', 'MERCHANT_PROFILE_REQUIRED');
    }
    const amount = Math.round(Number(input.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BankingLedgerError(400, 'Enter a valid amount greater than zero.', 'INVALID_AMOUNT');
    }
    const currency: CurrencyCode = isSupportedCurrency(input.currency)
      ? input.currency
      : user.merchantIntegration.currency;
    const id = safeId('mreq');
    const reference = `MRC-${randomDigits(6)}`;
    const now = Date.now();
    const exp = now + 24 * 3600 * 1000;
    const description = String(input.description || 'Merchant QR checkout').trim().slice(0, 120);
    const qrPayload = this.encodeQrPayload({
      v: '1',
      ref: reference,
      type: 'merchant',
      uid: user.id,
      cur: currency,
      amt: amount,
      lbl: user.merchantIntegration.businessName,
      note: description,
      exp,
      mreq: id,
    });

    const request: MerchantPaymentRequest = {
      id,
      merchantUserId: user.id,
      merchantName: user.merchantIntegration.businessName,
      reference,
      qrPayload,
      amount,
      currency,
      description,
      providerName: user.merchantIntegration.providerName,
      mode: user.merchantIntegration.mode,
      status: 'pending',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(exp).toISOString(),
    };
    user.merchantPaymentRequests.unshift(request);
    this.saveToDisk();
    return { request, user: this.serializeUser(user, session.deviceId, true) };
  }

  authorizeMerchantPaymentRequest(
    token: string,
    requestId: string,
    input: { verificationMethod: 'PIN' | 'Biometric'; pin?: string },
  ): { request: MerchantPaymentRequest; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    if (input.verificationMethod === 'PIN') {
      if (!verifySecret(String(input.pin || '').trim(), user.pinHash)) {
        throw new BankingLedgerError(401, 'Incorrect Vault PIN.', 'INVALID_PIN');
      }
    }
    let merchant: StoredUser | undefined;
    let request: MerchantPaymentRequest | undefined;
    for (const candidate of this.users.values()) {
      const hit = candidate.merchantPaymentRequests.find((r) => r.id === requestId);
      if (hit) {
        merchant = candidate;
        request = hit;
        break;
      }
    }
    if (!merchant || !request) {
      throw new BankingLedgerError(404, 'Merchant payment request not found.', 'REQUEST_NOT_FOUND');
    }
    request.status = 'authorized';
    request.payerUserId = user.id;
    request.payerName = user.fullName;
    request.payerEmail = user.email;
    request.authorizedAt = new Date().toISOString();
    this.pushNotification(
      merchant,
      'Merchant Payment Authorized',
      `${user.fullName} authorized ${request.reference} (${formatMoney(request.amount, request.currency)}). Verify to settle.`,
      'payment_received',
      request.reference,
    );
    this.saveToDisk();
    return { request: { ...request }, user: this.serializeUser(user, session.deviceId, true) };
  }

  verifyMerchantPaymentRequest(
    token: string,
    requestId: string,
  ): { request: MerchantPaymentRequest; user: UserSessionPayload } {
    const { session, user } = this.requireUnlockedVault(token);
    let merchant: StoredUser | undefined;
    let request: MerchantPaymentRequest | undefined;
    for (const candidate of this.users.values()) {
      const hit = candidate.merchantPaymentRequests.find((r) => r.id === requestId);
      if (hit) {
        merchant = candidate;
        request = hit;
        break;
      }
    }
    if (!merchant || !request) {
      throw new BankingLedgerError(404, 'Merchant payment request not found.', 'REQUEST_NOT_FOUND');
    }
    if (request.status === 'pending') {
      throw new BankingLedgerError(400, 'Customer must authorize this QR payment first.', 'NOT_AUTHORIZED');
    }
    request.status = 'verified';
    request.verifiedAt = new Date().toISOString();
    request.verificationRef = `VRF-${randomDigits(8)}`;
    if (merchant.merchantIntegration) {
      merchant.merchantIntegration.testPaymentVerified = true;
    }
    this.saveToDisk();
    return { request: { ...request }, user: this.serializeUser(user, session.deviceId, true) };
  }

  requestMerchantLiveAccess(token: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.merchantIntegration) {
      throw new BankingLedgerError(400, 'Configure your merchant profile first.', 'MERCHANT_PROFILE_REQUIRED');
    }
    user.merchantIntegration.liveAccessStatus = 'pending_review';
    user.merchantIntegration.liveAccessRequestedAt = new Date().toISOString();
    this.pushAudit(user, 'Merchant Live Access Requested', 'Submitted readiness review for live mode.', 'vault', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  markNotificationsRead(token: string): UserSessionPayload {
    const { session, user } = this.requireSession(token);
    for (const n of user.notifications) n.read = true;
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, !user.vaultLocked && !user.emergencyLocked);
  }

  createAccount(
    token: string,
    input: { label?: string; accountType?: AccountType; currency?: CurrencyCode },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const accountType: AccountType = ACCOUNT_TYPES.includes(input.accountType as AccountType)
      ? (input.accountType as AccountType)
      : 'personal';
    const currency: CurrencyCode = isSupportedCurrency(input.currency) ? input.currency : 'USD';
    const label =
      String(input.label || '').trim() ||
      (accountType === 'google_pay'
        ? `Google Pay (${currency})`
        : `${accountType.charAt(0).toUpperCase() + accountType.slice(1)} ${currency}`);
    const acc = this.createBankAccountRecord(user, accountType, currency, label, false);
    user.accounts.push(acc);
    this.pushAudit(user, 'Account Opened', `Opened ${acc.label} (${acc.accountType}, ${currency}).`, 'vault', 'success');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateProfilePhoto(token: string, profilePhoto: string | null): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (profilePhoto === null || profilePhoto === '') {
      user.profilePhoto = undefined;
    } else if (SAFE_PHOTO_REGEX.test(profilePhoto) && profilePhoto.length <= 450_000) {
      user.profilePhoto = profilePhoto;
    } else {
      throw new BankingLedgerError(400, 'Invalid profile photo format or size.', 'INVALID_PHOTO');
    }
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  private hydrateMedicalAid(user: StoredUser, sub: MedicalAidSubscription): MedicalAidSubscription {
    const expiryDate =
      sub.expiryDate ||
      new Date(new Date(sub.joinedAt).getTime() + 365 * 24 * 3600 * 1000).toISOString();
    const qrPayload =
      sub.qrPayload ||
      this.encodeQrPayload({
        v: '1',
        ref: sub.membershipNumber,
        type: 'personal',
        uid: user.id,
        cur: sub.currency,
        lbl: `${sub.provider} ${sub.planTier.toUpperCase()}`,
        note: `MEDAID|${sub.membershipNumber}|${sub.status}`,
      });
    const benefits = sub.benefits || buildDefaultBenefits(sub.annualLimit, sub.planTier);
    const profile: MedicalAidMemberProfile = sub.profile || {
      fullName: user.fullName,
      dateOfBirth: '',
      gender: 'Prefer not to say',
      phone: '',
      email: user.email,
      homeAddress: '',
      nationalIdMasked: '••••',
      hasNationalId: false,
      profilePhoto: user.profilePhoto,
    };
    const dependents = sub.dependents.map((d, idx) => ({
      ...d,
      memberSuffix: d.memberSuffix || String(idx + 1).padStart(2, '0'),
    }));
    return {
      ...sub,
      expiryDate,
      qrPayload,
      profile,
      benefits,
      dependents,
      claims: [...sub.claims],
      preAuths: sub.preAuths ? [...sub.preAuths] : [],
      payments: sub.payments ? [...sub.payments] : [],
      emergency: sub.emergency || {
        nextOfKinName: '',
        nextOfKinPhone: '',
        bloodGroup: 'Unknown',
        allergies: 'None recorded',
      },
    };
  }

  private ensureMedicalAidInitialized(user: StoredUser): MedicalAidSubscription {
    if (!user.medicalAid) {
      throw new BankingLedgerError(
        400,
        'No active medical aid subscription found.',
        'NO_MEDICAL_AID',
      );
    }
    user.medicalAid = this.hydrateMedicalAid(user, user.medicalAid);
    return user.medicalAid;
  }

  joinMedicalAid(
    token: string,
    input: {
      provider: MedicalAidProvider;
      planTier: MedicalAidPlanTier;
      currency: CurrencyCode;
      membershipNumber?: string;
      medicalAidType?: MedicalAidType;
      employmentStatus?: MedicalAidEmploymentStatus;
      companyName?: string;
      employerSharePercent?: number;
      startDate?: string;
      expiryDate?: string;
      dependents?: {
        fullName: string;
        relationship: Exclude<MedicalAidRelationship, 'Principal Member'>;
        memberSuffix?: string;
        dateOfBirth?: string;
        nationalId?: string;
      }[];
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const provider: MedicalAidProvider = MEDICAL_AID_PLANS[input.provider]
      ? input.provider
      : 'CIMAS';
    const providerConfig = MEDICAL_AID_PLANS[provider];
    const plan =
      providerConfig.plans.find((p) => p.tier === input.planTier) ||
      providerConfig.plans[1];
    const currency: CurrencyCode = SUPPORTED_CURRENCIES.includes(input.currency)
      ? input.currency
      : 'USD';
    const employmentStatus: MedicalAidEmploymentStatus =
      input.employmentStatus === 'employed' ? 'employed' : 'self_employed';
    const companyName =
      employmentStatus === 'employed'
        ? String(input.companyName || '').trim().slice(0, 80)
        : '';
    if (employmentStatus === 'employed' && !companyName) {
      throw new BankingLedgerError(
        400,
        'Enter your company or employer name when enrolled as Employed.',
        'COMPANY_NAME_REQUIRED',
      );
    }
    const rawShare = Number(input.employerSharePercent);
    const employerSharePercent =
      employmentStatus === 'employed'
        ? Number.isFinite(rawShare)
          ? Math.max(0, Math.min(100, Math.round(rawShare)))
          : 50
        : 0;
    const medicalAidType: MedicalAidType = MEDICAL_AID_TYPES.includes(
      input.medicalAidType as MedicalAidType,
    )
      ? (input.medicalAidType as MedicalAidType)
      : employmentStatus === 'employed'
        ? 'Corporate / Employer Group'
        : Array.isArray(input.dependents) && input.dependents.length > 0
          ? 'Family'
          : 'Individual';

    const monthlyPremium = estimateMedicalAidAmount(
      plan.monthlyUsd,
      plan.monthlyZwg,
      currency,
    );
    const annualLimit = estimateMedicalAidAmount(
      plan.annualLimitUsd,
      plan.annualLimitUsd * 3600,
      currency,
    );
    const joinedAt = input.startDate
      ? new Date(input.startDate).toISOString()
      : new Date().toISOString();
    const expiryDate = input.expiryDate
      ? new Date(input.expiryDate).toISOString()
      : new Date(new Date(joinedAt).getTime() + 365 * 24 * 3600 * 1000).toISOString();
    const membershipNumber =
      String(input.membershipNumber || '').trim().slice(0, 40) ||
      `MA-${randomDigits(6)}`;
    const qrPayload = this.encodeQrPayload({
      v: '1',
      ref: membershipNumber,
      type: 'personal',
      uid: user.id,
      cur: currency,
      lbl: `${provider} ${plan.tier.toUpperCase()}`,
      note: `MEDAID|${membershipNumber}|active`,
    });

    let vaultProfile: DecryptedVaultProfile | null = null;
    try {
      vaultProfile = this.decryptJson<DecryptedVaultProfile>(user.vaultProfileEncrypted);
    } catch {
      vaultProfile = null;
    }

    const memberShare =
      employmentStatus === 'employed'
        ? Math.round(monthlyPremium * (1 - employerSharePercent / 100) * 100) / 100
        : monthlyPremium;

    const initialPayment: MedicalAidPaymentRecord = {
      id: `map-${crypto.randomUUID().slice(0, 8)}`,
      reference: `MAP-2026-${randomDigits(5)}`,
      amount: memberShare,
      currency,
      method: 'USD',
      periodLabel: new Date(joinedAt).toLocaleString('en-US', { month: 'short', year: 'numeric' }),
      status: 'paid',
      paidAt: joinedAt,
    };

    const sub: MedicalAidSubscription = {
      id: `ma-${crypto.randomUUID().slice(0, 8)}`,
      provider,
      planTier: plan.tier,
      planName: plan.name,
      medicalAidType,
      employmentStatus,
      companyName: companyName || undefined,
      employerSharePercent,
      membershipNumber,
      monthlyPremium,
      currency,
      status: 'active',
      monthsPaid: 1,
      joinedAt,
      expiryDate,
      nextDueDate: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      qrPayload,
      profile: {
        fullName: vaultProfile?.fullName || user.fullName,
        dateOfBirth: vaultProfile?.dateOfBirth || '',
        gender: 'Prefer not to say',
        phone: vaultProfile?.phone || '',
        email: user.email,
        homeAddress: vaultProfile?.residentialCity || '',
        nationalIdMasked: vaultProfile?.nationalIdMasked || '••••',
        hasNationalId: Boolean(vaultProfile?.nationalIdMasked && vaultProfile.nationalIdMasked !== '••••'),
        profilePhoto: user.profilePhoto,
      },
      dependents: Array.isArray(input.dependents)
        ? input.dependents
            .filter((d) => String(d?.fullName || '').trim().length > 0)
            .slice(0, 12)
            .map((d, idx) => {
              const rel = DEPENDENT_RELATIONSHIPS.includes(d.relationship)
                ? d.relationship
                : 'Dependent';
              const cleanNatId = String(d.nationalId || '').trim();
              const suffix = String(d.memberSuffix || '').trim().slice(0, 4) || String(idx + 1).padStart(2, '0');
              return {
                id: `dep-${idx}-${crypto.randomUUID().slice(0, 6)}`,
                fullName: String(d.fullName || '').trim().slice(0, 50),
                relationship: rel,
                memberSuffix: suffix,
                nationalIdMasked: cleanNatId
                  ? maskTail(cleanNatId, 4)
                  : `•••• ${randomDigits(4)}`,
                dateOfBirth: String(d.dateOfBirth || '').trim().slice(0, 20) || '1998-01-01',
              };
            })
        : [],
      annualLimit,
      usedAmount: 0,
      benefits: buildDefaultBenefits(annualLimit, plan.tier),
      claims: [],
      preAuths: [],
      payments: [initialPayment],
      emergency: {
        nextOfKinName: '',
        nextOfKinPhone: '',
        bloodGroup: 'Unknown',
        allergies: 'None recorded',
      },
    };

    user.medicalAid = sub;
    this.pushAudit(
      user,
      'Joined Medical Aid',
      `Enrolled in ${provider} (${plan.name}, ${medicalAidType}${companyName ? `, Employer: ${companyName}` : ''}) for ${formatMoney(monthlyPremium, currency)}/mo`,
      'vault',
      'success',
    );
    this.pushNotification(
      user,
      'Medical Aid Active',
      `Your ${provider} card (${sub.membershipNumber}) is ready inside your Banking Vault.`,
      'system',
      sub.membershipNumber,
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateMedicalAidProfile(
    token: string,
    input: {
      fullName?: string;
      dateOfBirth?: string;
      gender?: MedicalAidMemberProfile['gender'];
      phone?: string;
      email?: string;
      homeAddress?: string;
      nationalId?: string;
      profilePhoto?: string | null;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    const prev = sub.profile!;
    let nextPhoto = prev.profilePhoto;
    if (input.profilePhoto === null || input.profilePhoto === '') {
      nextPhoto = undefined;
    } else if (typeof input.profilePhoto === 'string') {
      if (!SAFE_PHOTO_REGEX.test(input.profilePhoto) || input.profilePhoto.length > 350_000) {
        throw new BankingLedgerError(400, 'Invalid profile photo format or image is too large.', 'INVALID_PHOTO');
      }
      nextPhoto = input.profilePhoto;
    }
    const cleanNatId = input.nationalId ? String(input.nationalId).trim() : '';
    const allowedGenders: MedicalAidMemberProfile['gender'][] = [
      'Female',
      'Male',
      'Other',
      'Prefer not to say',
    ];
    sub.profile = {
      fullName: String(input.fullName ?? prev.fullName).trim().slice(0, 80) || prev.fullName,
      dateOfBirth: String(input.dateOfBirth ?? prev.dateOfBirth).trim().slice(0, 20),
      gender: allowedGenders.includes(input.gender as MedicalAidMemberProfile['gender'])
        ? (input.gender as MedicalAidMemberProfile['gender'])
        : prev.gender,
      phone: String(input.phone ?? prev.phone).trim().slice(0, 32),
      email: String(input.email ?? prev.email).trim().slice(0, 80),
      homeAddress: String(input.homeAddress ?? prev.homeAddress).trim().slice(0, 160),
      nationalIdMasked: cleanNatId ? maskTail(cleanNatId, 4) : prev.nationalIdMasked,
      hasNationalId: cleanNatId ? true : prev.hasNationalId,
      profilePhoto: nextPhoto,
    };
    this.pushAudit(user, 'Medical Aid Profile Updated', 'Updated principal member profile information.', 'vault', 'info');
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateMedicalAidDetails(
    token: string,
    input: {
      employmentStatus?: MedicalAidEmploymentStatus;
      companyName?: string;
      employerSharePercent?: number;
      medicalAidType?: MedicalAidType;
      membershipNumber?: string;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.medicalAid) {
      throw new BankingLedgerError(
        400,
        'No active medical aid subscription found.',
        'NO_MEDICAL_AID',
      );
    }

    const nextStatus: MedicalAidEmploymentStatus =
      input.employmentStatus === 'employed'
        ? 'employed'
        : input.employmentStatus === 'self_employed'
          ? 'self_employed'
          : user.medicalAid.employmentStatus || 'self_employed';

    const nextCompany =
      nextStatus === 'employed'
        ? String(
            input.companyName !== undefined
              ? input.companyName
              : user.medicalAid.companyName || '',
          )
            .trim()
            .slice(0, 80)
        : '';

    if (nextStatus === 'employed' && !nextCompany) {
      throw new BankingLedgerError(
        400,
        'Enter your company or employer name when marked as Employed.',
        'COMPANY_NAME_REQUIRED',
      );
    }

    const rawShare = Number(
      input.employerSharePercent !== undefined
        ? input.employerSharePercent
        : user.medicalAid.employerSharePercent ?? 50,
    );
    const nextShare =
      nextStatus === 'employed'
        ? Number.isFinite(rawShare)
          ? Math.max(0, Math.min(100, Math.round(rawShare)))
          : 50
        : 0;

    const nextType: MedicalAidType = MEDICAL_AID_TYPES.includes(
      input.medicalAidType as MedicalAidType,
    )
      ? (input.medicalAidType as MedicalAidType)
      : user.medicalAid.medicalAidType || 'Individual';

    const nextMemberNo =
      input.membershipNumber !== undefined
        ? String(input.membershipNumber).trim().slice(0, 40) ||
          user.medicalAid.membershipNumber
        : user.medicalAid.membershipNumber;

    user.medicalAid = {
      ...user.medicalAid,
      employmentStatus: nextStatus,
      companyName: nextCompany || undefined,
      employerSharePercent: nextShare,
      medicalAidType: nextType,
      membershipNumber: nextMemberNo,
    };

    this.pushAudit(
      user,
      'Medical Aid Details Updated',
      `Updated card details: ${nextType}${nextCompany ? `, Employer: ${nextCompany} (${nextShare}%)` : ', Self-Employed'}.`,
      'vault',
      'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  addMedicalAidDependent(
    token: string,
    input: {
      fullName?: string;
      relationship?: Exclude<MedicalAidRelationship, 'Principal Member'>;
      dateOfBirth?: string;
      nationalId?: string;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.medicalAid) {
      throw new BankingLedgerError(
        400,
        'Enroll in a medical aid plan before adding registered members.',
        'NO_MEDICAL_AID',
      );
    }
    const fullName = String(input.fullName || '').trim().slice(0, 50);
    if (!fullName) {
      throw new BankingLedgerError(
        400,
        'Enter the full name of the person to register on your card.',
        'MEMBER_NAME_REQUIRED',
      );
    }
    if (user.medicalAid.dependents.length >= 12) {
      throw new BankingLedgerError(
        400,
        'Maximum of 12 registered dependents reached for this card.',
        'MAX_DEPENDENTS',
      );
    }
    const relationship = DEPENDENT_RELATIONSHIPS.includes(
      input.relationship as Exclude<MedicalAidRelationship, 'Principal Member'>,
    )
      ? (input.relationship as Exclude<MedicalAidRelationship, 'Principal Member'>)
      : 'Dependent';
    const cleanNatId = String(input.nationalId || '').trim();

    const suffix = String(
      user.medicalAid.dependents.length + 1,
    ).padStart(2, '0');
    user.medicalAid.dependents.push({
      id: `dep-${crypto.randomUUID().slice(0, 8)}`,
      fullName,
      relationship,
      memberSuffix: suffix,
      nationalIdMasked: cleanNatId
        ? maskTail(cleanNatId, 4)
        : `•••• ${randomDigits(4)}`,
      dateOfBirth: String(input.dateOfBirth || '').trim().slice(0, 20) || '1998-01-01',
    });

    this.pushAudit(
      user,
      'Medical Aid Member Added',
      `Registered ${fullName} (${relationship}, Suffix -${suffix}) under card ${user.medicalAid.membershipNumber}.`,
      'vault',
      'success',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  removeMedicalAidDependent(
    token: string,
    dependentId: string,
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    if (!user.medicalAid) {
      throw new BankingLedgerError(
        400,
        'No active medical aid subscription found.',
        'NO_MEDICAL_AID',
      );
    }
    const target = user.medicalAid.dependents.find((d) => d.id === dependentId);
    if (!target) {
      throw new BankingLedgerError(
        404,
        'Registered member not found on this card.',
        'MEMBER_NOT_FOUND',
      );
    }
    user.medicalAid.dependents = user.medicalAid.dependents.filter(
      (d) => d.id !== dependentId,
    );
    this.pushAudit(
      user,
      'Medical Aid Member Removed',
      `Removed ${target.fullName} from card ${user.medicalAid.membershipNumber}.`,
      'vault',
      'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  payMedicalAidPremium(
    token: string,
    input?: { method?: MedicalAidPaymentMethod },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    const method: MedicalAidPaymentMethod =
      input?.method === 'EcoCash' || input?.method === 'Bank Transfer'
        ? input.method
        : 'USD';
    const memberShare =
      sub.employmentStatus === 'employed'
        ? Math.round(
            sub.monthlyPremium *
              (1 - (sub.employerSharePercent ?? 50) / 100) *
              100,
          ) / 100
        : sub.monthlyPremium;

    sub.monthsPaid += 1;
    sub.status = 'active';
    sub.nextDueDate = new Date(
      Date.now() + 30 * 24 * 3600 * 1000,
    ).toISOString();
    sub.payments = sub.payments || [];
    sub.payments.unshift({
      id: `map-${crypto.randomUUID().slice(0, 8)}`,
      reference: `MAP-2026-${randomDigits(5)}`,
      amount: memberShare,
      currency: sub.currency,
      method,
      periodLabel: new Date(sub.nextDueDate).toLocaleString('en-US', {
        month: 'short',
        year: 'numeric',
      }),
      status: 'paid',
      paidAt: new Date().toISOString(),
    });
    this.pushAudit(
      user,
      'Medical Aid Premium Paid',
      `Paid ${formatMoney(memberShare, sub.currency)} via ${method} to ${sub.provider}`,
      'payment',
      'success',
    );
    this.pushNotification(
      user,
      'Medical Aid Premium Paid',
      `${formatMoney(memberShare, sub.currency)} (${method}) recorded for ${sub.provider}. Cover extended 30 days.`,
      'payment_sent',
      sub.membershipNumber,
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  fileMedicalAidClaim(
    token: string,
    input: {
      hospitalName: string;
      serviceType: MedicalAidClaim['serviceType'];
      treatmentDate?: string;
      billedAmount: number;
      receiptPhoto?: string;
      notes?: string;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    if (sub.status !== 'active') {
      throw new BankingLedgerError(
        400,
        'Medical aid subscription is suspended. Pay your monthly premium first.',
        'MEDICAL_AID_SUSPENDED',
      );
    }
    const billed = Math.max(1, Number(input.billedAmount) || 0);
    const coverageRate =
      sub.planTier === 'basic' ? 0.7 : sub.planTier === 'standard' ? 0.82 : 0.9;
    const benefitKey = mapServiceToBenefitKey(String(input.serviceType || ''));
    const benefits = sub.benefits || buildDefaultBenefits(sub.annualLimit, sub.planTier);
    const bucket = benefits[benefitKey];
    const bucketRemaining = Math.max(0, bucket.limit - bucket.used);
    const annualRemaining = Math.max(0, sub.annualLimit - sub.usedAmount);

    const rawCovered = Math.round(billed * coverageRate * 100) / 100;
    const covered = Math.min(
      rawCovered,
      Math.round(bucketRemaining * 100) / 100,
      Math.round(annualRemaining * 100) / 100,
    );
    const shortfall = Math.round((billed - covered) * 100) / 100;

    let receiptPhoto: string | undefined;
    if (typeof input.receiptPhoto === 'string' && input.receiptPhoto.trim()) {
      if (
        !SAFE_PHOTO_REGEX.test(input.receiptPhoto) ||
        input.receiptPhoto.length > 350_000
      ) {
        throw new BankingLedgerError(
          400,
          'Invalid receipt photo format or image is too large.',
          'INVALID_RECEIPT_PHOTO',
        );
      }
      receiptPhoto = input.receiptPhoto;
    }

    bucket.used = Number((bucket.used + covered).toFixed(2));
    sub.benefits = benefits;
    sub.usedAmount = Number((sub.usedAmount + covered).toFixed(2));

    const hospitalName = String(input.hospitalName || 'Avenues Clinic (Harare)')
      .trim()
      .slice(0, 80);
    const claim: MedicalAidClaim = {
      id: `clm-${crypto.randomUUID().slice(0, 8)}`,
      claimReference: `CLM-2026-${randomDigits(5)}`,
      providerName: hospitalName,
      serviceType: input.serviceType || 'Hospital Admission',
      treatmentDate:
        String(input.treatmentDate || '').trim().slice(0, 20) ||
        new Date().toISOString().slice(0, 10),
      billedAmount: billed,
      coveredAmount: covered,
      shortfallAmount: shortfall,
      currency: sub.currency,
      status: 'pending',
      hospitalName,
      receiptPhoto,
      createdAt: new Date().toISOString(),
      notes: String(input.notes || '').trim().slice(0, 140),
    };

    sub.claims.unshift(claim);
    this.pushAudit(
      user,
      'Medical Aid Claim Submitted',
      `Claim ${claim.claimReference} (${formatMoney(billed, sub.currency)}) at ${claim.hospitalName}: est. covered ${formatMoney(covered, sub.currency)}, shortfall ${formatMoney(shortfall, sub.currency)}`,
      'payment',
      'success',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateMedicalAidClaimStatus(
    token: string,
    claimId: string,
    status: MedicalAidClaimStatus,
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    const claim = sub.claims.find((c) => c.id === claimId);
    if (!claim) {
      throw new BankingLedgerError(404, 'Claim not found.', 'CLAIM_NOT_FOUND');
    }
    const valid: MedicalAidClaimStatus[] = ['pending', 'approved', 'rejected', 'paid'];
    if (!valid.includes(status)) {
      throw new BankingLedgerError(400, 'Invalid claim status.', 'INVALID_STATUS');
    }
    claim.status = status;
    this.pushAudit(
      user,
      'Claim Status Updated',
      `Claim ${claim.claimReference} marked as ${status.toUpperCase()}.`,
      'payment',
      status === 'rejected' ? 'warning' : 'success',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  createMedicalAidPreAuth(
    token: string,
    input: {
      procedureName?: string;
      doctorName?: string;
      hospitalName?: string;
      expectedDate?: string;
      estimatedCost?: number;
      notes?: string;
    },
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    const procedureName = String(input.procedureName || '').trim().slice(0, 100);
    const doctorName = String(input.doctorName || '').trim().slice(0, 80);
    if (!procedureName || !doctorName) {
      throw new BankingLedgerError(
        400,
        'Enter both the procedure name and doctor name.',
        'PREAUTH_FIELDS_REQUIRED',
      );
    }
    const preAuth: MedicalAidPreAuth = {
      id: `pa-${crypto.randomUUID().slice(0, 8)}`,
      authNumber: `PA-2026-${randomDigits(5)}`,
      procedureName,
      doctorName,
      hospitalName: String(input.hospitalName || 'Avenues Clinic (Harare)')
        .trim()
        .slice(0, 80),
      expectedDate:
        String(input.expectedDate || '').trim().slice(0, 20) ||
        new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      estimatedCost: Math.max(0, Number(input.estimatedCost) || 0),
      currency: sub.currency,
      status: 'pending',
      notes: String(input.notes || '').trim().slice(0, 160),
      createdAt: new Date().toISOString(),
    };
    sub.preAuths = sub.preAuths || [];
    sub.preAuths.unshift(preAuth);
    this.pushAudit(
      user,
      'Pre-Authorisation Requested',
      `${preAuth.authNumber}: ${procedureName} with ${doctorName}.`,
      'vault',
      'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  updateMedicalAidEmergency(
    token: string,
    input: Partial<MedicalAidEmergencyInfo>,
  ): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    const sub = this.ensureMedicalAidInitialized(user);
    const bloodGroup: BloodGroup = BLOOD_GROUPS.includes(input.bloodGroup as BloodGroup)
      ? (input.bloodGroup as BloodGroup)
      : sub.emergency?.bloodGroup || 'Unknown';
    sub.emergency = {
      nextOfKinName: String(input.nextOfKinName ?? sub.emergency?.nextOfKinName ?? '')
        .trim()
        .slice(0, 80),
      nextOfKinPhone: String(input.nextOfKinPhone ?? sub.emergency?.nextOfKinPhone ?? '')
        .trim()
        .slice(0, 32),
      bloodGroup,
      allergies: String(input.allergies ?? sub.emergency?.allergies ?? 'None recorded')
        .trim()
        .slice(0, 200),
    };
    this.pushAudit(
      user,
      'Emergency Profile Updated',
      `Updated blood group (${bloodGroup}), allergies, and next of kin details.`,
      'vault',
      'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }

  cancelMedicalAid(token: string): UserSessionPayload {
    const { session, user } = this.requireUnlockedVault(token);
    user.medicalAid = undefined;
    this.pushAudit(
      user,
      'Medical Aid Cancelled',
      'Cancelled active medical aid membership.',
      'vault',
      'info',
    );
    this.saveToDisk();
    return this.serializeUser(user, session.deviceId, true);
  }
}

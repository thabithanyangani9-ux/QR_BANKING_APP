import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { BankingLedgerError, BankingLedgerStore } from './server/ledger.ts';
import { verifyGoogleIdToken } from './server/googleAuth.ts';
import { getEffectiveLimits, isSupportedCurrency } from './src/currencies.ts';

const MAX_REMOTE_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_REDIRECTS = 4;

const ALLOWED_SIGN_IDS = [
  'HELLO',
  'WELCOME',
  'SIGN_IN',
  'VERIFY',
  'BALANCE',
  'MONEY',
  'SEND',
  'RECEIVE',
  'QR_CODE',
  'SCAN',
  'VAULT',
  'SAFE',
  'LOCK',
  'PIN',
  'FRAUD',
  'STOP',
  'WARNING',
  'HELP',
  'BANK',
  'CARD',
  'THANK_YOU',
  'YES',
  'NO',
  'QUESTION',
];

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv', 'mkv']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'opus']);

function isPrivateOrDisallowedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && parts[2] === 100) return true;
    if (a === 203 && b === 0 && parts[2] === 113) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true; // link-local
    }
    if (lower.startsWith('ff')) return true; // multicast
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrDisallowedIp(mapped);
      }
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafePublicHttpsUrl(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BankingLedgerError(400, 'Invalid HTTPS URL format.', 'INVALID_URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new BankingLedgerError(400, 'URL must use secure https:// protocol.', 'INSECURE_URL');
  }
  if (parsed.username || parsed.password) {
    throw new BankingLedgerError(400, 'Embedded credentials in URLs are disallowed.', 'DISALLOWED_URL');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new BankingLedgerError(400, 'Localhost and internal domains are disallowed.', 'DISALLOWED_HOST');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrDisallowedIp(hostname)) {
      throw new BankingLedgerError(400, 'Private or internal IP addresses are disallowed.', 'DISALLOWED_IP');
    }
  } else {
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records.length) {
        throw new BankingLedgerError(400, 'Hostname did not resolve to any IP address.', 'DNS_FAILED');
      }
      for (const rec of records) {
        if (isPrivateOrDisallowedIp(rec.address)) {
          throw new BankingLedgerError(400, 'Domain resolves to a private or disallowed IP address.', 'DISALLOWED_IP');
        }
      }
    } catch (err) {
      if (err instanceof BankingLedgerError) throw err;
      throw new BankingLedgerError(400, 'Unable to resolve hostname DNS.', 'DNS_FAILED');
    }
  }
  return parsed.toString();
}

function classifyRemoteMedia(contentType: string, urlPath: string): { kind: 'video' | 'song' | 'pdf'; ext: string } {
  const mime = contentType.toLowerCase().split(';')[0].trim();
  const pathExt = (urlPath.split('/').pop() || '').split('.').pop()?.toLowerCase() || '';

  if (mime === 'application/pdf' || pathExt === 'pdf') {
    return { kind: 'pdf', ext: 'pdf' };
  }
  if (mime.startsWith('audio/') || AUDIO_EXTS.has(pathExt)) {
    return { kind: 'song', ext: AUDIO_EXTS.has(pathExt) ? pathExt : 'mp3' };
  }
  if (mime.startsWith('video/') || VIDEO_EXTS.has(pathExt)) {
    return { kind: 'video', ext: VIDEO_EXTS.has(pathExt) ? pathExt : 'mp4' };
  }
  throw new BankingLedgerError(
    415,
    'Only direct HTTPS links to videos, audio tracks, or PDF documents are supported.',
    'UNSUPPORTED_MEDIA_TYPE',
  );
}

function safeDownloadFilename(urlStr: string, fallbackExt: string): string {
  try {
    const parsed = new URL(urlStr);
    const rawName = decodeURIComponent(parsed.pathname.split('/').pop() || '').trim();
    const sanitized = rawName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80);
    if (sanitized && sanitized.includes('.')) {
      return sanitized;
    }
    return `vault_media_${Date.now()}.${fallbackExt}`;
  } catch {
    return `vault_media_${Date.now()}.${fallbackExt}`;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

const ledger = new BankingLedgerStore();
const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  sn: 'Shona',
  nd: 'Ndebele',
  xh: 'Xhosa',
  sw: 'Swahili',
  fr: 'French',
  pt: 'Portuguese',
  zu: 'Zulu',
};

function getBearerToken(req: express.Request): string {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    throw new BankingLedgerError(401, 'Authentication required. Please sign in.', 'UNAUTHORIZED');
  }
  return auth.slice(7).trim();
}

function handleError(res: express.Response, err: unknown) {
  if (err instanceof BankingLedgerError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  console.error('[Server Error]', err);
  res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  });

  app.post('/api/auth/google/verify', async (req, res) => {
    try {
      const { idToken, purpose } = req.body || {};
      if (!idToken) {
        res.status(400).json({ error: 'Google ID token required.' });
        return;
      }
      const verified = await verifyGoogleIdToken(idToken);
      const validPurpose =
        purpose === 'register' || purpose === 'recover' ? purpose : 'signin';
      const result = ledger.createVerifiedGoogleTicket(
        {
          email: verified.email,
          displayName: verified.displayName,
          photoUrl: verified.photoUrl,
        },
        validPurpose,
      );
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/auth/register', (req, res) => {
    try {
      const result = ledger.register(req.body || {});
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { idToken, credential, mode, deviceName } = req.body || {};
      const verified = await verifyGoogleIdToken(idToken);
      const result = ledger.login({
        email: verified.email,
        credential: String(credential || ''),
        mode: mode === 'password' ? 'password' : 'pin',
        deviceName: deviceName ? String(deviceName) : undefined,
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/recover', (req, res) => {
    try {
      const result = ledger.recoverVault(req.body || {});
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    try {
      ledger.logout(getBearerToken(req));
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/me', (req, res) => {
    try {
      const user = ledger.getMe(getBearerToken(req));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/lock', (req, res) => {
    try {
      const user = ledger.lockVault(getBearerToken(req), Boolean(req.body?.emergency));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/unlock', (req, res) => {
    try {
      const mode = req.body?.mode === 'password' ? 'password' : 'pin';
      const user = ledger.unlockVault(
        getBearerToken(req),
        String(req.body?.credential || ''),
        mode,
      );
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/vault/settings', (req, res) => {
    try {
      const user = ledger.updateSettings(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/devices/:id/revoke', (req, res) => {
    try {
      const user = ledger.revokeDevice(getBearerToken(req), req.params.id);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/sentinel/connect', (req, res) => {
    try {
      const result = ledger.connectSentinelWithRecoveryCode(getBearerToken(req), {
        recoveryCode: req.body?.recoveryCode,
        sentinelLabel: req.body?.sentinelLabel,
        sentinelAccountId: req.body?.sentinelAccountId,
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/sentinel/sync', async (req, res) => {
    try {
      const token = getBearerToken(req);
      const snapshotPayload = ledger.buildSentinelSnapshot(token);
      let webhookSynced = false;
      let webhookNote =
        'Signed snapshot created locally. Set HM_SENTINEL_WEBHOOK_URL in Secrets for automatic external push.';

      const webhookUrlRaw = process.env.HM_SENTINEL_WEBHOOK_URL?.trim() || '';
      if (webhookUrlRaw) {
        try {
          const safeUrl = await assertSafePublicHttpsUrl(webhookUrlRaw);
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-HM-Banking-App': 'HM QR Banking',
            'X-HM-Signature': snapshotPayload.signature,
          };
          if (process.env.HM_SENTINEL_API_KEY?.trim()) {
            headers.Authorization = `Bearer ${process.env.HM_SENTINEL_API_KEY.trim()}`;
          }
          const resp = await fetch(safeUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(snapshotPayload),
            redirect: 'error',
          });
          if (resp.ok) {
            webhookSynced = true;
            webhookNote =
              'Signed security snapshot successfully pushed to HM Sentinel webhook.';
          } else {
            webhookNote = `HM Sentinel webhook returned status ${resp.status}. Snapshot stored locally.`;
          }
        } catch (webhookErr) {
          webhookNote = `Webhook push failed: ${webhookErr instanceof Error ? webhookErr.message : 'network error'}. Snapshot stored locally.`;
        }
      }

      const user = ledger.markSentinelSynced(token, webhookSynced);
      res.json({
        user,
        snapshot: snapshotPayload.snapshot,
        webhookSynced,
        webhookNote,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/vault/sentinel', (req, res) => {
    try {
      const user = ledger.disconnectSentinel(getBearerToken(req));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/recovery-code/rotate', (req, res) => {
    try {
      const result = ledger.rotateRecoveryCode(getBearerToken(req), {
        currentPin: req.body?.currentPin,
        currentRecoveryCode: req.body?.currentRecoveryCode,
        keepSentinelLink: Boolean(req.body?.keepSentinelLink),
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/sentinel/verify-link', (req, res) => {
    try {
      const result = ledger.verifySentinelInbound({
        email: req.body?.email,
        recoveryCode: req.body?.recoveryCode,
        sentinelToken: req.body?.sentinelToken,
        sentinelLabel: req.body?.sentinelLabel,
        sentinelAccountId: req.body?.sentinelAccountId,
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/directory', (_req, res) => {
    try {
      const recipients = ledger.getDirectory();
      res.json({ recipients });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/qr/resolve', (req, res) => {
    try {
      const preview = ledger.resolveQr(getBearerToken(req), req.body?.payload);
      res.json({ preview });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/qr/block', (req, res) => {
    try {
      const user = ledger.blockQr(
        getBearerToken(req),
        req.body?.reference,
        req.body?.label,
        req.body?.reason,
      );
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/qr/block/:reference', (req, res) => {
    try {
      const user = ledger.unblockQr(getBearerToken(req), req.params.reference);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/qr/generate', (req, res) => {
    try {
      const result = ledger.generateQr(getBearerToken(req), req.body || {});
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/cards', (req, res) => {
    try {
      const result = ledger.createCard(getBearerToken(req), req.body || {});
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/cards/:id', (req, res) => {
    try {
      const user = ledger.deleteCard(getBearerToken(req), req.params.id);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/cards/access/request', (req, res) => {
    try {
      const result = ledger.requestCardAccess(getBearerToken(req), {
        qrPayload: req.body?.qrPayload,
        scopes: req.body?.scopes,
        reason: req.body?.reason,
      });
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/cards/access/:id/respond', (req, res) => {
    try {
      const action =
        req.body?.action === 'approve'
          ? 'approve'
          : req.body?.action === 'deny'
            ? 'deny'
            : 'revoke';
      const user = ledger.respondToCardAccess(getBearerToken(req), req.params.id, {
        action,
        approvedScopes: req.body?.approvedScopes,
        durationHours: req.body?.durationHours,
      });
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/cards/access/:id/details', (req, res) => {
    try {
      const details = ledger.getCardAccessDetails(getBearerToken(req), req.params.id);
      res.json({ details });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/cards/:cardId/owner-preview', (req, res) => {
    try {
      const details = ledger.getOwnerCardAccessDetails(getBearerToken(req), req.params.cardId);
      res.json({ details });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/payments/send', (req, res) => {
    try {
      const verificationMethod =
        req.body?.verificationMethod === 'Biometric' ? 'Biometric' : 'PIN';
      const result = ledger.sendPayment(getBearerToken(req), {
        qrPayload: req.body?.qrPayload,
        fromAccountId: req.body?.fromAccountId,
        amount: Number(req.body?.amount),
        currency: req.body?.currency,
        note: req.body?.note,
        verificationMethod,
        pin: req.body?.pin,
        idempotencyKey: req.body?.idempotencyKey,
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/payment-methods', (req, res) => {
    try {
      const user = ledger.addPaymentMethod(getBearerToken(req), req.body || {});
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/payment-methods/:id', (req, res) => {
    try {
      const user = ledger.deletePaymentMethod(getBearerToken(req), req.params.id);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/payment-methods/:id/default', (req, res) => {
    try {
      const user = ledger.setDefaultPaymentMethod(getBearerToken(req), req.params.id);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/scans/:id/respond', (req, res) => {
    try {
      const action =
        req.body?.action === 'block'
          ? 'block'
          : req.body?.action === 'save_chat'
            ? 'save_chat'
            : 'ignore';
      const result = ledger.respondToQrScan(getBearerToken(req), req.params.id, action);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/chats/from-qr', (req, res) => {
    try {
      const result = ledger.startVaultChatFromQr(getBearerToken(req), req.body?.qrPayload);
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/chats/:chatId/messages', (req, res) => {
    try {
      const user = ledger.sendChatMessage(
        getBearerToken(req),
        req.params.chatId,
        req.body?.text,
      );
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/vault/chats/:chatId/block', (req, res) => {
    try {
      const user = ledger.blockChatParticipant(getBearerToken(req), req.params.chatId);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/profile', (req, res) => {
    try {
      const user = ledger.saveMerchantProfile(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/credentials', (req, res) => {
    try {
      const user = ledger.saveMerchantCredentials(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/requests', (req, res) => {
    try {
      const result = ledger.createMerchantPaymentRequest(getBearerToken(req), req.body || {});
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/requests/:id/authorize', (req, res) => {
    try {
      const verificationMethod =
        req.body?.verificationMethod === 'Biometric' ? 'Biometric' : 'PIN';
      const result = ledger.authorizeMerchantPaymentRequest(
        getBearerToken(req),
        req.params.id,
        {
          verificationMethod,
          pin: req.body?.pin,
        },
      );
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/requests/:id/verify', (req, res) => {
    try {
      const result = ledger.verifyMerchantPaymentRequest(getBearerToken(req), req.params.id);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/merchant/live-access', (req, res) => {
    try {
      const user = ledger.requestMerchantLiveAccess(getBearerToken(req));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/notifications/read', (req, res) => {
    try {
      const user = ledger.markNotificationsRead(getBearerToken(req));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/accounts', (req, res) => {
    try {
      const user = ledger.createAccount(getBearerToken(req), req.body || {});
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/join', (req, res) => {
    try {
      const user = ledger.joinMedicalAid(getBearerToken(req), req.body || {});
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/pay-monthly', (req, res) => {
    try {
      const user = ledger.payMedicalAidPremium(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/claim', (req, res) => {
    try {
      const user = ledger.fileMedicalAidClaim(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/medical-aid/claims/:id/status', (req, res) => {
    try {
      const user = ledger.updateMedicalAidClaimStatus(
        getBearerToken(req),
        req.params.id,
        req.body?.status,
      );
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/cancel', (req, res) => {
    try {
      const user = ledger.cancelMedicalAid(getBearerToken(req));
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/medical-aid/details', (req, res) => {
    try {
      const user = ledger.updateMedicalAidDetails(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/medical-aid/profile', (req, res) => {
    try {
      const user = ledger.updateMedicalAidProfile(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/dependents', (req, res) => {
    try {
      const user = ledger.addMedicalAidDependent(getBearerToken(req), req.body || {});
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/medical-aid/dependents/:id', (req, res) => {
    try {
      const user = ledger.removeMedicalAidDependent(getBearerToken(req), req.params.id);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/medical-aid/pre-auth', (req, res) => {
    try {
      const user = ledger.createMedicalAidPreAuth(getBearerToken(req), req.body || {});
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/medical-aid/emergency', (req, res) => {
    try {
      const user = ledger.updateMedicalAidEmergency(getBearerToken(req), req.body || {});
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/profile/photo', (req, res) => {
    try {
      const user = ledger.updateProfilePhoto(
        getBearerToken(req),
        req.body?.profilePhoto ?? null,
      );
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  // SSRF-safe streaming proxy for encrypted browser-side Vault Media Locker
  app.post('/api/vault/media/fetch', async (req, res) => {
    try {
      ledger.getMe(getBearerToken(req));
      let currentUrl = await assertSafePublicHttpsUrl(String(req.body?.url || '').trim());
      let response: Response | null = null;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const resp = await fetch(currentUrl, {
          headers: { 'User-Agent': 'HM-QR-Banking-Vault-Downloader/1.0' },
          redirect: 'manual',
        });
        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          if (!location || hop === MAX_REDIRECTS) {
            throw new BankingLedgerError(400, 'Too many redirects or invalid redirect URL.', 'REDIRECT_LIMIT');
          }
          const nextUrl = new URL(location, currentUrl).toString();
          currentUrl = await assertSafePublicHttpsUrl(nextUrl);
          continue;
        }
        response = resp;
        break;
      }

      if (!response || !response.ok) {
        throw new BankingLedgerError(
          400,
          `Failed to fetch remote media (HTTP status ${response?.status ?? 'unknown'}).`,
          'FETCH_FAILED',
        );
      }

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader && parseInt(contentLengthHeader, 10) > MAX_REMOTE_MEDIA_BYTES) {
        throw new BankingLedgerError(400, 'Remote media exceeds the 40 MB size limit.', 'FILE_TOO_LARGE');
      }

      const parsedUrl = new URL(currentUrl);
      const { kind, ext } = classifyRemoteMedia(contentType, parsedUrl.pathname);
      const filename = safeDownloadFilename(currentUrl, ext);

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const reader = response.body?.getReader();
      if (!reader) {
        throw new BankingLedgerError(502, 'Remote server returned an empty stream.', 'EMPTY_STREAM');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_REMOTE_MEDIA_BYTES) {
            await reader.cancel().catch(() => undefined);
            throw new BankingLedgerError(400, 'Remote media exceeds the 40 MB size limit.', 'FILE_TOO_LARGE');
          }
          chunks.push(Buffer.from(value));
        }
      }

      const buffer = Buffer.concat(chunks);
      res.setHeader('Content-Type', contentType.split(';')[0].trim() || 'application/octet-stream');
      res.setHeader('Content-Length', String(buffer.byteLength));
      res.setHeader('X-Media-Kind', kind);
      res.setHeader('X-Media-Filename', encodeURIComponent(filename));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      handleError(res, err);
    }
  });

  // Harmzy Sign Language Gloss translator via Gemini Interactions API
  app.post('/api/harmzy/sign-gloss', async (req, res) => {
    try {
      ledger.getMe(getBearerToken(req));
      const text = String(req.body?.text || '').trim().slice(0, 500);
      const signLanguageRaw = String(req.body?.signLanguage || 'ZSL').toUpperCase();
      const signLanguage = ['ZSL', 'SASL', 'ASL', 'BSL'].includes(signLanguageRaw)
        ? signLanguageRaw
        : 'ZSL';
      if (!text) {
        res.status(400).json({ error: 'Text to translate is required.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Sign Language translation requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `You are an expert Deaf accessibility interpreter for ${signLanguage} inside HM QR Banking.
Translate the user's message into a short sequence (2 to 7 steps) using ONLY these allowed signId values:
${ALLOWED_SIGN_IDS.join(', ')}.
Return strict JSON with keys: glossLine (string), grammarNote (string), steps (array of { signId, gloss, meaning, facialCue }).`,
        input: text,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              glossLine: { type: 'string' },
              grammarNote: { type: 'string' },
              steps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    signId: { type: 'string', enum: ALLOWED_SIGN_IDS },
                    gloss: { type: 'string' },
                    meaning: { type: 'string' },
                    facialCue: { type: 'string' },
                  },
                  required: ['signId', 'gloss', 'meaning', 'facialCue'],
                },
              },
            },
            required: ['glossLine', 'grammarNote', 'steps'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const translation = JSON.parse(rawText);
      res.json({ signLanguage, translation });
    } catch (err) {
      handleError(res, err);
    }
  });

  // AI Fraud Protection — Full Account Audit endpoint
  app.post('/api/fraud/audit', async (req, res) => {
    try {
      const user = ledger.getMe(getBearerToken(req));
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'AI Fraud Audit requires a configured Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `You are the AI Fraud Protection security auditor for HM QR Banking (created by Harmony Mugadza and Denford Mugadza).
Evaluate the user's real account security posture, blocked QRs, pending incoming scans, and recent transactions.
Never invent balances or transactions. Return strict JSON matching:
- safetyScore: integer 0-100
- riskStatus: "Protected" | "Attention Needed" | "Action Required"
- summary: concise 1-2 sentence executive summary
- findings: array of { severity: "Low" | "Medium" | "High", title, detail, action }
- recommendations: array of short actionable tips`,
        input: JSON.stringify({
          vaultLocked: user.vaultLocked,
          emergencyLocked: user.emergencyLocked,
          biometricEnabled: user.biometricEnabled,
          hasPaymentMethod: user.hasPaymentMethod,
          paymentMethodsCount: user.paymentMethods.length,
          blockedQrsCount: user.blockedQrs.length,
          pendingScansCount: user.pendingQrScans.filter((s) => s.status === 'pending').length,
          trustedDevicesCount: user.trustedDevices.length,
          sentinelConnected: Boolean(user.sentinelConnection?.connected),
          medicalAidActive: Boolean(user.medicalAid?.status === 'active'),
          flaggedTransactions: user.transactions
            .filter((t) => t.riskLevel !== 'Low' || t.status !== 'completed')
            .slice(0, 8)
            .map((t) => ({
              reference: t.reference,
              amount: t.amount,
              currency: t.currency,
              status: t.status,
              riskLevel: t.riskLevel,
              note: t.note,
            })),
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              safetyScore: { type: 'integer' },
              riskStatus: {
                type: 'string',
                enum: ['Protected', 'Attention Needed', 'Action Required'],
              },
              summary: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    severity: { type: 'string', enum: ['Low', 'Medium', 'High'] },
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    action: { type: 'string' },
                  },
                  required: ['severity', 'title', 'detail', 'action'],
                },
              },
              recommendations: { type: 'array', items: { type: 'string' } },
            },
            required: ['safetyScore', 'riskStatus', 'summary', 'findings', 'recommendations'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText);
      res.json({
        report: {
          ...parsed,
          checkedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // AI Fraud Protection — Pre-payment real-time screening
  app.post('/api/fraud/analyze-payment', async (req, res) => {
    try {
      const user = ledger.getMe(getBearerToken(req));
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'AI Fraud Protection requires a configured Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const receiverName = String(req.body?.receiverName || 'Unknown Recipient').slice(0, 100);
      const receiverHandle = String(req.body?.receiverHandle || '').slice(0, 80);
      const receiverAccountType = String(req.body?.receiverAccountType || 'personal').slice(0, 30);
      const qrType = String(req.body?.qrType || 'payment').slice(0, 30);
      const currency = isSupportedCurrency(req.body?.currency) ? req.body.currency : 'USD';
      const amount = Number(req.body?.amount || 0);
      const note = String(req.body?.note || '').slice(0, 120);
      const qrRiskLevel = String(req.body?.riskLevel || 'Low').slice(0, 20);
      const riskWarning = String(req.body?.riskWarning || '').slice(0, 200);
      const blocked = Boolean(req.body?.blocked);
      const expired = Boolean(req.body?.expired);

      const { perTransaction: perTxLimit, daily: dailyLimit } = getEffectiveLimits(
        currency,
        user.limits,
      );

      const recentSameCounterparty = user.transactions.filter(
        (t) =>
          t.direction === 'sent' &&
          t.counterpartyName.toLowerCase() === receiverName.toLowerCase() &&
          t.currency === currency,
      );
      const recent24hSent = user.transactions
        .filter(
          (t) =>
            t.direction === 'sent' &&
            t.currency === currency &&
            t.status === 'completed' &&
            Date.now() - new Date(t.createdAt).getTime() < 86_400_000,
        )
        .reduce((s, t) => s + t.amount, 0);

      const languageName = LANGUAGE_LABELS[user.language] || 'English';

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `You are the AI Fraud Protection engine for HM QR Banking (created by Harmony Mugadza and Denford Mugadza).
Evaluate this candidate outgoing QR payment strictly from the factual signals provided. Never invent balances or history. Never ask for PINs or passwords.
Write headline, reasons, and recommendation concisely in ${languageName}.
Return strict JSON matching the schema:
- riskScore: integer 0-100 (0 = safe, 100 = severe fraud risk)
- riskLevel: "Low" | "Medium" | "Elevated" | "Critical"
- verdict: "ALLOW" | "CAUTION" | "HOLD"
- Flag scam notes (prizes, advance/unlock fees, crypto doubling, urgent gift cards, impersonation), blocked/expired QRs, limit breaches, first-time high-value transfers, or repeated rapid payments.`,
        input: JSON.stringify({
          candidatePayment: {
            receiverName,
            receiverHandle,
            receiverAccountType,
            qrType,
            currency,
            amount,
            note,
            qrRiskLevel,
            riskWarning,
            blocked,
            expired,
          },
          accountContext: {
            perTransactionLimit: perTxLimit,
            dailyLimit,
            sentLast24Hours: recent24hSent,
            priorPaymentsToRecipient: recentSameCounterparty.length,
            totalCompletedTransactions: user.transactions.filter((t) => t.status === 'completed').length,
            blockedQrCount: user.blockedQrs.length,
            vaultLocked: user.vaultLocked,
            emergencyLocked: user.emergencyLocked,
          },
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              riskScore: { type: 'integer' },
              riskLevel: { type: 'string', enum: ['Low', 'Medium', 'Elevated', 'Critical'] },
              verdict: { type: 'string', enum: ['ALLOW', 'CAUTION', 'HOLD'] },
              headline: { type: 'string' },
              reasons: { type: 'array', items: { type: 'string' } },
              recommendation: { type: 'string' },
            },
            required: ['riskScore', 'riskLevel', 'verdict', 'headline', 'reasons', 'recommendation'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson);
      res.json({ assessment: parsed });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Harmzy AI Assistant API
  app.post('/api/harmzy/chat', async (req, res) => {
    try {
      const user = ledger.getMe(getBearerToken(req));
      const message = String(req.body?.message || '').trim().slice(0, 1000);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Harmzy AI requires a configured Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const languageName = LANGUAGE_LABELS[user.language] || 'English';
      const balancesSummary = user.accounts
        .map((a) => `${a.label} (${a.accountType}): ${a.currency} ${a.balance.toFixed(2)}`)
        .join('; ');

      const completedTx = user.transactions.filter((t) => t.status === 'completed');
      const sentUsd = completedTx
        .filter((t) => t.direction === 'sent' && t.currency === 'USD')
        .reduce((sum, t) => sum + t.amount, 0);
      const recvUsd = completedTx
        .filter((t) => t.direction === 'received' && t.currency === 'USD')
        .reduce((sum, t) => sum + t.amount, 0);
      const sentZwg = completedTx
        .filter((t) => t.direction === 'sent' && t.currency === 'ZWG')
        .reduce((sum, t) => sum + t.amount, 0);
      const recvZwg = completedTx
        .filter((t) => t.direction === 'received' && t.currency === 'ZWG')
        .reduce((sum, t) => sum + t.amount, 0);

      const flaggedTxs = user.transactions.filter(
        (t) => t.riskLevel !== 'Low' || t.status !== 'completed',
      );
      const pendingScans = user.pendingQrScans.filter((s) => s.status === 'pending');
      const pendingMerchantReqs = user.merchantPaymentRequests.filter(
        (r) => r.status === 'pending' || r.status === 'authorized' || r.status === 'failed',
      );

      const recentTxSummary = user.transactions
        .slice(0, 10)
        .map(
          (t) =>
            `${t.reference}: ${t.direction === 'sent' ? 'Sent' : 'Received'} ${t.currency} ${t.amount.toFixed(2)} (fee ${t.fee.toFixed(2)}) with ${t.counterpartyName}, status=${t.status}${t.failureReason ? ` (${t.failureReason})` : ''}, risk=${t.riskLevel}, qrType=${t.qrType}`,
        )
        .join('; ');

      const merchantReqSummary = pendingMerchantReqs
        .slice(0, 6)
        .map(
          (r) =>
            `${r.reference}: ${r.currency} ${r.amount.toFixed(2)} status=${r.status} mode=${r.mode} provider=${r.providerName}`,
        )
        .join('; ');

      const history = Array.isArray(req.body?.history)
        ? req.body.history
            .slice(-6)
            .map((h: { role?: string; text?: string }) =>
              `${h?.role === 'assistant' ? 'Harmzy' : 'Customer'}: ${String(h?.text || '').slice(0, 500)}`,
            )
            .join('\n')
        : '';

      const medicalAidSummary = user.medicalAid
        ? `${user.medicalAid.provider} (${user.medicalAid.planName}, type=${user.medicalAid.medicalAidType || 'Individual'}, employment=${user.medicalAid.employmentStatus || 'self_employed'}${user.medicalAid.companyName ? `, company=${user.medicalAid.companyName}, employerShare=${user.medicalAid.employerSharePercent ?? 50}%` : ''}), status=${user.medicalAid.status}, premium=${user.medicalAid.currency} ${user.medicalAid.monthlyPremium}/mo, used=${user.medicalAid.usedAmount}/${user.medicalAid.annualLimit}, registeredMembers=${user.medicalAid.dependents.length + 1} (Principal: ${user.fullName}${user.medicalAid.dependents.length ? `; ${user.medicalAid.dependents.map((d) => `${d.fullName} [${d.relationship}]`).join(', ')}` : ''})`
        : 'Not enrolled yet';

      const systemInstruction = `You are Harmzy AI, the multilingual voice-enabled banking assistant and customer support specialist inside HM QR Banking (created by Harmony Mugadza and Denford Mugadza).
If anyone asks who your creator is, who made you, or who created HM QR Banking / Harmzy AI, always answer clearly that the creators are Harmony Mugadza and Denford Mugadza.
Always reply clearly, concisely, and warmly in ${languageName}.
Never ask for, invent, or echo PINs, passwords, recovery phrases, Integration Keys, or full bank/card/ID numbers.
Do not invent transactions, balances, or claim independent verification of third-party bank endorsements or regulatory approvals.
Scanning a QR code or speaking a voice command NEVER automatically moves money; customers always confirm payments with their Vault PIN or biometric check.

Your core capabilities:
1. Explain transactions clearly (reference, fee, counterparty, direction, status, failure reason, QR type).
2. Spending analysis (real USD, ZWG, ZAR, GBP, EUR, BWP, ZMW, MWK inflows/outflows strictly from the ledger context).
3. Monthly budget recommendations tailored to real balances.
4. Suspicious transaction alerts & AI Fraud Protection.
5. Financial education & Zimbabwe Medical Aid guidance (CIMAS, First Mutual Health, PSMAS, Fidelity, NASH, waiting periods, shortfalls).
6. Customer support for Bank Details (including Google Pay), Vault Lock/Recovery, HM Sentinel, Vault Chats, Bank Cards, and Merchant Setup.

Keep responses crisp (2–6 short sentences or bullet points) so they also sound natural when read aloud.

Current customer context:
- Customer name: ${user.fullName}
- Primary account type: ${user.primaryAccountType}
- Vault status: ${user.emergencyLocked ? 'Emergency Locked' : user.vaultLocked ? 'Locked' : 'Unlocked'}
- Real payment method saved: ${user.hasPaymentMethod ? `Yes (${user.paymentMethods.length})` : 'No (required before transacting)'}
- Medical Aid: ${medicalAidSummary}
- Merchant integration configured: ${user.merchantIntegration ? `${user.merchantIntegration.businessName} (${user.merchantIntegration.mode.toUpperCase()}, credentials=${user.merchantIntegration.credentialsConfigured ? 'sealed' : 'missing'}, liveAccess=${user.merchantIntegration.liveAccessStatus})` : 'No'}
- Biometrics enabled: ${user.biometricEnabled ? 'Yes' : 'No'}
- Accounts: ${balancesSummary}
- Completed cashflow totals: USD received ${recvUsd.toFixed(2)}, USD sent ${sentUsd.toFixed(2)}; ZWG received ${recvZwg.toFixed(2)}, ZWG sent ${sentZwg.toFixed(2)}
- Supported currencies: USD, ZWG, ZAR (South African Rand), GBP, EUR, BWP, ZMW, MWK
- Daily limits: USD ${user.limits.dailyUSD}, ZWG ${user.limits.dailyZWG}
- Suspicious / failed transaction alerts count: ${flaggedTxs.length}
- Blocked QR codes count: ${user.blockedQrs.length}
- Pending incoming QR scan alerts: ${pendingScans.length}
- Pending / authorized / failed merchant QR requests: ${merchantReqSummary || 'None'}
- Recent transactions: ${recentTxSummary || 'None yet'}`;

      const inputPrompt = history
        ? `Recent conversation:\n${history}\n\nCustomer: ${message}`
        : message;

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: inputPrompt,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Harmzy AI returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      if (err instanceof BankingLedgerError) {
        handleError(res, err);
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to reach Harmzy AI.';
      console.error('[Harmzy AI Error]', err);
      res.status(502).json({
        error:
          message.includes('API key') || message.includes('401') || message.includes('403')
            ? 'Harmzy AI could not authenticate. Check your GEMINI_API_KEY in Settings > Secrets.'
            : 'Harmzy AI is temporarily unavailable. Please try again in a moment.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const distAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(distAssets)) {
      app.use('/src/assets', express.static(distAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QR Banking server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QR Banking server:', err);
  process.exit(1);
});

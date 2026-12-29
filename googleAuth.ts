import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { BankingLedgerError } from './ledger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
}

export interface VerifiedGoogleIdentity {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
}

const SAFE_GOOGLE_PHOTO_REGEX = /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com\/[^\s"'<>]+$/i;

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.resolve(__dirname, '../firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
  if (!parsed.apiKey || !parsed.projectId) {
    throw new Error('Missing Firebase configuration in firebase-applet-config.json.');
  }
  return { apiKey: parsed.apiKey, projectId: parsed.projectId };
}

let cachedConfig: FirebaseClientConfig | null = null;

function getFirebaseConfig(): FirebaseClientConfig {
  if (!cachedConfig) {
    cachedConfig = loadFirebaseConfig();
  }
  return cachedConfig;
}

export async function verifyGoogleIdToken(idToken: unknown): Promise<VerifiedGoogleIdentity> {
  const token = String(idToken || '').trim();
  if (!token || token.length < 40) {
    throw new BankingLedgerError(
      401,
      'Please sign in with Google to verify your account.',
      'GOOGLE_TOKEN_MISSING',
    );
  }

  const { apiKey } = getFirebaseConfig();
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });
  } catch {
    throw new BankingLedgerError(
      502,
      'Could not reach Google authentication servers. Please try again.',
      'GOOGLE_VERIFY_UNREACHABLE',
    );
  }

  if (!response.ok) {
    throw new BankingLedgerError(
      401,
      'Your Google sign-in session could not be verified or has expired. Please sign in again.',
      'GOOGLE_TOKEN_INVALID',
    );
  }

  const data = (await response.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      displayName?: string;
      photoUrl?: string;
    }>;
  };

  const user = data.users?.[0];
  if (!user?.localId || !user.email) {
    throw new BankingLedgerError(
      401,
      'No verified Google account was returned.',
      'GOOGLE_USER_MISSING',
    );
  }

  if (!user.emailVerified) {
    throw new BankingLedgerError(
      403,
      'Your Google email address must be verified before creating a banking vault.',
      'GOOGLE_EMAIL_UNVERIFIED',
    );
  }

  const photoUrl =
    user.photoUrl && SAFE_GOOGLE_PHOTO_REGEX.test(user.photoUrl)
      ? user.photoUrl
      : undefined;

  return {
    uid: user.localId,
    email: user.email.trim().toLowerCase(),
    displayName: String(user.displayName || user.email.split('@')[0] || 'Customer')
      .trim()
      .slice(0, 64),
    photoUrl,
  };
}

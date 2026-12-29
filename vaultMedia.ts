export type VaultMediaKind = 'song' | 'video' | 'pdf';

export interface VaultMediaItem {
  id: string;
  userId: string;
  kind: VaultMediaKind;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sourceUrl?: string;
  createdAt: string;
}

interface StoredEncryptedMedia extends VaultMediaItem {
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
}

interface StoredKeyRecord {
  userId: string;
  key: CryptoKey;
}

const DB_NAME = 'hm_qr_banking_vault_media_v1';
const DB_VERSION = 1;
const STORE_KEYS = 'keys';
const STORE_ITEMS = 'items';

export const MAX_LOCAL_MEDIA_BYTES = 100 * 1024 * 1024; // 100 MB per file

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: 'userId' });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const store = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        store.createIndex('by_user', 'userId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open Vault media storage.'));
  });
}

async function getOrCreateUserKey(db: IDBDatabase, userId: string): Promise<CryptoKey> {
  const existing = await new Promise<StoredKeyRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readonly');
    const req = tx.objectStore(STORE_KEYS).get(userId);
    req.onsuccess = () => resolve(req.result as StoredKeyRecord | undefined);
    req.onerror = () => reject(req.error || new Error('Failed to load Vault encryption key.'));
  });
  if (existing?.key) return existing.key;

  const newKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readwrite');
    tx.objectStore(STORE_KEYS).put({ userId, key: newKey });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store Vault encryption key.'));
  });
  return newKey;
}

export function detectMediaKind(filename: string, mimeType: string): VaultMediaKind | null {
  const mime = (mimeType || '').toLowerCase();
  const ext = (filename.split('.').pop() || '').toLowerCase();

  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'opus'].includes(ext)) {
    return 'song';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'].includes(ext)) {
    return 'video';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  return null;
}

export function normalizeMimeType(filename: string, mimeType: string, kind: VaultMediaKind): string {
  const clean = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean && clean !== 'application/octet-stream') return clean;
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (kind === 'pdf') return 'application/pdf';
  if (kind === 'song') {
    if (ext === 'wav') return 'audio/wav';
    if (ext === 'm4a') return 'audio/mp4';
    if (ext === 'ogg' || ext === 'opus') return 'audio/ogg';
    if (ext === 'flac') return 'audio/flac';
    if (ext === 'aac') return 'audio/aac';
    return 'audio/mpeg';
  }
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'ogv') return 'video/ogg';
  return 'video/mp4';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export async function listVaultMedia(userId: string): Promise<VaultMediaItem[]> {
  const db = await openMediaDb();
  try {
    const records = await new Promise<StoredEncryptedMedia[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const idx = tx.objectStore(STORE_ITEMS).index('by_user');
      const req = idx.getAll(userId);
      req.onsuccess = () => resolve((req.result || []) as StoredEncryptedMedia[]);
      req.onerror = () => reject(req.error || new Error('Could not read Vault media list.'));
    });

    return records
      .map(({ id, userId: owner, kind, name, mimeType, sizeBytes, sourceUrl, createdAt }) => ({
        id,
        userId: owner,
        kind,
        name,
        mimeType,
        sizeBytes,
        sourceUrl,
        createdAt,
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } finally {
    db.close();
  }
}

export async function saveBlobToVault(
  userId: string,
  blob: Blob,
  meta: { name: string; kind?: VaultMediaKind; mimeType?: string; sourceUrl?: string },
): Promise<VaultMediaItem> {
  if (blob.size === 0) {
    throw new Error('Cannot save an empty file to the Vault.');
  }
  if (blob.size > MAX_LOCAL_MEDIA_BYTES) {
    throw new Error(`File exceeds the ${formatBytes(MAX_LOCAL_MEDIA_BYTES)} Vault limit per file.`);
  }

  const rawMime = meta.mimeType || blob.type || '';
  const kind = meta.kind || detectMediaKind(meta.name, rawMime);
  if (!kind) {
    throw new Error('Unsupported file type. Please save songs (MP3, WAV, M4A), videos (MP4, WebM, MOV), or PDFs.');
  }

  const mimeType = normalizeMimeType(meta.name, rawMime, kind);
  const plainBuffer = await blob.arrayBuffer();
  const db = await openMediaDb();
  try {
    const key = await getOrCreateUserKey(db, userId);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBuffer);

    const record: StoredEncryptedMedia = {
      id: `vmed_${crypto.randomUUID()}`,
      userId,
      kind,
      name: meta.name.trim() || `${kind}-${Date.now()}`,
      mimeType,
      sizeBytes: blob.size,
      sourceUrl: meta.sourceUrl,
      createdAt: new Date().toISOString(),
      iv,
      ciphertext,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to encrypt and save file to Vault.'));
    });

    return {
      id: record.id,
      userId: record.userId,
      kind: record.kind,
      name: record.name,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      sourceUrl: record.sourceUrl,
      createdAt: record.createdAt,
    };
  } finally {
    db.close();
  }
}

export async function decryptVaultMediaBlob(userId: string, id: string): Promise<{ blob: Blob; item: VaultMediaItem }> {
  const db = await openMediaDb();
  try {
    const record = await new Promise<StoredEncryptedMedia | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_ITEMS).get(id);
      req.onsuccess = () => resolve(req.result as StoredEncryptedMedia | undefined);
      req.onerror = () => reject(req.error || new Error('Could not read encrypted file.'));
    });

    if (!record || record.userId !== userId) {
      throw new Error('Encrypted Vault file not found.');
    }

    const key = await getOrCreateUserKey(db, userId);
    const ivBytes = new Uint8Array(record.iv);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      key,
      record.ciphertext,
    );

    const blob = new Blob([decrypted], { type: record.mimeType });
    const item: VaultMediaItem = {
      id: record.id,
      userId: record.userId,
      kind: record.kind,
      name: record.name,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      sourceUrl: record.sourceUrl,
      createdAt: record.createdAt,
    };
    return { blob, item };
  } finally {
    db.close();
  }
}

export async function deleteVaultMedia(userId: string, id: string): Promise<void> {
  const db = await openMediaDb();
  try {
    const existing = await new Promise<StoredEncryptedMedia | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_ITEMS).get(id);
      req.onsuccess = () => resolve(req.result as StoredEncryptedMedia | undefined);
      req.onerror = () => reject(req.error || new Error('Could not inspect Vault file.'));
    });
    if (!existing || existing.userId !== userId) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not delete file from Vault.'));
    });
  } finally {
    db.close();
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

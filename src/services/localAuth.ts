import { createInitialDatabase } from '../data/seedData';
import type { RTDatabase } from '../types/rt';
import { deleteAuthMeta, loadAuthMeta, saveAuthMeta } from './indexedDb';

export interface LocalSecretHash {
  salt: string;
  hash: string;
  iterations: number;
}

export interface StoredLocalCredentials {
  adminPasswordHash: LocalSecretHash;
  deletePinHash: LocalSecretHash;
  operatorName: string;
  updatedAt: string;
}

export interface StoredLocalSession {
  operatorName: string;
  createdAt: number;
  expiresAt: number;
}

export interface AuthStorageAdapter {
  load: <T>(key: string) => Promise<T | null>;
  save: <T>(key: string, value: T) => Promise<void>;
  remove: (key: string) => Promise<void>;
}

const DEFAULT_ADAPTER: AuthStorageAdapter = {
  load: loadAuthMeta,
  save: saveAuthMeta,
  remove: deleteAuthMeta,
};

const CREDENTIALS_KEY = 'credentials';
const SESSION_KEY = 'session';
const DEFAULT_DELETE_PIN = '123456';
export const ONE_DAY_MS = 1000 * 60 * 60 * 24;
const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  let diff = 0;
  for (let i = 0; i < aHex.length; i++) {
    diff |= aHex.charCodeAt(i) ^ bHex.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashLocalSecret(
  plain: string,
  existingSaltHex?: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<LocalSecretHash> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || !cryptoApi.subtle) {
    throw new Error('Web Crypto API tidak tersedia di perangkat ini.');
  }

  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : cryptoApi.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);

  const enc = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(plain),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoApi.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    salt: saltHex,
    hash: bytesToHex(new Uint8Array(derivedBits)),
    iterations,
  };
}

export async function verifyLocalSecret(
  plain: string,
  record: LocalSecretHash | undefined
): Promise<boolean> {
  if (!record || !plain) return false;
  try {
    const derived = await hashLocalSecret(plain, record.salt, record.iterations || PBKDF2_ITERATIONS);
    return timingSafeEqualHex(derived.hash, record.hash);
  } catch {
    return false;
  }
}

export async function getLocalAuthStatus(
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER
): Promise<{ configured: boolean; operatorName?: string }> {
  const creds = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (!creds || !creds.adminPasswordHash) {
    return { configured: false };
  }
  return {
    configured: true,
    operatorName: creds.operatorName,
  };
}

export async function getActiveLocalSession(
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER,
  nowMs: number = Date.now()
): Promise<{ authenticated: boolean; operatorName?: string; expiresAt?: number }> {
  const session = await adapter.load<StoredLocalSession>(SESSION_KEY);
  if (!session || typeof session.expiresAt !== 'number') {
    return { authenticated: false };
  }
  if (nowMs >= session.expiresAt) {
    await adapter.remove(SESSION_KEY);
    return { authenticated: false };
  }
  return {
    authenticated: true,
    operatorName: session.operatorName,
    expiresAt: session.expiresAt,
  };
}

export async function clearLocalSession(
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER
): Promise<void> {
  await adapter.remove(SESSION_KEY);
}

export async function setupLocalAuth(
  params: {
    password: string;
    deletePin?: string;
    operatorName?: string;
    rememberOneDay?: boolean;
  },
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER,
  nowMs: number = Date.now()
): Promise<{ ok: boolean; operatorName?: string; expiresAt?: number; error?: string }> {
  const existing = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (existing && existing.adminPasswordHash) {
    return { ok: false, error: 'Keamanan admin sudah dikonfigurasi. Silakan masuk dengan password.' };
  }

  const cleanPassword = params.password.trim();
  if (cleanPassword.length < 6) {
    return { ok: false, error: 'Password masuk minimal 6 karakter.' };
  }

  const rawPin = params.deletePin && params.deletePin.trim().length > 0 ? params.deletePin.trim() : DEFAULT_DELETE_PIN;
  if (!/^\d{4,6}$/.test(rawPin)) {
    return { ok: false, error: 'PIN hapus data harus 4 sampai 6 digit angka.' };
  }

  const cleanName =
    params.operatorName && params.operatorName.trim().length >= 2
      ? params.operatorName.trim().slice(0, 60)
      : 'Pengurus RT';

  const [adminPasswordHash, deletePinHash] = await Promise.all([
    hashLocalSecret(cleanPassword),
    hashLocalSecret(rawPin),
  ]);

  const record: StoredLocalCredentials = {
    adminPasswordHash,
    deletePinHash,
    operatorName: cleanName,
    updatedAt: new Date(nowMs).toISOString(),
  };
  await adapter.save(CREDENTIALS_KEY, record);

  if (params.rememberOneDay === true) {
    const expiresAt = nowMs + ONE_DAY_MS;
    await adapter.save<StoredLocalSession>(SESSION_KEY, {
      operatorName: cleanName,
      createdAt: nowMs,
      expiresAt,
    });
    return { ok: true, operatorName: cleanName, expiresAt };
  }

  await adapter.remove(SESSION_KEY);
  return { ok: true, operatorName: cleanName };
}

export async function loginLocalAuth(
  params: {
    password: string;
    operatorName?: string;
    rememberOneDay?: boolean;
  },
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER,
  nowMs: number = Date.now()
): Promise<{ ok: boolean; operatorName?: string; expiresAt?: number; error?: string }> {
  const creds = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (!creds || !creds.adminPasswordHash) {
    return { ok: false, error: 'Belum ada password admin. Selesaikan pengaturan awal terlebih dahulu.' };
  }

  const cleanPassword = params.password.trim();
  if (!cleanPassword) {
    return { ok: false, error: 'Password wajib diisi.' };
  }

  const matched = await verifyLocalSecret(cleanPassword, creds.adminPasswordHash);
  if (!matched) {
    return { ok: false, error: 'Password tidak sesuai. Periksa kembali.' };
  }

  const cleanName =
    params.operatorName && params.operatorName.trim().length >= 2
      ? params.operatorName.trim().slice(0, 60)
      : creds.operatorName || 'Pengurus RT';

  if (params.rememberOneDay === true) {
    const expiresAt = nowMs + ONE_DAY_MS;
    await adapter.save<StoredLocalSession>(SESSION_KEY, {
      operatorName: cleanName,
      createdAt: nowMs,
      expiresAt,
    });
    return { ok: true, operatorName: cleanName, expiresAt };
  }

  await adapter.remove(SESSION_KEY);
  return { ok: true, operatorName: cleanName };
}

export async function verifyLocalDeletePin(
  pin: string,
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER
): Promise<{ verified: boolean; error?: string }> {
  const cleanPin = pin.trim();
  if (!cleanPin) {
    return { verified: false, error: 'PIN hapus data wajib diisi.' };
  }
  const creds = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (!creds || !creds.deletePinHash) {
    // Fallback if somehow opened without setup
    return cleanPin === DEFAULT_DELETE_PIN
      ? { verified: true }
      : { verified: false, error: 'PIN hapus data salah.' };
  }
  const matched = await verifyLocalSecret(cleanPin, creds.deletePinHash);
  if (!matched) {
    return { verified: false, error: 'PIN hapus data salah.' };
  }
  return { verified: true };
}

export async function verifyLocalAdminPassword(
  password: string,
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER
): Promise<boolean> {
  const creds = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (!creds || !creds.adminPasswordHash) return false;
  return verifyLocalSecret(password.trim(), creds.adminPasswordHash);
}

export async function changeLocalCredentials(
  params: {
    currentPassword: string;
    newPassword?: string;
    newPin?: string;
  },
  adapter: AuthStorageAdapter = DEFAULT_ADAPTER,
  nowMs: number = Date.now()
): Promise<{ ok: boolean; error?: string }> {
  const creds = await adapter.load<StoredLocalCredentials>(CREDENTIALS_KEY);
  if (!creds || !creds.adminPasswordHash) {
    return { ok: false, error: 'Kredensial admin belum dikonfigurasi.' };
  }

  const matched = await verifyLocalSecret(params.currentPassword.trim(), creds.adminPasswordHash);
  if (!matched) {
    return { ok: false, error: 'Password saat ini salah.' };
  }

  let nextPasswordHash = creds.adminPasswordHash;
  let nextPinHash = creds.deletePinHash;

  if (params.newPassword && params.newPassword.trim().length > 0) {
    if (params.newPassword.trim().length < 6) {
      return { ok: false, error: 'Password baru minimal 6 karakter.' };
    }
    nextPasswordHash = await hashLocalSecret(params.newPassword.trim());
  }

  if (params.newPin && params.newPin.trim().length > 0) {
    if (!/^\d{4,6}$/.test(params.newPin.trim())) {
      return { ok: false, error: 'PIN hapus data harus 4–6 digit angka.' };
    }
    nextPinHash = await hashLocalSecret(params.newPin.trim());
  }

  await adapter.save<StoredLocalCredentials>(CREDENTIALS_KEY, {
    ...creds,
    adminPasswordHash: nextPasswordHash,
    deletePinHash: nextPinHash,
    updatedAt: new Date(nowMs).toISOString(),
  });

  return { ok: true };
}

export function buildResetEmptyDatabase(prevVersion: number, actor: string): RTDatabase {
  const emptyDb = createInitialDatabase();
  emptyDb.residents = [];
  emptyDb.familyCards = {};
  emptyDb.payments = [];
  emptyDb.financeTransactions = [];
  emptyDb.mutations = [];
  emptyDb.requests = [];
  emptyDb.letters = [];
  emptyDb.mbgApplications = [];
  emptyDb.activityLogs = [
    {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor,
      action: 'RESET',
      module: 'Keamanan',
      summary: 'Seluruh data warga, KK, keuangan, mutasi, surat & pengajuan telah direset bersih secara lokal.',
    },
  ];
  emptyDb.version = (prevVersion ?? 1) + 1;
  emptyDb.updatedAt = new Date().toISOString();
  return emptyDb;
}

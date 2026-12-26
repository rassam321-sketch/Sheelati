import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { firebaseAdminApp, FIREBASE_STORAGE_BUCKET } from '../middleware/authMiddleware';
import { PreviewVariant } from '../providers/types';
import { createPersistentMapStore, createPersistentSingletonStore } from './persistentStore';

export type StorageBackendMode = 'gcs_private_bucket' | 'persistent_shared_disk';

export interface StoredAudioRecord {
  assetId: string;
  ownerId: string;
  projectId: string;
  jobId: string;
  variant: PreviewVariant;
  providerId: string;
  kind: 'preview' | 'master';
  objectPath: string; // Secure hierarchical object key: private/users/{ownerId}/projects/{projectId}/{assetId}.{ext}
  fileName: string;
  mimeType: string;
  extension: string;
  byteSize: number;
  sha256: string;
  durationSec: number;
  storageBackend: StorageBackendMode;
  bucketName?: string;
  createdAt: number;
  expiresAt: number;
}

const recordStore = createPersistentMapStore<StoredAudioRecord>('audio_assets_index');
const storagePolicyStore = createPersistentSingletonStore<{
  retentionHours: number;
  backupStrategyNote: string;
}>('audio_storage_policy', {
  retentionHours: 48,
  backupStrategyNote:
    'Private object storage with SHA-256 checksum verification; GCS Object Versioning + Lifecycle auto-cleanup recommended for production.',
});

function getLocalStorageBaseDir(): string {
  const configured = process.env.AUDIO_STORAGE_DIR;
  const dir = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), '.private_audio_storage');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

export function getActiveStorageBackendMode(): StorageBackendMode {
  const mode = (process.env.AUDIO_STORAGE_PROVIDER || '').toLowerCase().trim();
  if ((mode === 'gcs' || mode === 'firebase') && FIREBASE_STORAGE_BUCKET) {
    return 'gcs_private_bucket';
  }
  return 'persistent_shared_disk';
}

function sanitizeSegment(raw: string, fallback = 'unknown'): string {
  const clean = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);
  if (!clean || clean.includes('..')) return fallback;
  return clean;
}

export function buildSecureObjectPath(input: {
  ownerId: string;
  projectId: string;
  assetId: string;
  extension: string;
}): string {
  const owner = sanitizeSegment(input.ownerId);
  const project = sanitizeSegment(input.projectId);
  const asset = sanitizeSegment(input.assetId);
  const ext = String(input.extension || 'wav')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
    .slice(0, 8) || 'wav';

  if (owner === 'unknown' || asset === 'unknown') {
    throw new Error('INVALID_AUDIO_OBJECT_PATH');
  }
  return `private/users/${owner}/projects/${project}/${asset}.${ext}`;
}

export function validateObjectPath(objectPath: string): string {
  if (
    typeof objectPath !== 'string' ||
    !objectPath.startsWith('private/users/') ||
    objectPath.includes('..') ||
    objectPath.includes('\\') ||
    !/^private\/users\/[a-zA-Z0-9_-]+\/projects\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.[a-z0-9]{2,8}$/.test(
      objectPath
    )
  ) {
    throw new Error('INVALID_AUDIO_OBJECT_PATH');
  }
  return objectPath;
}

export function safeResolveStoragePath(objectPathOrFileName: string): string {
  const baseDir = getLocalStorageBaseDir();
  if (
    typeof objectPathOrFileName !== 'string' ||
    !objectPathOrFileName.trim() ||
    objectPathOrFileName.includes('..') ||
    objectPathOrFileName.includes('\0') ||
    path.isAbsolute(objectPathOrFileName)
  ) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }

  let normalizedRelative: string;
  if (objectPathOrFileName.startsWith('private/users/')) {
    normalizedRelative = validateObjectPath(objectPathOrFileName);
  } else {
    const sanitized = path.basename(objectPathOrFileName).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!sanitized || sanitized !== objectPathOrFileName || sanitized.includes('..')) {
      throw new Error('PATH_TRAVERSAL_BLOCKED');
    }
    normalizedRelative = sanitized;
  }

  const resolved = path.resolve(baseDir, normalizedRelative);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export function setRetentionPolicyHours(hours: number) {
  const clamped = Math.max(1, Math.min(720, Math.round(hours)));
  storagePolicyStore.patch({ retentionHours: clamped });
}

export function getRetentionPolicyHours(): number {
  return storagePolicyStore.get().retentionHours;
}

interface CloudStorageDriver {
  readonly mode: StorageBackendMode;
  writeObject(objectPath: string, buffer: Buffer, metadata: { mimeType: string; sha256: string; ownerId: string }): Promise<{ bucketName?: string }>;
  readObject(objectPath: string): Promise<Buffer | null>;
  deleteObject(objectPath: string): Promise<void>;
  generateSignedReadUrl?(objectPath: string, expiresAtMs: number): Promise<string | null>;
}

const persistentDiskDriver: CloudStorageDriver = {
  mode: 'persistent_shared_disk',
  async writeObject(objectPath, buffer) {
    const targetPath = safeResolveStoragePath(objectPath);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, buffer, { mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    return {};
  },
  async readObject(objectPath) {
    const filePath = safeResolveStoragePath(objectPath);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  },
  async deleteObject(objectPath) {
    const filePath = safeResolveStoragePath(objectPath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  },
};

const gcsCloudDriver: CloudStorageDriver = {
  mode: 'gcs_private_bucket',
  async writeObject(objectPath, buffer, metadata) {
    const validPath = validateObjectPath(objectPath);
    const bucket = getStorage(firebaseAdminApp).bucket(FIREBASE_STORAGE_BUCKET);
    const file = bucket.file(validPath);
    await file.save(buffer, {
      resumable: false,
      private: true,
      metadata: {
        contentType: metadata.mimeType,
        cacheControl: 'private, no-store, max-age=0',
        metadata: {
          sha256: metadata.sha256,
          ownerId: metadata.ownerId,
        },
      },
    });
    return { bucketName: bucket.name };
  },
  async readObject(objectPath) {
    const validPath = validateObjectPath(objectPath);
    const bucket = getStorage(firebaseAdminApp).bucket(FIREBASE_STORAGE_BUCKET);
    const file = bucket.file(validPath);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [buf] = await file.download();
    return buf;
  },
  async deleteObject(objectPath) {
    const validPath = validateObjectPath(objectPath);
    const bucket = getStorage(firebaseAdminApp).bucket(FIREBASE_STORAGE_BUCKET);
    await bucket.file(validPath).delete({ ignoreNotFound: true });
  },
  async generateSignedReadUrl(objectPath, expiresAtMs) {
    const validPath = validateObjectPath(objectPath);
    const bucket = getStorage(firebaseAdminApp).bucket(FIREBASE_STORAGE_BUCKET);
    const [url] = await bucket.file(validPath).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: expiresAtMs,
    });
    return url;
  },
};

function getDriverForMode(mode: StorageBackendMode): CloudStorageDriver {
  return mode === 'gcs_private_bucket' ? gcsCloudDriver : persistentDiskDriver;
}

export async function savePrivateAudioAsset(input: {
  ownerId: string;
  projectId: string;
  jobId: string;
  variant: PreviewVariant;
  providerId: string;
  kind: 'preview' | 'master';
  buffer: Buffer;
  mimeType: string;
  extension: string;
  durationSec: number;
}): Promise<StoredAudioRecord> {
  await cleanupExpiredPrivateAssets();

  const assetId = `aud_${crypto.randomBytes(10).toString('hex')}`;
  const cleanExt = input.extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'wav';
  const fileName = `${assetId}.${cleanExt}`;
  const objectPath = buildSecureObjectPath({
    ownerId: input.ownerId,
    projectId: input.projectId,
    assetId,
    extension: cleanExt,
  });

  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const activeMode = getActiveStorageBackendMode();
  const driver = getDriverForMode(activeMode);

  const writeMeta = await driver.writeObject(objectPath, input.buffer, {
    mimeType: input.mimeType,
    sha256,
    ownerId: input.ownerId,
  });

  const now = Date.now();
  const retentionHrs = getRetentionPolicyHours();
  const record: StoredAudioRecord = {
    assetId,
    ownerId: input.ownerId,
    projectId: input.projectId,
    jobId: input.jobId,
    variant: input.variant,
    providerId: input.providerId,
    kind: input.kind,
    objectPath,
    fileName,
    mimeType: input.mimeType,
    extension: cleanExt,
    byteSize: input.buffer.length,
    sha256,
    durationSec: input.durationSec,
    storageBackend: activeMode,
    bucketName: writeMeta.bucketName,
    createdAt: now,
    // Paid masters have longer retention (365 days); previews follow configurable retentionHours
    expiresAt:
      input.kind === 'master'
        ? now + 365 * 24 * 60 * 60 * 1000
        : now + retentionHrs * 60 * 60 * 1000,
  };

  recordStore.set(assetId, record);
  return record;
}

export async function readPrivateAudioAsset(input: {
  assetId: string;
  requesterUid: string;
  isAdmin?: boolean;
}): Promise<
  | { ok: true; record: StoredAudioRecord; buffer: Buffer; integrityVerified: true }
  | { ok: false; status: number; error: string; code: string }
> {
  if (!input.assetId || !/^aud_[a-f0-9]{20}$/.test(input.assetId)) {
    return { ok: false, status: 400, error: 'معرّف الأصل الصوتي غير صالح.', code: 'INVALID_ASSET_ID' };
  }

  const record = recordStore.get(input.assetId);
  if (!record) {
    return {
      ok: false,
      status: 404,
      error: 'الملف الصوتي غير موجود أو انتهت مدة حفظه.',
      code: 'AUDIO_NOT_FOUND',
    };
  }

  if (Date.now() > record.expiresAt) {
    await deletePrivateAudioAsset(input.assetId);
    return {
      ok: false,
      status: 410,
      error: 'انتهت صلاحية الاحتفاظ بهذه المعاينة الصوتية.',
      code: 'AUDIO_EXPIRED',
    };
  }

  // Strict server-side ownership enforcement: private previews/masters NEVER cross user accounts
  const isPublicShowcase = record.ownerId === 'public_showcase';
  if (!isPublicShowcase && !input.isAdmin && record.ownerId !== input.requesterUid) {
    return {
      ok: false,
      status: 403,
      error: 'غير مصرح بالوصول إلى ملف صوتي مملوك لمستخدم آخر.',
      code: 'AUDIO_OWNERSHIP_DENIED',
    };
  }

  try {
    const validObjPath = validateObjectPath(record.objectPath);
    const driver = getDriverForMode(record.storageBackend || 'persistent_shared_disk');
    const buffer = await driver.readObject(validObjPath);
    if (!buffer) {
      return {
        ok: false,
        status: 404,
        error: 'الملف الصوتي غير متوفر على التخزين الخاص.',
        code: 'AUDIO_OBJECT_MISSING',
      };
    }

    // Cryptographic file integrity check (SHA-256)
    const actualSha = crypto.createHash('sha256').update(buffer).digest('hex');
    if (actualSha !== record.sha256) {
      return {
        ok: false,
        status: 500,
        error: 'فشل التحقق من سلامة الملف الصوتي (Integrity Mismatch).',
        code: 'AUDIO_INTEGRITY_FAILED',
      };
    }

    return { ok: true, record, buffer, integrityVerified: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'INVALID_AUDIO_OBJECT_PATH' || msg === 'PATH_TRAVERSAL_BLOCKED') {
      return { ok: false, status: 400, error: 'مسار الملف الصوتي غير صالح.', code: msg };
    }
    return {
      ok: false,
      status: 500,
      error: 'تعذر قراءة الملف الصوتي من التخزين الخاص.',
      code: 'AUDIO_STORAGE_READ_ERROR',
    };
  }
}

export async function generateCloudSignedPlaybackUrl(input: {
  assetId: string;
  requesterUid: string;
  isAdmin?: boolean;
  ttlMinutes?: number;
}): Promise<{ ok: true; signedUrl: string; expiresAt: number } | { ok: false; status: number; error: string }> {
  const record = recordStore.get(input.assetId);
  if (!record) return { ok: false, status: 404, error: 'الأصل الصوتي غير موجود.' };
  if (record.ownerId !== 'public_showcase' && !input.isAdmin && record.ownerId !== input.requesterUid) {
    return { ok: false, status: 403, error: 'غير مصرح بإصدار رابط لهذا الملف الصوتي.' };
  }
  if (record.storageBackend !== 'gcs_private_bucket' || !gcsCloudDriver.generateSignedReadUrl) {
    return { ok: false, status: 501, error: 'GCS signed URLs require AUDIO_STORAGE_PROVIDER=gcs.' };
  }
  const expiresAt = Date.now() + Math.max(1, Math.min(60, input.ttlMinutes || 30)) * 60 * 1000;
  const signedUrl = await gcsCloudDriver.generateSignedReadUrl(record.objectPath, expiresAt);
  if (!signedUrl) {
    return { ok: false, status: 500, error: 'تعذر إنشاء رابط موقّع من التخزين السحابي.' };
  }
  return { ok: true, signedUrl, expiresAt };
}

export async function deletePrivateAudioAsset(assetId: string): Promise<boolean> {
  const record = recordStore.get(assetId);
  if (!record) return false;
  try {
    const driver = getDriverForMode(record.storageBackend || 'persistent_shared_disk');
    await driver.deleteObject(record.objectPath);
  } catch {
    // ignore cleanup IO errors
  }
  recordStore.delete(assetId);
  return true;
}

export async function cleanupExpiredPrivateAssets(): Promise<number> {
  const now = Date.now();
  let removed = 0;
  for (const [assetId, record] of recordStore.entries()) {
    if (now > record.expiresAt) {
      await deletePrivateAudioAsset(assetId);
      removed++;
    }
  }
  return removed;
}

export function getPrivateAudioRecord(assetId: string): StoredAudioRecord | undefined {
  return recordStore.get(assetId);
}

export function getPrivateStorageStats() {
  const all = recordStore.values();
  let totalBytes = 0;
  for (const rec of all) {
    totalBytes += rec.byteSize;
  }
  const activeMode = getActiveStorageBackendMode();
  return {
    storageBackend: activeMode,
    cloudBucketConfigured: Boolean(FIREBASE_STORAGE_BUCKET),
    cloudBucketName: activeMode === 'gcs_private_bucket' ? FIREBASE_STORAGE_BUCKET : undefined,
    storedAssetCount: all.length,
    totalBytes,
    totalMegabytes: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    retentionHours: getRetentionPolicyHours(),
    integrityCheck: 'sha256_verified_on_read',
    persistenceMode:
      activeMode === 'gcs_private_bucket'
        ? 'Google Cloud Storage / Firebase Storage (Private Bucket)'
        : 'Atomic Persistent Disk Index + Binary Store (Restart-Safe; ready for GCS switch via AUDIO_STORAGE_PROVIDER=gcs)',
  };
}

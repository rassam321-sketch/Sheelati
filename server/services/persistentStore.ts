import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Crash-Safe Persistent State Store for SHEELATI AI Backend.
 *
 * Replaces ephemeral in-memory Maps (`jobsStore`, `userDailyUsage`, `paymentSessions`,
 * `processedWebhooks`, `audioRecordIndex`, `engineConfig`) so all records persist across
 * server restarts and are shared consistently across separate server processes pointing
 * to the same persistent directory (or cloud-mounted volume / Firestore when IAM is active).
 *
 * Writes use atomic temp-file + fs.renameSync to prevent partial/corrupted state files.
 */

export interface PersistentNamespaceStore<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  delete(key: string): boolean;
  values(): T[];
  entries(): Array<[string, T]>;
  has(key: string): boolean;
  size(): number;
  reload(): void;
}

export function getPersistentDataDir(): string {
  const configured = process.env.SHEELATI_DATA_DIR;
  const dir = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), '.sheelati_persistent_data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

function safeNamespacePath(namespace: string): string {
  const clean = namespace.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) throw new Error('INVALID_STORE_NAMESPACE');
  const baseDir = getPersistentDataDir();
  const resolved = path.resolve(baseDir, `${clean}.json`);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('STORE_PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export function createPersistentMapStore<T>(namespace: string): PersistentNamespaceStore<T> {
  const loadFromDisk = (): Map<string, T> => {
    const filePath = safeNamespacePath(namespace);
    if (!fs.existsSync(filePath)) {
      return new Map<string, T>();
    }
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) return new Map<string, T>();
      const parsed = JSON.parse(raw) as Record<string, T>;
      return new Map<string, T>(Object.entries(parsed));
    } catch {
      return new Map<string, T>();
    }
  };

  const persistToDisk = (map: Map<string, T>) => {
    const filePath = safeNamespacePath(namespace);
    const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const serialized = JSON.stringify(Object.fromEntries(map.entries()), null, 2);
    fs.writeFileSync(tmpPath, serialized, { mode: 0o600, encoding: 'utf8' });
    fs.renameSync(tmpPath, filePath);
  };

  let cache = loadFromDisk();

  return {
    reload() {
      cache = loadFromDisk();
    },
    get(key: string): T | undefined {
      // Always refresh from disk so multi-instance / separate server processes see latest writes
      cache = loadFromDisk();
      return cache.get(key);
    },
    set(key: string, value: T): void {
      cache = loadFromDisk();
      cache.set(key, value);
      persistToDisk(cache);
    },
    delete(key: string): boolean {
      cache = loadFromDisk();
      const existed = cache.delete(key);
      if (existed) {
        persistToDisk(cache);
      }
      return existed;
    },
    values(): T[] {
      cache = loadFromDisk();
      return Array.from(cache.values());
    },
    entries(): Array<[string, T]> {
      cache = loadFromDisk();
      return Array.from(cache.entries());
    },
    has(key: string): boolean {
      cache = loadFromDisk();
      return cache.has(key);
    },
    size(): number {
      cache = loadFromDisk();
      return cache.size;
    },
  };
}

export function createPersistentSingletonStore<T extends object>(
  namespace: string,
  defaults: T
): { get(): T; set(next: T): void; patch(partial: Partial<T>): T } {
  const read = (): T => {
    const filePath = safeNamespacePath(namespace);
    if (!fs.existsSync(filePath)) return { ...defaults };
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<T>;
      return { ...defaults, ...parsed };
    } catch {
      return { ...defaults };
    }
  };

  const write = (val: T) => {
    const filePath = safeNamespacePath(namespace);
    const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(val, null, 2), { mode: 0o600, encoding: 'utf8' });
    fs.renameSync(tmpPath, filePath);
  };

  return {
    get: read,
    set: write,
    patch(partial: Partial<T>): T {
      const merged = { ...read(), ...partial };
      write(merged);
      return merged;
    },
  };
}

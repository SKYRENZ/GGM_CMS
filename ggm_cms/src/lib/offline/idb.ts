"use client";

const DB_NAME = "ggm_cms_offline";
const DB_VERSION = 1;

export const IDB_STORES = {
  CACHE: "cache",
  SYNC_QUEUE: "sync_queue",
  ATTENDANCE_DRAFTS: "attendance_drafts",
} as const;

export const IDB_CACHE_KEYS = {
  people: (scope: string) => `people:${scope}`,
  crossZones: "cross_zones:all",
  gatherings: (gatheringId: string, date: string) =>
    `gatherings:${gatheringId}:${date}`,
  ministers: "ministers:all",
  configurations: "configurations:all",
  attendanceEvents: "attendance:events",
  attendanceRecords: (eventId: string) => `attendance:records:${eventId}`,
  reportsOverview: (key: string) => `reports:overview:${key}`,
  reportsAttendance: (year: number, month: number) =>
    `reports:attendance:${year}:${month}`,
  reportsGatherings: (key: string) => `reports:gatherings:${key}`,
} as const;

export interface CachedEntry<T = unknown> {
  key: string;
  data: T;
  updatedAt: number;
}

export type SyncMutationKind =
  | "attendance_checkin"
  | "attendance_remove"
  | "action_step_add"
  | "monthly_summary_submit"
  | "person_create"
  | "person_update";

export interface SyncQueueItem {
  id: string;
  kind: SyncMutationKind;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError?: string | null;
}

export interface AttendanceDraft {
  eventId: string;
  queue: unknown[];
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORES.CACHE)) {
          db.createObjectStore(IDB_STORES.CACHE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(IDB_STORES.SYNC_QUEUE)) {
          db.createObjectStore(IDB_STORES.SYNC_QUEUE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(IDB_STORES.ATTENDANCE_DRAFTS)) {
          db.createObjectStore(IDB_STORES.ATTENDANCE_DRAFTS, {
            keyPath: "eventId",
          });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

export async function idbGetCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const db = await openOfflineDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORES.CACHE, "readonly");
      const store = tx.objectStore(IDB_STORES.CACHE);
      const req = store.get(key);
      req.onsuccess = () =>
        resolve((req.result as CachedEntry<T> | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbSetCache<T>(key: string, data: T): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.CACHE, "readwrite");
      const store = tx.objectStore(IDB_STORES.CACHE);
      store.put({ key, data, updatedAt: Date.now() } satisfies CachedEntry<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export async function idbDeleteCache(key: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.CACHE, "readwrite");
      tx.objectStore(IDB_STORES.CACHE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export async function idbClearAllCaches(): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.CACHE, "readwrite");
      tx.objectStore(IDB_STORES.CACHE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export async function idbGetCacheStats(): Promise<{
  entryCount: number;
  totalRecords: number;
  entries: Array<{ key: string; recordCount: number; updatedAt: number }>;
}> {
  try {
    const db = await openOfflineDb();
    if (!db) return { entryCount: 0, totalRecords: 0, entries: [] };
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORES.CACHE, "readonly");
      const req = tx.objectStore(IDB_STORES.CACHE).getAll();
      req.onsuccess = () => {
        const raw = (req.result as CachedEntry<unknown>[] | undefined) ?? [];
        let totalRecords = 0;
        const entries = raw.map((entry) => {
          let count = 1;
          if (Array.isArray(entry.data)) {
            count = entry.data.length;
          } else if (
            entry.data &&
            typeof entry.data === "object" &&
            "people" in entry.data &&
            Array.isArray((entry.data as { people?: unknown[] }).people)
          ) {
            count = (entry.data as { people: unknown[] }).people.length;
          } else if (
            entry.data &&
            typeof entry.data === "object" &&
            "ministers" in entry.data &&
            Array.isArray((entry.data as { ministers?: unknown[] }).ministers)
          ) {
            count = (entry.data as { ministers: unknown[] }).ministers.length;
          }
          totalRecords += count;
          return {
            key: entry.key,
            recordCount: count,
            updatedAt: entry.updatedAt,
          };
        });
        resolve({ entryCount: entries.length, totalRecords, entries });
      };
      req.onerror = () => resolve({ entryCount: 0, totalRecords: 0, entries: [] });
    });
  } catch {
    return { entryCount: 0, totalRecords: 0, entries: [] };
  }
}

export async function idbGetSyncQueue(): Promise<SyncQueueItem[]> {
  try {
    const db = await openOfflineDb();
    if (!db) return [];
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORES.SYNC_QUEUE, "readonly");
      const store = tx.objectStore(IDB_STORES.SYNC_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as SyncQueueItem[] | undefined) ?? [];
        resolve(items.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function idbEnqueueSyncItem(
  item: Omit<SyncQueueItem, "id" | "createdAt" | "attempts">
): Promise<SyncQueueItem | null> {
  try {
    const db = await openOfflineDb();
    if (!db) return null;
    const entry: SyncQueueItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      kind: item.kind,
      payload: item.payload,
      createdAt: Date.now(),
      attempts: 0,
      lastError: item.lastError ?? null,
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.SYNC_QUEUE, "readwrite");
      tx.objectStore(IDB_STORES.SYNC_QUEUE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return entry;
  } catch {
    return null;
  }
}

export async function idbUpdateSyncItem(item: SyncQueueItem): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.SYNC_QUEUE, "readwrite");
      tx.objectStore(IDB_STORES.SYNC_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function idbRemoveSyncItem(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.SYNC_QUEUE, "readwrite");
      tx.objectStore(IDB_STORES.SYNC_QUEUE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function idbGetAttendanceDraft(
  eventId: string
): Promise<AttendanceDraft | null> {
  try {
    const db = await openOfflineDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORES.ATTENDANCE_DRAFTS, "readonly");
      const req = tx.objectStore(IDB_STORES.ATTENDANCE_DRAFTS).get(eventId);
      req.onsuccess = () =>
        resolve((req.result as AttendanceDraft | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbSetAttendanceDraft(
  eventId: string,
  queue: unknown[]
): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORES.ATTENDANCE_DRAFTS, "readwrite");
      const store = tx.objectStore(IDB_STORES.ATTENDANCE_DRAFTS);
      if (queue.length === 0) {
        store.delete(eventId);
      } else {
        store.put({
          eventId,
          queue,
          updatedAt: Date.now(),
        } satisfies AttendanceDraft);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

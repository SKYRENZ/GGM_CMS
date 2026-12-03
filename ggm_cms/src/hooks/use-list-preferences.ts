"use client";

import * as React from "react";

export type ListDisplayMode = "pagination" | "infinite";
export type PageSizeOption = 10 | 25 | 50;

export interface ListPreferences {
  mode: ListDisplayMode;
  pageSize: PageSizeOption;
}

interface StoredListPreferences {
  desktopMode?: ListDisplayMode;
  mobileMode?: ListDisplayMode;
  pageSize: PageSizeOption;
}

const STORAGE_KEY = "ggm_cms_list_preferences";
const MOBILE_MEDIA_QUERY = "(max-width: 767px)";

const DEFAULT_STORED: StoredListPreferences = {
  pageSize: 10,
};

const DEFAULT_PREFERENCES: ListPreferences = {
  mode: "pagination",
  pageSize: 10,
};

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedStored: StoredListPreferences = DEFAULT_STORED;

function readStoredSnapshot(): StoredListPreferences {
  if (typeof window === "undefined") return DEFAULT_STORED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedStored;
    cachedRaw = raw;
    if (!raw) {
      cachedStored = DEFAULT_STORED;
      return cachedStored;
    }
    const parsed = JSON.parse(raw) as Partial<StoredListPreferences>;
    const desktopMode: ListDisplayMode | undefined =
      parsed.desktopMode === "infinite" || parsed.desktopMode === "pagination"
        ? parsed.desktopMode
        : undefined;
    const mobileMode: ListDisplayMode | undefined =
      parsed.mobileMode === "infinite" || parsed.mobileMode === "pagination"
        ? parsed.mobileMode
        : undefined;
    const pageSize: PageSizeOption =
      parsed.pageSize === 25 || parsed.pageSize === 50 ? parsed.pageSize : 10;
    cachedStored = { desktopMode, mobileMode, pageSize };
    return cachedStored;
  } catch {
    return DEFAULT_STORED;
  }
}

function subscribeStorage(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeIsMobile(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getIsMobileSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function writeStoredPreferences(next: StoredListPreferences) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(next);
  window.localStorage.setItem(STORAGE_KEY, serialized);
  cachedRaw = serialized;
  cachedStored = next;
  listeners.forEach((cb) => cb());
}

export function setListPreferences(next: ListPreferences) {
  const isMobile = getIsMobileSnapshot();
  const current = readStoredSnapshot();
  writeStoredPreferences({
    ...current,
    ...(isMobile ? { mobileMode: next.mode } : { desktopMode: next.mode }),
    pageSize: next.pageSize,
  });
}

export function useListPreferences() {
  const stored = React.useSyncExternalStore(
    subscribeStorage,
    readStoredSnapshot,
    () => DEFAULT_STORED
  );
  const isMobile = React.useSyncExternalStore(
    subscribeIsMobile,
    getIsMobileSnapshot,
    () => false
  );

  const preferences = React.useMemo<ListPreferences>(() => {
    const mode: ListDisplayMode = isMobile
      ? (stored.mobileMode ?? "infinite")
      : (stored.desktopMode ?? "pagination");
    return {
      mode,
      pageSize: stored.pageSize ?? DEFAULT_PREFERENCES.pageSize,
    };
  }, [isMobile, stored.desktopMode, stored.mobileMode, stored.pageSize]);

  const updatePreferences = React.useCallback(
    (patch: Partial<ListPreferences>) => {
      const current = readStoredSnapshot();
      const mobileNow = getIsMobileSnapshot();
      const next: StoredListPreferences = {
        ...current,
        pageSize: patch.pageSize ?? current.pageSize,
      };
      if (patch.mode) {
        if (mobileNow) {
          next.mobileMode = patch.mode;
        } else {
          next.desktopMode = patch.mode;
        }
      }
      writeStoredPreferences(next);
    },
    []
  );

  return { preferences, updatePreferences };
}

"use client";

import * as React from "react";

export type ListDisplayMode = "pagination" | "infinite";
export type PageSizeOption = 10 | 25 | 50;

export interface ListPreferences {
  mode: ListDisplayMode;
  pageSize: PageSizeOption;
}

const STORAGE_KEY = "ggm_cms_list_preferences";
const DEFAULT_PREFERENCES: ListPreferences = {
  mode: "pagination",
  pageSize: 10,
};

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: ListPreferences = DEFAULT_PREFERENCES;

function readPreferencesSnapshot(): ListPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = DEFAULT_PREFERENCES;
      return cachedParsed;
    }
    const parsed = JSON.parse(raw) as Partial<ListPreferences>;
    const mode: ListDisplayMode =
      parsed.mode === "infinite" ? "infinite" : "pagination";
    const pageSize: PageSizeOption =
      parsed.pageSize === 25 || parsed.pageSize === 50 ? parsed.pageSize : 10;
    cachedParsed = { mode, pageSize };
    return cachedParsed;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function subscribe(callback: () => void) {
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

export function setListPreferences(next: ListPreferences) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(next);
  window.localStorage.setItem(STORAGE_KEY, serialized);
  cachedRaw = serialized;
  cachedParsed = next;
  listeners.forEach((cb) => cb());
}

export function useListPreferences() {
  const preferences = React.useSyncExternalStore(
    subscribe,
    readPreferencesSnapshot,
    () => DEFAULT_PREFERENCES
  );

  const updatePreferences = React.useCallback(
    (patch: Partial<ListPreferences>) => {
      const current = readPreferencesSnapshot();
      setListPreferences({ ...current, ...patch });
    },
    []
  );

  return { preferences, updatePreferences };
}

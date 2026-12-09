"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  clearPrefs,
  coursesFromHash,
  defaultPrefs,
  getStorage,
  loadPrefs,
  MAX_COURSES,
  savePrefs,
  type Prefs,
  type StorageLike,
} from "./storage";

/**
 * A tiny external store for preferences, read through useSyncExternalStore so
 * the server render (defaults) and the restored client state never cause a
 * hydration mismatch.
 */
interface Store {
  term: string;
  validIds: Set<string>;
  storage: StorageLike | null;
  state: Prefs | null;
  server: Prefs;
  listeners: Set<() => void>;
}

let store: Store | null = null;

function getStore(term: string, validIds: Set<string>): Store {
  if (!store || store.term !== term) {
    store = { term, validIds, storage: null, state: null, server: defaultPrefs(term), listeners: new Set() };
  }
  return store;
}

function init(s: Store): Prefs {
  if (s.state) return s.state;
  s.storage = getStorage();
  let prefs = loadPrefs(s.storage, s.term);
  // A shared link (#ICS321-SWE363) adds its courses to whatever was saved.
  const shared = coursesFromHash(window.location.hash, s.validIds);
  if (shared.length) {
    prefs = { ...prefs, courses: [...new Set([...prefs.courses, ...shared])].slice(0, MAX_COURSES) };
  }
  s.state = prefs;
  return prefs;
}

function commit(s: Store, next: Prefs) {
  s.state = next;
  savePrefs(s.storage, next);
  s.listeners.forEach((l) => l());
}

export function usePrefs(term: string, validIds: Set<string>) {
  const s = getStore(term, validIds);
  const subscribe = useCallback(
    (cb: () => void) => {
      s.listeners.add(cb);
      return () => s.listeners.delete(cb);
    },
    [s],
  );
  const prefs = useSyncExternalStore(subscribe, () => init(s), () => s.server);
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);

  const update = useCallback((fn: (p: Prefs) => Prefs) => commit(s, fn(init(s))), [s]);

  const reset = useCallback(() => {
    clearPrefs(s.storage);
    const current = init(s);
    // Language and site theme are kept: resetting should not flip the page under the user.
    commit(s, { ...defaultPrefs(s.term), siteLang: current.siteLang, siteTheme: current.siteTheme });
  }, [s]);

  return { prefs, update, reset, hydrated, storageAvailable: hydrated ? s.storage !== null : true };
}

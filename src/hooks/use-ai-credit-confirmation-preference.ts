"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "profea.aiCredits.confirmBeforeGenerate";

function readStorage(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

let listeners: Array<() => void> = [];

function subscribe(callback: () => void): () => void {
  listeners.push(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners = listeners.filter((l) => l !== callback);
    window.removeEventListener("storage", callback);
  };
}

function emitChange() {
  listeners.forEach((l) => l());
}

export function useAiCreditConfirmationPreference() {
  const confirmBeforeGenerate = useSyncExternalStore(
    subscribe,
    readStorage,
    () => true,
  );

  const setConfirmBeforeGenerate = useCallback((value: boolean) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // localStorage unavailable — no persistence
    }
    emitChange();
  }, []);

  return { confirmBeforeGenerate, setConfirmBeforeGenerate };
}

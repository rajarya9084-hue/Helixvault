/**
 * localStorage persistence for HelixVault run history.
 * Guards cleanly against quota limits, private browsing restrictions, and
 * malformed JSON entries.
 */

import { HistoryRecord } from './types';

const STORAGE_KEY = 'helixvault_history_v1';
const MAX_RECORDS = 30;
export const MAX_INLINE_BYTES = 16 * 1024; // Only inline tiny files (<16 KB) into localStorage

export function loadHistory(): HistoryRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as HistoryRecord[];
  } catch {
    return [];
  }
}

export function saveHistory(records: HistoryRecord[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, MAX_RECORDS)));
    return true;
  } catch {
    // Quota exceeded: retry stripping inlineBase64 payloads so metadata is never lost
    try {
      const compact = records.slice(0, MAX_RECORDS).map(({ inlineBase64: _omit, ...rest }) => rest);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}


export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

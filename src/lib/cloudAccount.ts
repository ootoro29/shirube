import type { ShirubeDocument } from '@/types/shirube';

export interface CloudUser {
  name: string;
  email: string;
}

export interface CloudAccountState {
  user: CloudUser | null;
  adFree: boolean;
  /** Cloud storage quota in bytes (Free web tier: 20 MB, Pro tier: 500 MB) */
  storageQuotaBytes: number;
}

const ACCOUNT_STORAGE_KEY = 'shirube-cloud-account-v1';
export const FREE_CLOUD_QUOTA_BYTES = 20 * 1024 * 1024; // 20 MB
export const PRO_CLOUD_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB

export const DEFAULT_ACCOUNT_STATE: CloudAccountState = {
  user: null,
  adFree: false,
  storageQuotaBytes: FREE_CLOUD_QUOTA_BYTES,
};

export function loadAccountState(): CloudAccountState {
  if (typeof window === 'undefined') return DEFAULT_ACCOUNT_STATE;
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return DEFAULT_ACCOUNT_STATE;
    const parsed = JSON.parse(raw) as Partial<CloudAccountState>;
    return {
      user: parsed.user ?? null,
      adFree: Boolean(parsed.adFree),
      storageQuotaBytes:
        typeof parsed.storageQuotaBytes === 'number'
          ? parsed.storageQuotaBytes
          : FREE_CLOUD_QUOTA_BYTES,
    };
  } catch {
    return DEFAULT_ACCOUNT_STATE;
  }
}

export function saveAccountState(state: CloudAccountState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function estimateDocumentsBytes(docs: ShirubeDocument[]): number {
  try {
    return new Blob([JSON.stringify(docs)]).size;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

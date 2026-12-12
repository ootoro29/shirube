export type Locale = 'ja' | 'en';

const LOCALE_STORAGE_KEY = 'shirube:locale:v1';

export function detectDefaultLocale(): Locale {
  if (typeof window === 'undefined') return 'ja';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'ja' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  const navLang = (typeof navigator !== 'undefined' ? navigator.language : 'ja') || 'ja';
  return navLang.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function persistLocale(locale: Locale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage errors
  }
}

/**
 * Lightweight, zero-drift bilingual text picker.
 */
export function pickLocale(locale: Locale, ja: string, en: string): string {
  return locale === 'en' ? en : ja;
}

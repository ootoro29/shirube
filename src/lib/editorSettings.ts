export type KeyDisplayStyle = 'windows' | 'mac';

export interface EditorSettings {
  /** ショートカットキーの表記基準（既定: Windows = Ctrl / Alt） */
  keyDisplayStyle: KeyDisplayStyle;
  /** Ctrl+B, I, E, K, Shift+S, Shift+Q などの Markdown ショートカット */
  mdShortcuts: boolean;
  /** Enter での箇条書き・引用継続、Shift+Enter での強制改行、Tab インデント */
  listAndNewlineAssist: boolean;
  /** 改行記号（↵）および強制改行（··↵）の可視化 */
  showNewlines: boolean;
  /** \ 入力時の LaTeX コマンド・カスタムマクロ補完ポップアップ */
  latexAutocomplete: boolean;
  /** Markdown および LaTeX のリアルタイム構文エラー表示 */
  showLintErrors: boolean;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  keyDisplayStyle: 'windows',
  mdShortcuts: true,
  listAndNewlineAssist: true,
  showNewlines: false,
  latexAutocomplete: true,
  showLintErrors: true,
};

/**
 * Formats a shortcut label according to the user's preferred OS style (Windows default, or Mac).
 */
export function formatKey(
  combo: { mod?: boolean; alt?: boolean; shift?: boolean; key: string },
  style: KeyDisplayStyle = 'windows'
): string {
  if (style === 'mac') {
    const parts: string[] = [];
    if (combo.alt) parts.push('⌥');
    if (combo.shift) parts.push('⇧');
    if (combo.mod) parts.push('⌘');
    parts.push(combo.key);
    return parts.join('');
  }
  const parts: string[] = [];
  if (combo.mod) parts.push('Ctrl');
  if (combo.alt) parts.push('Alt');
  if (combo.shift) parts.push('Shift');
  parts.push(combo.key);
  return parts.join('+');
}

const SETTINGS_STORAGE_KEY = 'shirube-editor-settings-v1';

export function loadEditorSettings(): EditorSettings {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_EDITOR_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EditorSettings>;
    return {
      keyDisplayStyle:
        parsed.keyDisplayStyle === 'mac' ? 'mac' : 'windows',
      mdShortcuts: parsed.mdShortcuts ?? DEFAULT_EDITOR_SETTINGS.mdShortcuts,
      listAndNewlineAssist:
        parsed.listAndNewlineAssist ?? DEFAULT_EDITOR_SETTINGS.listAndNewlineAssist,
      showNewlines: parsed.showNewlines ?? DEFAULT_EDITOR_SETTINGS.showNewlines,
      latexAutocomplete:
        parsed.latexAutocomplete ?? DEFAULT_EDITOR_SETTINGS.latexAutocomplete,
      showLintErrors:
        parsed.showLintErrors ?? DEFAULT_EDITOR_SETTINGS.showLintErrors,
    };
  } catch {
    return DEFAULT_EDITOR_SETTINGS;
  }
}

export function saveEditorSettings(settings: EditorSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

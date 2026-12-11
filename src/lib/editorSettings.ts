export interface EditorSettings {
  /** Ctrl/Cmd+B, I, E, K, Shift+S, Shift+Q などの Markdown ショートカット */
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
  mdShortcuts: true,
  listAndNewlineAssist: true,
  showNewlines: false,
  latexAutocomplete: true,
  showLintErrors: true,
};

const SETTINGS_STORAGE_KEY = 'shirube-editor-settings-v1';

export function loadEditorSettings(): EditorSettings {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_EDITOR_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EditorSettings>;
    return {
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

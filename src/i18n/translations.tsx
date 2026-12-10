import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { EN, type TranslationDict } from './locales/en';
import { isUnknownGenre } from '../utils/gameMeta';
import { fillVars } from './format';
import { RU } from './locales/ru';
import { DE } from './locales/de';
import { ES } from './locales/es';
import { JA } from './locales/ja';
import { ZH } from './locales/zh';
import { SR } from './locales/sr';
import { FR } from './locales/fr';
import { IT } from './locales/it';
import { SETUP_STRINGS } from './locales/setup';
import { BIOS_STRINGS } from './biosStrings';
import { COLLECTION_STRINGS } from './collectionStrings';
import { LIBRARY_VIEW_STRINGS } from './libraryViewStrings';
import { ROM_DELETE_STRINGS } from './romDeleteStrings';
import { EDITOR_STRINGS } from './editorStrings';
import { SAVE_STRINGS } from './saveStrings';
import { BUILD_EXPORT_STRINGS } from './buildExportStrings';
import { ROM_CHECK_STRINGS } from './romCheckStrings';
import { TASK_STRINGS } from './taskStrings';
import { DONATE_STRINGS } from './donateStrings';
import { SETTINGS_STRINGS } from './settingsStrings';
import { SCOPE_STRINGS } from './scopeStrings';
import { SCRAPE_STRINGS } from './scrapeStrings';
import { GAME_DATA_STRINGS } from './gameDataStrings';
import { GROUP_STRINGS } from './groupStrings';
import { WIFI_STRINGS } from './wifiStrings';
import { SAVE_SYNC_STRINGS } from './saveSyncStrings';
import { ADD_TO_GROUP_STRINGS } from './addToGroupStrings';
import { PORTS_STRINGS } from './portsStrings';
import { GAME_LAUNCH_STRINGS } from './gameLaunchStrings';
import { MEDIA_VERSION_STRINGS } from './mediaVersionStrings';
import { SD_REPAIR_STRINGS } from './sdRepairStrings';
import { EXTRAS_STRINGS } from './extrasStrings';
import { TOOLS_HUB_STRINGS } from './toolsHubStrings';
import { BUILDS_GALLERY_STRINGS } from './buildsGalleryStrings';
import { STORAGE_STRINGS } from './storageStrings';
import { BUILD_UPDATE_STRINGS } from './buildUpdateStrings';
import { BUFFER_STRINGS } from './bufferStrings';
import { FILE_PLAN_STRINGS } from './filePlanStrings';
import { DE_MORE } from './locales/more/de';
import { ES_MORE } from './locales/more/es';
import { FR_MORE } from './locales/more/fr';
import { IT_MORE } from './locales/more/it';
import { JA_MORE } from './locales/more/ja';
import { SR_MORE } from './locales/more/sr';
import { ZH_MORE } from './locales/more/zh';

export type SupportedLanguage =
  | 'en'
  | 'de'
  | 'es'
  | 'ja'
  | 'zh'
  | 'ru'
  | 'sr'
  | 'fr'
  | 'it';

export interface LanguageMeta {
  code: SupportedLanguage;
  nativeLabel: string;
  shortCode: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'ru', nativeLabel: 'Русский', shortCode: 'RU' },
  { code: 'en', nativeLabel: 'English', shortCode: 'EN' },
  { code: 'de', nativeLabel: 'Deutsch', shortCode: 'DE' },
  { code: 'es', nativeLabel: 'Español', shortCode: 'ES' },
  { code: 'ja', nativeLabel: '日本語', shortCode: 'JA' },
  { code: 'zh', nativeLabel: '中文', shortCode: 'ZH' },
  { code: 'sr', nativeLabel: 'Srpski (latinica)', shortCode: 'SR' },
  { code: 'fr', nativeLabel: 'Français', shortCode: 'FR' },
  { code: 'it', nativeLabel: 'Italiano', shortCode: 'IT' },
];

export const LOCALE_MAP: Record<SupportedLanguage, string> = {
  ru: 'ru-RU',
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  ja: 'ja-JP',
  zh: 'zh-CN',
  sr: 'sr-Latn-RS',
  fr: 'fr-FR',
  it: 'it-IT',
};

const LANG_STORAGE_KEY = 'aegisrom_lang';

// Языки ОС от Go (своё окно WebView2, macOS WKWebView). Там navigator.language
// может не совпадать с языком системы, поэтому эти подсказки идут первыми.
// OS languages from Go (native WebView2 window, macOS WKWebView). navigator.language
// there may differ from the OS language, so these hints come first.
let systemLanguageHints: string[] = [];

export function setSystemLanguageHints(tags: string[]): void {
  systemLanguageHints = tags.filter((t) => typeof t === 'string' && t.trim() !== '');
}

/** Первый поддерживаемый язык из списка тегов BCP 47, иначе null. / First supported language among BCP 47 tags, else null. */
export function pickSupportedLanguage(tags: readonly string[]): SupportedLanguage | null {
  for (const raw of tags) {
    const base = String(raw).toLowerCase().split(/[-_]/)[0];
    if (SUPPORTED_LANGUAGES.some((l) => l.code === base)) {
      return base as SupportedLanguage;
    }
  }
  return null;
}

/**
 * Язык при запуске: сохранённый выбор → язык ОС → язык окна → английский.
 * Startup language: saved choice → OS language → window language → English.
 */
export function detectSystemLanguage(): SupportedLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as SupportedLanguage;
    }
  } catch {}
  try {
    const fromOs = pickSupportedLanguage(systemLanguageHints);
    if (fromOs) return fromOs;
    const fromWindow = pickSupportedLanguage(
      [
        ...(Array.isArray(navigator.languages) ? navigator.languages : []),
        navigator.language,
      ].filter(Boolean)
    );
    if (fromWindow) return fromWindow;
  } catch {}
  return 'en';
}

// Отдельные файлы строк (мастер настройки, BIOS) подмешиваются сюда.
// Separate string files (setup wizard, BIOS) are merged here.
const EN_ALL = { ...EN, ...SETUP_STRINGS.en, ...BIOS_STRINGS.en, ...COLLECTION_STRINGS.en, ...SAVE_STRINGS.en, ...BUILD_EXPORT_STRINGS.en, ...EDITOR_STRINGS.en, ...DONATE_STRINGS.en, ...LIBRARY_VIEW_STRINGS.en, ...SETTINGS_STRINGS.en, ...SCOPE_STRINGS.en, ...SCRAPE_STRINGS.en, ...GAME_DATA_STRINGS.en, ...GROUP_STRINGS.en, ...WIFI_STRINGS.en, ...SAVE_SYNC_STRINGS.en, ...ADD_TO_GROUP_STRINGS.en, ...MEDIA_VERSION_STRINGS.en, ...ROM_CHECK_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...PORTS_STRINGS.en, ...GAME_LAUNCH_STRINGS.en };

const DICTS: Record<SupportedLanguage, TranslationDict> = {
  ru: { ...RU, ...SETUP_STRINGS.ru, ...BIOS_STRINGS.ru, ...COLLECTION_STRINGS.ru, ...SAVE_STRINGS.ru, ...BUILD_EXPORT_STRINGS.ru, ...EDITOR_STRINGS.ru, ...DONATE_STRINGS.ru, ...LIBRARY_VIEW_STRINGS.ru, ...SETTINGS_STRINGS.ru, ...SCOPE_STRINGS.ru, ...SCRAPE_STRINGS.ru, ...GAME_DATA_STRINGS.ru, ...GROUP_STRINGS.ru, ...WIFI_STRINGS.ru, ...SAVE_SYNC_STRINGS.ru, ...ADD_TO_GROUP_STRINGS.ru, ...MEDIA_VERSION_STRINGS.ru, ...ROM_CHECK_STRINGS.ru, ...SD_REPAIR_STRINGS.ru, ...EXTRAS_STRINGS.ru, ...TOOLS_HUB_STRINGS.ru, ...STORAGE_STRINGS.ru, ...BUILD_UPDATE_STRINGS.ru, ...BUFFER_STRINGS.ru, ...ROM_DELETE_STRINGS.ru, ...FILE_PLAN_STRINGS.ru, ...TASK_STRINGS.ru, ...BUILDS_GALLERY_STRINGS.ru, ...PORTS_STRINGS.ru, ...GAME_LAUNCH_STRINGS.ru },
  en: EN_ALL,
  de: { ...DE, ...SETUP_STRINGS.de, ...BIOS_STRINGS.de, ...COLLECTION_STRINGS.de, ...EDITOR_STRINGS.de, ...DONATE_STRINGS.de, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...DE_MORE },
  es: { ...ES, ...SETUP_STRINGS.es, ...BIOS_STRINGS.es, ...COLLECTION_STRINGS.es, ...EDITOR_STRINGS.es, ...DONATE_STRINGS.es, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...ES_MORE },
  ja: { ...JA, ...SETUP_STRINGS.ja, ...BIOS_STRINGS.ja, ...COLLECTION_STRINGS.ja, ...EDITOR_STRINGS.ja, ...DONATE_STRINGS.ja, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...JA_MORE },
  zh: { ...ZH, ...SETUP_STRINGS.zh, ...BIOS_STRINGS.zh, ...COLLECTION_STRINGS.zh, ...EDITOR_STRINGS.zh, ...DONATE_STRINGS.zh, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...ZH_MORE },
  sr: { ...SR, ...SETUP_STRINGS.sr, ...BIOS_STRINGS.sr, ...COLLECTION_STRINGS.sr, ...EDITOR_STRINGS.sr, ...DONATE_STRINGS.sr, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...SR_MORE },
  fr: { ...FR, ...SETUP_STRINGS.fr, ...BIOS_STRINGS.fr, ...COLLECTION_STRINGS.fr, ...EDITOR_STRINGS.fr, ...DONATE_STRINGS.fr, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...FR_MORE },
  it: { ...IT, ...SETUP_STRINGS.it, ...BIOS_STRINGS.it, ...COLLECTION_STRINGS.it, ...EDITOR_STRINGS.it, ...DONATE_STRINGS.it, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en, ...TASK_STRINGS.en, ...BUILDS_GALLERY_STRINGS.en, ...IT_MORE },
};

let activeLangRuntime: SupportedLanguage = detectSystemLanguage();

export function getActiveLanguage(): SupportedLanguage {
  return activeLangRuntime;
}

export function getActiveLocale(): string {
  return LOCALE_MAP[activeLangRuntime] || 'en-US';
}

export function tStatic(key: string, fallback?: string): string {
  const dict = DICTS[activeLangRuntime] as Record<string, string>;
  return dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
}

export function tfStatic(
  key: string,
  vars?: Record<string, string | number>,
  fallback?: string
): string {
  const dict = DICTS[activeLangRuntime] as Record<string, string>;
  const txt = dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
  return fillVars(txt, vars, getActiveLocale());
}

export interface I18nContextValue {
  lang: SupportedLanguage;
  locale: string;
  setLang: (lang: SupportedLanguage) => void;
  t: (key: string, fallback?: string) => string;
  tf: (
    key: string,
    vars?: Record<string, string | number>,
    fallback?: string
  ) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  locale: 'en-US',
  setLang: () => {},
  t: (key, fallback) => (EN_ALL as Record<string, string>)[key] || fallback || key,
  tf: (key, vars, fallback) => {
    const txt = (EN_ALL as Record<string, string>)[key] || fallback || key;
    return fillVars(txt, vars, 'en-US');
  },
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<SupportedLanguage>(() => {
    const initial = detectSystemLanguage();
    activeLangRuntime = initial;
    return initial;
  });

  const setLang = useCallback((next: SupportedLanguage) => {
    activeLangRuntime = next;
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
      document.documentElement.lang = LOCALE_MAP[next] || next;
    } catch {}
  }, []);

  useEffect(() => {
    try {
      document.documentElement.lang = LOCALE_MAP[lang] || lang;
    } catch {}
  }, [lang]);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const dict = DICTS[lang] as Record<string, string>;
      return dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
    },
    [lang]
  );

  const tf = useCallback(
    (
      key: string,
      vars?: Record<string, string | number>,
      fallback?: string
    ): string => {
      const dict = DICTS[lang] as Record<string, string>;
      const txt = dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
      return fillVars(txt, vars, LOCALE_MAP[lang] || lang);
    },
    [lang]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        locale: LOCALE_MAP[lang] || 'en-US',
        setLang,
        t,
        tf,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

/**
 * Localizes genre strings extracted from catalogs or ROM metadata across all 9 languages.
 */
export function localizeGenre(rawGenre: string | undefined, t: (k: string, fb?: string) => string): string {
  // Пусто или заглушка старых версий — «Жанр неизвестен» (QA B6). / Empty or an old placeholder: "Genre unknown".
  if (isUnknownGenre(rawGenre)) return t('genre.unknown');
  const g = (rawGenre || '').trim().toLowerCase();
  if (g === 'прочее' || g === 'other' || g === 'arcade' || g === 'classic') {
    return t('genre.other', rawGenre);
  }
  if (g.includes('portmaster')) return t('genre.portmaster', rawGenre);
  if (g.includes('rpg') || g.includes('ролев')) return t('genre.rpg', rawGenre);
  if (g.includes('файтинг') || g.includes('fighting')) return t('genre.fighting', rawGenre);
  if (g.includes('гонк') || g.includes('racing')) return t('genre.racing', rawGenre);
  if (g.includes('платформ') || g.includes('platform')) return t('genre.platformer', rawGenre);
  if (g.includes('шутер') || g.includes('shooter')) return t('genre.shooter', rawGenre);
  if (g.includes('приключ') || g.includes('adventure')) return t('genre.adventure', rawGenre);
  if (g.includes('стратег') || g.includes('тактик') || g.includes('strategy') || g.includes('tactic')) {
    return t('genre.strategy', rawGenre);
  }
  if (g.includes('спорт') || g.includes('sport')) return t('genre.sports', rawGenre);
  if (g.includes('хоррор') || g.includes('выжив') || g.includes('horror') || g.includes('survival')) {
    return t('genre.horror', rawGenre);
  }
  if (g.includes('головолом') || g.includes('логик') || g.includes('puzzle')) {
    return t('genre.puzzle', rawGenre);
  }
  if (g.includes('экш') || g.includes('action') || g.includes('beat')) {
    return t('genre.action', rawGenre);
  }
  return rawGenre || t('genre.other');
}

export function localizeDifficulty(
  diff: string | undefined,
  t: (k: string, fb?: string) => string
): string {
  if (diff === 'easy_relax') return t('diff.easy_relax');
  if (diff === 'hardcore') return t('diff.hardcore');
  return t('diff.medium');
}

export function localizePresetCategory(
  category: string,
  t: (k: string, fb?: string) => string
): string {
  const c = category.toLowerCase();
  if (c.includes('возраст') || c.includes('age')) return t('preset.cat.age');
  if (c.includes('сложн') || c.includes('diff')) return t('preset.cat.difficulty');
  if (c.includes('аудитор') || c.includes('aud')) return t('preset.cat.audience');
  if (c.includes('жанр') || c.includes('genre')) return t('preset.cat.genre');
  if (c.includes('битност') || c.includes('bit')) return t('preset.cat.bitness');
  if (c.includes('поколен') || c.includes('gen')) return t('preset.cat.generation');
  if (c.includes('статус') || c.includes('status')) return t('preset.cat.status');
  return category;
}

// Имя базы в списке. Раньше имя сохранялось уже переведённым и со счётчиком («Библиотека ромов:
// AegisROM (14177 игр)»), а список дописывал счётчик ещё раз и не менял язык (QA B9, B11).
// Теперь сохранённое имя любого языка узнаём по шаблону и показываем на текущем языке без счётчика.
// Database name in the list. The name used to be saved already translated and with a counter, the
// list added the counter again and kept the old language (QA B9, B11). Now a saved name in any
// language is matched against the templates and shown in the current language without a counter.
const DB_NAME_KINDS = [
  { full: 'lib.scannedDbName', title: 'lib.scannedDbTitle', slot: 'folder' },
  { full: 'lib.fileDbName', title: 'lib.fileDbTitle', slot: 'file' },
  { full: 'lib.combinedDbName', title: 'lib.combinedDbTitle', slot: '' },
] as const;

let dbNamePatterns: { re: RegExp; title: string; slot: string }[] | null = null;

function buildDbNamePatterns() {
  const out: { re: RegExp; title: string; slot: string }[] = [];
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const dict of Object.values(DICTS) as Record<string, string>[]) {
    for (const kind of DB_NAME_KINDS) {
      for (const tpl of [dict[kind.full], dict[kind.title]]) {
        if (!tpl) continue;
        // Счётчик в скобках может повторяться: «(14177 игр) (14177 игр)». / The counter may repeat.
        const body = esc(tpl.replace(/\s*\(\{count\}[^)]*\)\s*$/, ''))
          .replace(/\\\{(?:folder|file)\\\}/, '(.*?)');
        out.push({ re: new RegExp(`^${body}(?:\\s*\\([\\d\\s.,\\u00a0\\u202f]+[^)]*\\))*\\s*$`), title: kind.title, slot: kind.slot });
      }
    }
  }
  return out;
}

export function localizeDbName(stored: string, t: (k: string) => string): string {
  if (!dbNamePatterns) dbNamePatterns = buildDbNamePatterns();
  for (const p of dbNamePatterns) {
    const m = p.re.exec(stored);
    if (!m) continue;
    const tpl = t(p.title);
    return p.slot ? tpl.split(`{${p.slot}}`).join(m[1] ?? '') : tpl;
  }
  return stored;
}

// Статусы ромов («✔ Распознан: 2Xtreme», «Готов к скрапингу») сохраняются в базе уже переведёнными
// на язык, который был при скане. Узнаём их по шаблонам всех языков и показываем на текущем (QA B11).
// ROM statuses are saved already translated to the language active at scan time. Match them against
// the templates of every language and show them in the current one (QA B11).
const STORED_STATUS_KEYS = [
  'app.scan.recognizedMedia',
  'app.scan.readyToScrape',
  'app.scan.mediaBoth',
  'app.scan.mediaCovered',
  'app.scan.numberedStatus',
  'app.scan.setReadyStatus',
  'app.lib.importedJsonStatus',
  'app.lib.importedXmlStatus',
  'lib.loadedFromFileStatus',
  'lib.addedFromSyncStatus',
  'lib.replacedFromSyncStatus',
  'lib.extraEditionStatus',
];

type StatusPattern = { re: RegExp; key: string; slots: string[] };
let statusPatterns: StatusPattern[] | null = null;
const statusCache = new Map<string, string>();

function buildStatusPatterns(): StatusPattern[] {
  const out: StatusPattern[] = [];
  const seen = new Set<string>();
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const dict of Object.values(DICTS) as Record<string, string>[]) {
    for (const key of STORED_STATUS_KEYS) {
      const tpl = dict[key];
      if (!tpl || seen.has(`${key}\u0000${tpl}`)) continue;
      seen.add(`${key}\u0000${tpl}`);
      const slots: string[] = [];
      const body = esc(tpl).replace(/\\\{(\w+)\\\}/g, (_w, name: string) => {
        slots.push(name);
        return '(.*?)';
      });
      out.push({ re: new RegExp(`^${body}$`, 's'), key, slots });
    }
  }
  return out;
}

export function localizeStoredStatus(
  stored: string | undefined,
  lang: SupportedLanguage,
  tf: (k: string, vars?: Record<string, string | number>) => string
): string {
  if (!stored) return '';
  const cacheKey = `${lang}\u0000${stored}`;
  const hit = statusCache.get(cacheKey);
  if (hit !== undefined) return hit;
  if (!statusPatterns) statusPatterns = buildStatusPatterns();
  let result = stored;
  for (const p of statusPatterns) {
    const m = p.re.exec(stored);
    if (!m) continue;
    const vars: Record<string, string> = {};
    p.slots.forEach((name, i) => (vars[name] = m[i + 1] ?? ''));
    result = tf(p.key, vars);
    break;
  }
  if (statusCache.size > 5000) statusCache.clear();
  statusCache.set(cacheKey, result);
  return result;
}

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { EN, type TranslationDict } from './locales/en';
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
import { DONATE_STRINGS } from './donateStrings';
import { SETTINGS_STRINGS } from './settingsStrings';
import { SCOPE_STRINGS } from './scopeStrings';
import { SCRAPE_STRINGS } from './scrapeStrings';
import { GAME_DATA_STRINGS } from './gameDataStrings';
import { GROUP_STRINGS } from './groupStrings';
import { WIFI_STRINGS } from './wifiStrings';
import { ADD_TO_GROUP_STRINGS } from './addToGroupStrings';
import { MEDIA_VERSION_STRINGS } from './mediaVersionStrings';
import { SD_REPAIR_STRINGS } from './sdRepairStrings';
import { EXTRAS_STRINGS } from './extrasStrings';
import { TOOLS_HUB_STRINGS } from './toolsHubStrings';
import { STORAGE_STRINGS } from './storageStrings';
import { BUILD_UPDATE_STRINGS } from './buildUpdateStrings';
import { BUFFER_STRINGS } from './bufferStrings';
import { FILE_PLAN_STRINGS } from './filePlanStrings';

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
const EN_ALL = { ...EN, ...SETUP_STRINGS.en, ...BIOS_STRINGS.en, ...COLLECTION_STRINGS.en, ...SAVE_STRINGS.en, ...BUILD_EXPORT_STRINGS.en, ...EDITOR_STRINGS.en, ...DONATE_STRINGS.en, ...LIBRARY_VIEW_STRINGS.en, ...SETTINGS_STRINGS.en, ...SCOPE_STRINGS.en, ...SCRAPE_STRINGS.en, ...GAME_DATA_STRINGS.en, ...GROUP_STRINGS.en, ...WIFI_STRINGS.en, ...ADD_TO_GROUP_STRINGS.en, ...MEDIA_VERSION_STRINGS.en, ...ROM_CHECK_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en };

const DICTS: Record<SupportedLanguage, TranslationDict> = {
  ru: { ...RU, ...SETUP_STRINGS.ru, ...BIOS_STRINGS.ru, ...COLLECTION_STRINGS.ru, ...SAVE_STRINGS.ru, ...BUILD_EXPORT_STRINGS.ru, ...EDITOR_STRINGS.ru, ...DONATE_STRINGS.ru, ...LIBRARY_VIEW_STRINGS.ru, ...SETTINGS_STRINGS.ru, ...SCOPE_STRINGS.ru, ...SCRAPE_STRINGS.ru, ...GAME_DATA_STRINGS.ru, ...GROUP_STRINGS.ru, ...WIFI_STRINGS.ru, ...ADD_TO_GROUP_STRINGS.ru, ...MEDIA_VERSION_STRINGS.ru, ...ROM_CHECK_STRINGS.ru, ...SD_REPAIR_STRINGS.ru, ...EXTRAS_STRINGS.ru, ...TOOLS_HUB_STRINGS.ru, ...STORAGE_STRINGS.ru, ...BUILD_UPDATE_STRINGS.ru, ...BUFFER_STRINGS.ru, ...ROM_DELETE_STRINGS.ru, ...FILE_PLAN_STRINGS.ru },
  en: EN_ALL,
  de: { ...DE, ...SETUP_STRINGS.de, ...BIOS_STRINGS.de, ...COLLECTION_STRINGS.de, ...EDITOR_STRINGS.de, ...DONATE_STRINGS.de, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  es: { ...ES, ...SETUP_STRINGS.es, ...BIOS_STRINGS.es, ...COLLECTION_STRINGS.es, ...EDITOR_STRINGS.es, ...DONATE_STRINGS.es, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  ja: { ...JA, ...SETUP_STRINGS.ja, ...BIOS_STRINGS.ja, ...COLLECTION_STRINGS.ja, ...EDITOR_STRINGS.ja, ...DONATE_STRINGS.ja, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  zh: { ...ZH, ...SETUP_STRINGS.zh, ...BIOS_STRINGS.zh, ...COLLECTION_STRINGS.zh, ...EDITOR_STRINGS.zh, ...DONATE_STRINGS.zh, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  sr: { ...SR, ...SETUP_STRINGS.sr, ...BIOS_STRINGS.sr, ...COLLECTION_STRINGS.sr, ...EDITOR_STRINGS.sr, ...DONATE_STRINGS.sr, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  fr: { ...FR, ...SETUP_STRINGS.fr, ...BIOS_STRINGS.fr, ...COLLECTION_STRINGS.fr, ...EDITOR_STRINGS.fr, ...DONATE_STRINGS.fr, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
  it: { ...IT, ...SETUP_STRINGS.it, ...BIOS_STRINGS.it, ...COLLECTION_STRINGS.it, ...EDITOR_STRINGS.it, ...DONATE_STRINGS.it, ...SCRAPE_STRINGS.en, ...SD_REPAIR_STRINGS.en, ...EXTRAS_STRINGS.en, ...TOOLS_HUB_STRINGS.en, ...STORAGE_STRINGS.en, ...BUILD_UPDATE_STRINGS.en, ...BUFFER_STRINGS.en, ...ROM_DELETE_STRINGS.en, ...FILE_PLAN_STRINGS.en },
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
  let txt = dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      txt = txt.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return txt;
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
    let txt = (EN_ALL as Record<string, string>)[key] || fallback || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        txt = txt.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return txt;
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
      let txt = dict?.[key] ?? (EN_ALL as Record<string, string>)[key] ?? fallback ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          txt = txt.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return txt;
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
  const g = (rawGenre || '').trim().toLowerCase();
  if (!g || g === 'прочее' || g === 'other' || g === 'arcade' || g === 'classic') {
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

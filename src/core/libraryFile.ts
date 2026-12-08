// Файл библиотеки aegisrom_db.json в папке пользователя — главный источник библиотеки.
// Раньше список игр жил только в кеше приложения (IndexedDB профиля окна в папке установки),
// а в папку писалось состояние сервера без игр. Поэтому после переустановки или смены места
// открывалась старая база из кеша, а файл в папке ничего не значил.
// Теперь: файл лежит там, куда указывает ядро путей (libraryDbDirFor: base/ единой папки или
// папка библиотеки), в нём игры (rows), ручные правки, группы и состояние (state). При доступе
// к папке библиотека загружается из файла, все изменения пишутся обратно.
//
// The library file aegisrom_db.json in the user's folder is the source of the library.
// The game list used to live only in the app cache (IndexedDB of the window profile in the install
// folder) while the folder got the server state without games. So after a reinstall or a new
// location the old cached library opened and the folder file meant nothing. Now the file sits where
// the path core says (base/ of the single folder or the library folder) and holds the games (rows),
// manual edits, groups and state. With folder access the library loads from it; changes go back.

import { LIBRARY_DB_FILE, type ActiveStorageLayout, type LibraryLayoutInfo } from './storage.ts';

export const LIBRARY_FILE_FORMAT = '0.7';

export interface LibraryFilePayload {
  app: 'AegisROM';
  /** Формат, который понимает «Открыть базу из файла». / Format the "Open database file" button reads. */
  aegisDatabaseFormat: string;
  databaseName: string;
  libraryPath: string;
  exportedAt: string;
  totalGames: number;
  rows: any[];
  manualEdits?: unknown;
  manualGroups?: unknown;
  state?: unknown;
  /** Компоновка базы (план 1.1): «Папки рядом» или «Консоль: ромы + медиа», корень, схема каталога.
   *  The library layout: single folder or separate folders, its root and catalog scheme. */
  layout?: LibraryLayoutInfo;
}

const SESSION_FIELDS = ['fileObj', 'manualFile', 'companionFiles', 'parentHandle', 'targetDirHandle'] as const;

export function isSessionOnlyUrl(u: unknown): boolean {
  return typeof u === 'string' && (u.startsWith('blob:') || u.startsWith('data:'));
}

function stripMedia(media: any): any {
  if (!media || typeof media !== 'object') return media;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(media)) if (!isSessionOnlyUrl(v)) out[k] = v;
  return out;
}

/** Строка без ссылок сеанса (файлы, папки, blob:). / A row without session references. */
export function toStoredRow<T extends Record<string, any>>(row: T): T {
  const out: Record<string, any> = { ...row };
  for (const f of SESSION_FIELDS) delete out[f];
  if (isSessionOnlyUrl(out.boxArtUrl)) delete out.boxArtUrl;
  if (isSessionOnlyUrl(out.videoUrl)) delete out.videoUrl;
  if (out.media) out.media = stripMedia(out.media);
  if (Array.isArray(out.discs)) out.discs = out.discs.map((d: any) => toStoredRow(d));
  return out as T;
}

export function buildLibraryFile(input: {
  name: string;
  libraryPath: string;
  rows: any[];
  manualEdits?: unknown;
  manualGroups?: unknown;
  state?: unknown;
  layout?: LibraryLayoutInfo;
  now?: Date;
}): LibraryFilePayload {
  const rows = input.rows.map((r) => toStoredRow(r));
  return {
    app: 'AegisROM',
    aegisDatabaseFormat: LIBRARY_FILE_FORMAT,
    databaseName: input.name,
    libraryPath: input.libraryPath,
    exportedAt: (input.now || new Date()).toISOString(),
    totalGames: rows.length,
    rows,
    manualEdits: input.manualEdits,
    manualGroups: input.manualGroups,
    state: input.state,
    ...(input.layout ? { layout: input.layout } : {}),
  };
}

export interface ParsedLibraryFile {
  /** Игры или null, если в файле их нет (старый файл только с состоянием). / Games, or null when absent. */
  rows: any[] | null;
  /** Состояние (records…) или null. / The state (records…), or null. */
  state: any | null;
  name: string;
  savedAt: string;
  /** Компоновка из файла или null (старый файл). / The layout stored in the file, or null. */
  layout: LibraryLayoutInfo | null;
  raw: any;
}

/**
 * Разбор файла библиотеки. Понимает новый формат, выгрузку «Сохранить базу» (rows) и старый
 * файл со состоянием сервера (records без rows).
 * Parses a library file: the new format, a "Save database" export (rows) and the old file with
 * the server state (records, no rows).
 */
export function parseLibraryFile(text: string): ParsedLibraryFile | null {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (Array.isArray(raw)) return { rows: raw, state: null, name: '', savedAt: '', layout: null, raw };
  if (!raw || typeof raw !== 'object') return null;
  const rows = Array.isArray(raw.rows) ? raw.rows : null;
  let state: any = null;
  if (raw.state && typeof raw.state === 'object') state = raw.state;
  else if (Array.isArray(raw.records)) {
    // Старый файл: всё состояние лежит в корне. / Old file: the whole state is at the top.
    const { exportedAt: _e, totalRoms: _t, manualEdits: _m, manualGroups: _g, ...rest } = raw;
    state = rest;
  }
  if (!rows && !state) return null;
  return {
    rows,
    state,
    name: typeof raw.databaseName === 'string' ? raw.databaseName : '',
    savedAt: String(raw.exportedAt || raw.lastSyncedAt || ''),
    layout: parseLayoutInfo(raw.layout),
    raw,
  };
}

function parseLayoutInfo(v: any): LibraryLayoutInfo | null {
  if (!v || typeof v !== 'object') return null;
  if (v.mode !== 'unified' && v.mode !== 'separate') return null;
  return {
    mode: v.mode,
    root: typeof v.root === 'string' ? v.root : '',
    ...(typeof v.catalogMode === 'string' ? { catalogMode: v.catalogMode } : {}),
  };
}

async function readText(dir: any, name: string): Promise<string | null> {
  try {
    const fh = await dir.getFileHandle(name);
    const f = await fh.getFile();
    return f.size > 0 ? await f.text() : null;
  } catch {
    return null;
  }
}

async function writeText(dir: any, name: string, text: string): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}

/** Файл библиотеки из папки или null. / The library file from a folder, or null. */
export async function readLibraryFile(dir: any): Promise<ParsedLibraryFile | null> {
  if (!dir) return null;
  const text = await readText(dir, LIBRARY_DB_FILE);
  return text ? parseLibraryFile(text) : null;
}

export async function writeLibraryFile(dir: any, payload: LibraryFilePayload): Promise<void> {
  await writeText(dir, LIBRARY_DB_FILE, JSON.stringify(payload));
}

// ---------- уборка корня единой папки / tidying the single-folder root ----------

/** Что раньше по ошибке создавалось в корне единой папки. / What used to be created in the root by mistake. */
export const STRAY_ROOT_MEDIA_DIRS = ['images', 'marquees', 'videos'] as const;

export interface TidyRootResult {
  /** Куда уехал лишний aegisrom_db.json из корня (имя в base/) или ''. / Where the stray root db went. */
  movedDb: string;
  /** Удалённые пустые папки. / Removed empty folders. */
  removedDirs: string[];
  /** Непустые лишние папки: не трогаем, сообщаем. / Non-empty stray folders: left alone, reported. */
  keptDirs: string[];
}

async function isEmptyDir(dir: any): Promise<boolean> {
  try {
    for await (const _ of dir.values()) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Убирает следы старых ошибок в единой папке:
 *  - aegisrom_db.json в корне (должен быть в base/): переносится в base/ (если там файла нет)
 *    или кладётся рядом как aegisrom_db.from-root.json;
 *  - пустые images/, marquees/, videos/ в корне и в roms/, пустые roms/roms: удаляются.
 * Непустые папки не трогаются. Метку и служебные папки не трогает.
 * Cleans up traces of old bugs in the single folder (see above). Non-empty folders stay.
 */
export async function tidyLayoutRoot(layout: ActiveStorageLayout): Promise<TidyRootResult> {
  const res: TidyRootResult = { movedDb: '', removedDirs: [], keptDirs: [] };
  const { root, dirs } = layout;
  const base = dirs.base;
  const strayDb = await readText(root, LIBRARY_DB_FILE);
  if (strayDb !== null && base && typeof root.removeEntry === 'function') {
    const inBase = await readText(base, LIBRARY_DB_FILE);
    const target = inBase === null ? LIBRARY_DB_FILE : 'aegisrom_db.from-root.json';
    try {
      await writeText(base, target, strayDb);
      await root.removeEntry(LIBRARY_DB_FILE);
      res.movedDb = target;
    } catch {}
  }
  const sweep = async (parent: any, names: readonly string[], label: string) => {
    if (!parent) return;
    for (const name of names) {
      let d: any = null;
      try {
        d = await parent.getDirectoryHandle(name);
      } catch {
        continue;
      }
      if (await isEmptyDir(d)) {
        try {
          await parent.removeEntry(name);
          res.removedDirs.push(`${label}${name}`);
        } catch {}
      } else {
        res.keptDirs.push(`${label}${name}`);
      }
    }
  };
  await sweep(root, STRAY_ROOT_MEDIA_DIRS, '');
  await sweep(dirs.roms, [...STRAY_ROOT_MEDIA_DIRS, 'roms'], 'roms/');
  return res;
}

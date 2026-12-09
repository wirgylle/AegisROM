// Где приложение держит свои данные и какой файл библиотеки открыт (индикатор в UI).
// Where the app keeps its data and which library file is open (UI indicator).
//
// Режим данных приходит от Go (/api/native/status → dataMode, appDir):
//   installed — %APPDATA%\AegisROM (установленная версия);
//   portable  — папка AegisROM-data рядом с exe (портабельная версия);
//   custom    — --data-dir / AEGISROM_DATA_DIR (отдельный профиль);
//   browser   — обычный браузер без Go (данные в профиле браузера).
// Файл библиотеки — aegisrom_db.json в папке из libraryDbDirFor (ядро путей, libraryFile.ts).

export type DataMode = 'installed' | 'portable' | 'custom' | 'browser';

export interface DataLocation {
  mode: DataMode;
  /** Папка данных приложения (кеш базы, настройки, профиль окна). / App data folder. */
  appDir: string;
  /** Файл библиотеки, прочитанный в этом сеансе, например «Games/base/aegisrom_db.json». */
  libraryFile: string;
}

let current: DataLocation = { mode: 'browser', appDir: '', libraryFile: '' };
const listeners = new Set<(l: DataLocation) => void>();

function emit() {
  for (const fn of listeners) fn(current);
}

export function getDataLocation(): DataLocation {
  return current;
}

export function subscribeDataLocation(fn: (l: DataLocation) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function normalizeDataMode(raw: unknown, native: boolean): DataMode {
  if (!native) return 'browser';
  return raw === 'portable' || raw === 'custom' ? raw : 'installed';
}

/** Ответ /api/native/status → режим и папка. / /api/native/status reply → mode and folder. */
export function applyNativeStatus(data: any): void {
  const native = data?.nativeDesktop === true;
  current = {
    ...current,
    mode: normalizeDataMode(data?.dataMode, native),
    appDir: native && typeof data?.appDir === 'string' ? data.appDir : '',
  };
  emit();
}

export function setLibraryFileLabel(label: string): void {
  if (current.libraryFile === label) return;
  current = { ...current, libraryFile: label };
  emit();
}

// ---- Какая база открывается при запуске. / Which database opens on start. ----

export const LAST_ACTIVE_DB_KEY = 'aegisrom_last_active_db';
/** Демо-базы, которые показываются, пока своей библиотеки нет. / Demo databases shown until a real library exists. */
export const DEMO_DB_IDS: readonly string[] = ['db_master_full', 'db_portable_retro'];

/**
 * База для открытия при запуске: последняя открытая (если есть), иначе база папки, иначе первая
 * своя база. Демо — только когда своих нет. Раньше открывалась первая база с >40 играми.
 * The database to open on start: the last opened one, else the folder database, else the first
 * own database. Demo only when there is no own one. It used to be the first one with >40 games.
 */
export function pickStartDb(dbs: Array<{ id: string; rows?: unknown[] }>, lastId: string | null): string | null {
  if (!dbs.length) return null;
  const own = dbs.filter((d) => !DEMO_DB_IDS.includes(d.id) && (d.rows?.length || 0) > 0);
  if (lastId && dbs.some((d) => d.id === lastId) && (own.length === 0 || own.some((d) => d.id === lastId))) return lastId;
  const folder = own.find((d) => d.id === 'db_scanned_live');
  if (folder) return folder.id;
  if (own.length) return own[0].id;
  return dbs[0].id;
}

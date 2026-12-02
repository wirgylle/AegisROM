// Режим хранения «Единая папка»: одна корневая папка со служебными подпапками.
//   roms/    ромы (внутри по консолям или «битность → консоль», схема = настройка catalogMode)
//   media/   медиа с той же иерархией, что и roms/ (media/snes/images/…)
//   bios/    BIOS
//   emuls/   эмуляторы
//   base/    файл библиотеки aegisrom_db.json
//   data/    файлы хешей (DAT No-Intro / Redump)
//   export/  папка по умолчанию для выгрузки сборок
//   themes/  кеш скачанных тем для консолей
//   tools/   внешние утилиты (chdman и т.п.), ищутся здесь первыми
// Режим «Отдельные папки» (как было раньше) не меняется: все функции ниже без активной
// раскладки возвращают исходную папку.
//
// "Single folder" storage mode: one root folder with service subfolders (see above).
// media/ mirrors the roms/ tree. The "Separate folders" mode (the old behaviour) is unchanged:
// without an active layout every function below returns the folder it was given.

export type StorageMode = 'separate' | 'unified';

export const LAYOUT_DIR_IDS = ['roms', 'media', 'bios', 'emuls', 'base', 'data', 'export', 'themes', 'tools'] as const;
export type LayoutDirId = (typeof LAYOUT_DIR_IDS)[number];

/** Файл-метка в корне. / Marker file in the root. */
export const LAYOUT_MARKER_FILE = 'aegisrom-layout.json';
/** Ключ сохранённой корневой папки в IndexedDB. / IndexedDB key of the saved root folder. */
export const AEGIS_ROOT_HANDLE_KEY = 'aegis_root';
/** Имя файла библиотеки (в base/). / Library file name (inside base/). */
export const LIBRARY_DB_FILE = 'aegisrom_db.json';

export interface LayoutMarker {
  app: 'AegisROM';
  layout: 1;
  catalogMode: string;
  createdAt: string;
  dirs: LayoutDirId[];
}

export function buildLayoutMarker(catalogMode: string, now: Date = new Date()): LayoutMarker {
  return { app: 'AegisROM', layout: 1, catalogMode, createdAt: now.toISOString(), dirs: [...LAYOUT_DIR_IDS] };
}

export function parseLayoutMarker(text: string): LayoutMarker | null {
  try {
    const m = JSON.parse(text);
    if (!m || m.app !== 'AegisROM' || m.layout !== 1) return null;
    return {
      app: 'AegisROM',
      layout: 1,
      catalogMode: typeof m.catalogMode === 'string' ? m.catalogMode : '',
      createdAt: typeof m.createdAt === 'string' ? m.createdAt : '',
      dirs: [...LAYOUT_DIR_IDS],
    };
  } catch {
    return null;
  }
}

/** Служебная ли это папка раскладки (кроме roms). / Whether this is a layout service folder (not roms). */
export function isLayoutServiceDirName(name: string): boolean {
  const low = String(name || '').toLowerCase();
  return low !== 'roms' && (LAYOUT_DIR_IDS as readonly string[]).includes(low);
}

export type LayoutHandles = Record<LayoutDirId, any>;

export interface ActiveStorageLayout {
  root: any;
  dirs: LayoutHandles;
  marker: LayoutMarker | null;
}

async function readMarker(root: any): Promise<LayoutMarker | null> {
  try {
    const fh = await root.getFileHandle(LAYOUT_MARKER_FILE);
    return parseLayoutMarker(await (await fh.getFile()).text());
  } catch {
    return null;
  }
}

/** Есть ли в папке метка единой папки. / Whether the folder carries the single-folder marker. */
export async function hasLayoutMarker(root: any): Promise<boolean> {
  return Boolean(root && (await readMarker(root)));
}

/**
 * Создаёт недостающие папки и метку. Существующее не трогает.
 * Creates missing folders and the marker. Leaves what exists alone.
 */
export async function ensureStorageLayout(
  root: any,
  catalogMode: string
): Promise<{ layout: ActiveStorageLayout; created: LayoutDirId[] }> {
  const dirs = {} as LayoutHandles;
  const created: LayoutDirId[] = [];
  for (const id of LAYOUT_DIR_IDS) {
    let h: any = null;
    try {
      h = await root.getDirectoryHandle(id);
    } catch {
      h = await root.getDirectoryHandle(id, { create: true });
      created.push(id);
    }
    dirs[id] = h;
  }
  let marker = await readMarker(root);
  if (!marker || marker.catalogMode !== catalogMode) {
    marker = { ...buildLayoutMarker(catalogMode), createdAt: marker?.createdAt || new Date().toISOString() };
    const fh = await root.getFileHandle(LAYOUT_MARKER_FILE, { create: true });
    const w = await fh.createWritable();
    await w.write(JSON.stringify(marker, null, 2));
    await w.close();
  }
  return { layout: { root, dirs, marker }, created };
}

/**
 * Открывает уже созданную раскладку без записи. null, если нет roms/ или метки.
 * Opens an existing layout without writing. null when roms/ or the marker is missing.
 */
export async function openStorageLayout(root: any): Promise<ActiveStorageLayout | null> {
  if (!root) return null;
  const marker = await readMarker(root);
  if (!marker) return null;
  const dirs = {} as LayoutHandles;
  for (const id of LAYOUT_DIR_IDS) {
    try {
      dirs[id] = await root.getDirectoryHandle(id);
    } catch {
      if (id === 'roms') return null;
      try {
        dirs[id] = await root.getDirectoryHandle(id, { create: true });
      } catch {
        dirs[id] = null;
      }
    }
  }
  return { root, dirs, marker };
}

// ---------- активная раскладка / the active layout ----------

let active: ActiveStorageLayout | null = null;
const listeners = new Set<() => void>();
const mediaDirCache = new Map<string, any>();

export function setActiveStorageLayout(layout: ActiveStorageLayout | null): void {
  active = layout;
  mediaDirCache.clear();
  listeners.forEach((fn) => fn());
}

export function getActiveStorageLayout(): ActiveStorageLayout | null {
  return active;
}

export function subscribeStorageLayout(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Папка раскладки или null в режиме «Отдельные папки». / A layout folder, or null in separate mode. */
export function layoutDir(id: LayoutDirId): any | null {
  return active?.dirs[id] || null;
}

/** Опции для showDirectoryPicker: открыть в папке раскладки. / showDirectoryPicker options: start in a layout folder. */
export function pickerStartIn(id: LayoutDirId, opts: Record<string, unknown> = {}): Record<string, unknown> {
  const dir = layoutDir(id);
  return dir ? { ...opts, startIn: dir } : opts;
}

/** Папка для файла библиотеки: base/ или та, что дали. / Folder for the library file: base/ or the given one. */
export function libraryDbDirFor(handle: any): any {
  return layoutDir('base') || handle;
}

/** Путь медиа для папки рома: тот же путь под media/. / Media path for a ROM folder: the same path under media/. */
export function mirrorMediaSegments(romSegments: string[]): string[] {
  return romSegments.filter((s) => s && s !== '.' && s !== '..');
}

/**
 * Папка, где лежит медиа рома из romDir. В единой папке — media/<путь romDir от roms/>,
 * иначе сама romDir (медиа рядом с ромом, как раньше). Без create и без зеркальной папки
 * возвращает romDir, чтобы старое медиа рядом с ромом продолжало находиться.
 * The folder holding media for ROMs in romDir. In single-folder mode media/<romDir path
 * under roms/>, otherwise romDir itself (media next to the ROM, as before). Without create
 * and with no mirror folder yet it returns romDir, so old media next to ROMs is still found.
 */
export async function mediaHomeFor(romDir: any, opts: { create?: boolean } = {}): Promise<any> {
  const layout = active;
  if (!layout || !romDir || !layout.dirs.media || !layout.dirs.roms) return romDir;
  let segs: string[] | null = null;
  try {
    segs = typeof layout.dirs.roms.resolve === 'function' ? await layout.dirs.roms.resolve(romDir) : null;
  } catch {
    segs = null;
  }
  if (!segs) return romDir;
  const path = mirrorMediaSegments(segs);
  const key = path.join('/').toLowerCase();
  const cached = mediaDirCache.get(key);
  if (cached) return cached;
  let cur = layout.dirs.media;
  try {
    for (const seg of path) cur = await cur.getDirectoryHandle(seg, opts.create ? { create: true } : undefined);
  } catch {
    return romDir;
  }
  mediaDirCache.set(key, cur);
  return cur;
}

/** Корень для скана: в единой папке это roms/. / Scan root: roms/ in single-folder mode. */
export async function scanRootFor(handle: any): Promise<any> {
  const layout = active;
  if (!layout || !handle) return handle;
  try {
    if (typeof layout.root.isSameEntry === 'function' && (await layout.root.isSameEntry(handle))) {
      return layout.dirs.roms;
    }
  } catch {}
  return handle;
}

// ---------- кеш тем в themes/ / the theme cache in themes/ ----------

/** Имя файла кеша темы: «Название.ключ.zip». / Theme cache file name: "Name.key.zip". */
export function themeCacheFileName(key: string, label = ''): string {
  const safe = String(label)
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return safe ? `${safe}.${key}.zip` : `${key}.zip`;
}

function isThemeCacheFileFor(name: string, key: string): boolean {
  const low = name.toLowerCase();
  const k = key.toLowerCase();
  return low === `${k}.zip` || low.endsWith(`.${k}.zip`);
}

/** Архив темы из themes/ или null. / A theme archive from themes/, or null. */
export async function readThemeCache(key: string): Promise<Uint8Array | null> {
  const dir = layoutDir('themes');
  if (!dir || !key) return null;
  try {
    for await (const entry of dir.values()) {
      if (entry.kind !== 'file' || !isThemeCacheFileFor(entry.name, key)) continue;
      const file = await entry.getFile();
      if (file.size > 0) return new Uint8Array(await file.arrayBuffer());
    }
  } catch {}
  return null;
}

/** Кладёт архив темы в themes/ (если его там нет). / Stores a theme archive in themes/ (unless it is there). */
export async function writeThemeCache(key: string, label: string, bytes: Uint8Array | ArrayBuffer): Promise<boolean> {
  const dir = layoutDir('themes');
  if (!dir || !key) return false;
  if (await readThemeCache(key)) return false;
  try {
    const fh = await dir.getFileHandle(themeCacheFileName(key, label), { create: true });
    const w = await fh.createWritable();
    await w.write(bytes);
    await w.close();
    return true;
  } catch {
    return false;
  }
}

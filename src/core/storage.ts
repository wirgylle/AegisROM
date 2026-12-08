// ЯДРО ПУТЕЙ AegisROM. Единственное место, где решается, где лежат ромы, медиа, файл библиотеки
// и служебные папки. Кнопки, мастер, скан, скраппер, сборки и перенос не собирают пути сами,
// а вызывают функции отсюда (см. docs/core-paths.md):
//   romsRootFor        — корень ромов (roms/ единой папки или выбранная папка)
//   libraryDbDirFor    — папка файла библиотеки (base/ или папка библиотеки)
//   mediaHomeFor       — где лежит медиа рома (media/<путь от roms/> или рядом с ромом)
//   mediaSearchDirsFor — где искать медиа рома (зеркало в media/ и старое место рядом с ромом)
//   mediaWriteDirFor   — куда писать медиа рома (null: ром вне хранилища, писать нельзя)
//   resolvePickedFolder — что делать с папкой, выбранной пользователем (корень единой папки → roms/)
//   isInsideActiveLayout, tidyLayoutRoot — проверка и уборка мусора в корне
// PATH CORE of AegisROM: the one place that decides where ROMs, media, the library file and the
// service folders live. Buttons, the wizard, scan, scraper, builds and moves call these functions
// instead of building paths themselves (see docs/core-paths.md).
//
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
  pathLayoutCache.clear();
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

// ---------- запрет записи без корня базы / no writes without the library root ----------
// Решение Valentin (2026-12-08, план 1.1): база «Папки рядом», а корень в сеансе не включён (нет доступа) —
// файловые операции запрещены с понятным сообщением, а не идут молча как «отдельные папки».
// A "folders side by side" library whose root is not switched on in this session: file operations are
// refused with a clear message instead of silently running as separate folders.

let layoutBlockCheck: (() => string | null) | null = null;

/** App сообщает, почему запись запрещена (имя корня) или null. / App registers why writes are refused. */
export function setLayoutWriteGuard(fn: (() => string | null) | null): void {
  layoutBlockCheck = fn;
  mediaDirCache.clear();
}

/** Имя недоступного корня базы, если запись сейчас запрещена, иначе null. / The unavailable root, or null. */
export function layoutWriteBlocked(): string | null {
  if (active) return null;
  try {
    return layoutBlockCheck ? layoutBlockCheck() : null;
  } catch {
    return null;
  }
}

/** Компоновка базы для записи в aegisrom_db.json. / The library layout stored in aegisrom_db.json. */
export interface LibraryLayoutInfo {
  mode: StorageMode;
  /** Имя корня (единая папка) или папки библиотеки. / The root (single folder) or library folder name. */
  root: string;
  catalogMode?: string;
}

/** Компоновка текущей базы: единая папка — по активной раскладке. / The current library layout. */
export function currentLibraryLayout(libraryName: string, catalogMode?: string): LibraryLayoutInfo {
  if (active) return { mode: 'unified', root: String(active.root?.name || ''), catalogMode: active.marker?.catalogMode || catalogMode };
  return { mode: 'separate', root: libraryName, ...(catalogMode ? { catalogMode } : {}) };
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


// ---------- «Отдельные папки»: медиа в <консоль>/media / separate folders: media in <console>/media ----------
// Решение Valentin (2026-12-08): схема хранения базы не зависит от прошивок. В «Отдельных папках» медиа
// лежит в <папка консоли>/media/<вид>/… (D:\Roms\psx\media), вложенные папки ромов (hackroms, папки
// многодисковых) — media/<их путь>. Раскладки устройств (images/, marquees/ рядом с ромами) делает
// только выгрузка сборки.
// Valentin's decision: the library layout does not depend on firmware. In separate folders media lives in
// <console folder>/media/<kind>/…; device layouts are produced only by the build export.

export const SEPARATE_MEDIA_DIR = 'media';

let separateRomsRoot: (() => any | null) | null = null;
let consoleNameOf: ((name: string) => string | null) | null = null;

/** App сообщает корень ромов библиотеки и консоль по имени папки. / App registers the ROM root and console names. */
export function setSeparateMediaResolvers(romsRoot: (() => any | null) | null, consoleOf: ((name: string) => string | null) | null): void {
  separateRomsRoot = romsRoot;
  consoleNameOf = consoleOf;
  mediaDirCache.clear();
}

/** Папка консоли для папки рома и путь рома внутри неё. / The console folder for a ROM folder and the rest of the path. */
async function separateConsoleOf(romDir: any): Promise<{ consoleDir: any; rest: string[] } | null> {
  const root = separateRomsRoot?.() || null;
  const isConsole = (n: string) => Boolean(consoleNameOf && consoleNameOf(String(n || '').toLowerCase()));
  const segs = root ? await resolveUnder(root, romDir) : null;
  if (root && segs) {
    let idx = -2;
    for (let i = segs.length - 1; i >= 0; i--) {
      if (isConsole(segs[i])) {
        idx = i;
        break;
      }
    }
    if (idx === -2 && isConsole(root.name)) idx = -1;
    if (idx > -2) {
      let cur = root;
      try {
        for (let i = 0; i <= idx; i++) cur = await cur.getDirectoryHandle(segs[i]);
        return { consoleDir: cur, rest: segs.slice(idx + 1) };
      } catch {}
    }
  }
  // Консоль не найдена: папка рома сама папка консоли, только если её имя — консоль (или имена консолей
  // не заданы). Иначе места по компоновке нет — не писать (00-storage-order, 0.3 п.3).
  // No console found: the ROM folder is the console only when its name is one; otherwise there is no place.
  if (consoleNameOf && !isConsole(romDir?.name)) return null;
  return { consoleDir: romDir, rest: [] };
}

/** <консоль>/media/<путь>: с create создаётся, без create — null, если её нет. / <console>/media/<path>. */
async function separateMediaHome(romDir: any, create: boolean): Promise<any | null> {
  const found = await separateConsoleOf(romDir);
  if (!found) return null;
  const { consoleDir, rest } = found;
  const path = [SEPARATE_MEDIA_DIR, ...mirrorMediaSegments(rest)];
  const key = `sep|${create ? 1 : 0}|${typeof consoleDir?.path === 'string' ? consoleDir.path : ''}|${String(consoleDir?.name || '')}|${path.join('/')}`.toLowerCase();
  if (typeof consoleDir?.path === 'string' && consoleDir.path) {
    const hit = mediaDirCache.get(key);
    if (hit) return hit;
  }
  let cur = consoleDir;
  try {
    for (const seg of path) cur = await cur.getDirectoryHandle(seg, create ? { create: true } : undefined);
  } catch {
    return null;
  }
  if (typeof consoleDir?.path === 'string' && consoleDir.path) mediaDirCache.set(key, cur);
  return cur;
}

/** Путь медиа для папки рома: тот же путь под media/. / Media path for a ROM folder: the same path under media/. */
export function mirrorMediaSegments(romSegments: string[]): string[] {
  return romSegments.filter((s) => s && s !== '.' && s !== '..');
}

// ---------- компоновка по самой папке / the layout from the folder itself ----------
// Компоновка — свойство базы, а не сеанса (00-storage-order, правило Valentin 2026-12-08). Если ром лежит
// в <корень>/roms/…, а у корня есть метка aegisrom-layout.json, медиа идёт в <корень>/media/<тот же путь>,
// даже когда единая папка в сеансе не включилась. Так медиа больше не уезжает рядом с ромом.
// The layout belongs to the library, not the session: a ROM under <root>/roms/… with the marker in <root>
// gets its media in <root>/media/<same path> even when the single folder is not switched on in this session.

/** Родительская папка: у своего окна — по пути, у памяти тестов — parent. / The parent folder, when it can be known. */
export async function parentDirOf(dir: any): Promise<any | null> {
  if (!dir) return null;
  if (dir.parent && typeof dir.parent === 'object' && dir.parent.kind === 'directory') return dir.parent;
  if (dir.__aegisNativeFs && typeof dir.path === 'string' && dir.path) {
    const p = dir.path.replace(/[\\/]+$/, '');
    const cut = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
    if (cut <= 0) return null;
    let parentPath = p.slice(0, cut);
    if (/^[A-Za-z]:$/.test(parentPath)) parentPath += '\\';
    const name = parentPath.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || parentPath;
    try {
      const Ctor = dir.constructor;
      return new Ctor(parentPath, name);
    } catch {
      return null;
    }
  }
  return null;
}

const MAX_LAYOUT_CLIMB = 12;
const pathLayoutCache = new Map<string, Promise<{ root: any; segs: string[] } | null>>();

/**
 * Корень единой папки, в roms/ которой лежит romDir, и путь от roms/. null — не видно или не единая папка.
 * The single-folder root whose roms/ holds romDir, and the path under roms/. null when unknown.
 */
export async function layoutRootOfDir(romDir: any): Promise<{ root: any; segs: string[] } | null> {
  if (!romDir) return null;
  const key = typeof romDir.path === 'string' && romDir.path ? romDir.path.replace(/\\/g, '/').toLowerCase() : '';
  if (key) {
    const hit = pathLayoutCache.get(key);
    if (hit) return hit;
  }
  const run = (async () => {
    const names: string[] = [];
    let cur: any = romDir;
    for (let i = 0; i < MAX_LAYOUT_CLIMB && cur; i++) {
      const parent = await parentDirOf(cur);
      if (!parent) return null;
      if (String(cur.name || '').toLowerCase() === 'roms' && (await readMarker(parent))) {
        return { root: parent, segs: names.reverse() };
      }
      names.push(String(cur.name || ''));
      cur = parent;
    }
    return null;
  })().catch(() => null);
  if (key) pathLayoutCache.set(key, run);
  return run;
}

/** media/<segs> корня: с create создаётся, иначе null, если нет. / <root>/media/<segs>. */
async function mediaUnderRoot(root: any, segs: string[], create: boolean): Promise<any | null> {
  let cur = root;
  try {
    for (const seg of ['media', ...mirrorMediaSegments(segs)]) {
      cur = await cur.getDirectoryHandle(seg, create ? { create: true } : undefined);
    }
    return cur;
  } catch {
    return null;
  }
}

/** Путь romDir от roms/ активной единой папки или null. / romDir path under the active roms/, or null. */
async function activeRomsSegs(romDir: any): Promise<string[] | null> {
  const layout = active;
  if (!layout || !layout.dirs.roms || !layout.dirs.media) return null;
  return resolveUnder(layout.dirs.roms, romDir);
}

/**
 * Папка медиа рома по компоновке базы. Никогда не папка рома.
 * Единая папка: media/<путь от roms/>; ром в roms/ другой единой папки (метка у корня) — её media/;
 * отдельные папки: <консоль>/media/<путь>. null — места по компоновке нет (или нет папки без create).
 * The ROM media folder by the library layout. Never the ROM folder itself; null when there is none.
 */
async function layoutMediaDir(romDir: any, create: boolean): Promise<any | null> {
  if (!romDir) return null;
  // Корень базы «Папки рядом» не включён: писать некуда. / The single-folder root is off: nowhere to write.
  if (create && layoutWriteBlocked()) return null;
  const layout = active;
  const segs = await activeRomsSegs(romDir);
  if (layout && segs) {
    const path = mirrorMediaSegments(segs);
    const key = `${create ? 'c' : 'r'}|${path.join('/').toLowerCase()}`;
    const cached = mediaDirCache.get(key);
    if (cached) return cached;
    let cur = layout.dirs.media;
    try {
      for (const seg of path) cur = await cur.getDirectoryHandle(seg, create ? { create: true } : undefined);
    } catch {
      return null;
    }
    mediaDirCache.set(key, cur);
    return cur;
  }
  const byPath = await layoutRootOfDir(romDir);
  if (byPath) return mediaUnderRoot(byPath.root, byPath.segs, create);
  if (layout) return null; // единая папка включена, а ром вне её roms/ — не пишем / outside the active roms/
  return separateMediaHome(romDir, create);
}

/**
 * Папка, где лежит медиа рома из romDir (для чтения). Без папки медиа по компоновке возвращает
 * romDir, чтобы старое медиа рядом с ромом находилось. С create — только папка по компоновке или null:
 * писать в папку рома нельзя (00-storage-order, 0.3 п.3).
 * Where the media of ROMs in romDir lives (for reading): romDir when there is no layout media folder,
 * so old media next to ROMs is still found. With create: only the layout folder, or null.
 */
export async function mediaHomeFor(romDir: any, opts: { create?: boolean } = {}): Promise<any> {
  if (!romDir) return romDir;
  const dir = await layoutMediaDir(romDir, Boolean(opts.create));
  if (dir) return dir;
  return opts.create ? null : romDir;
}

/** Путь папки относительно другой или null, если она не внутри. / A folder path under another, or null. */
async function resolveUnder(parent: any, child: any): Promise<string[] | null> {
  if (!parent || !child) return null;
  try {
    if (typeof parent.isSameEntry === 'function' && (await parent.isSameEntry(child))) return [];
  } catch {}
  try {
    return typeof parent.resolve === 'function' ? await parent.resolve(child) : null;
  } catch {
    return null;
  }
}

/** Корень ромов: roms/ единой папки, иначе данная папка. / ROM root: the single-folder roms/, else the given one. */
export function romsRootFor(fallback: any): any {
  return layoutDir('roms') || fallback || null;
}

/** Лежит ли папка внутри активной единой папки. / Whether a folder sits inside the active single folder. */
export async function isInsideActiveLayout(dir: any): Promise<boolean> {
  const layout = active;
  if (!layout || !dir) return false;
  return (await resolveUnder(layout.root, dir)) !== null;
}

/**
 * Где искать медиа рома: сначала зеркало в media/, затем рядом с ромом (старые библиотеки,
 * Skraper). Без единой папки — только папка рома.
 * Where to look for a ROM's media: the media/ mirror first, then next to the ROM (old libraries,
 * Skraper). Without a single folder only the ROM folder.
 */
export async function mediaSearchDirsFor(romDir: any): Promise<any[]> {
  if (!romDir) return [];
  const home = await mediaHomeFor(romDir);
  if (!home || home === romDir) return [romDir];
  return [home, romDir];
}

/**
 * Куда писать медиа рома: только папка по компоновке базы (media/<путь от roms/> единой папки или
 * <консоль>/media отдельных папок). Места нет (ром вне roms/, консоль не понять) — null: не писать.
 * Запасного места «рядом с ромом» нет.
 * Where to write a ROM's media: only the library layout folder. null when there is none: do not write.
 */
export async function mediaWriteDirFor(romDir: any): Promise<any | null> {
  return layoutMediaDir(romDir, true);
}

/**
 * Папка медиа рома для записи и проверки «уже на месте» без подмены на папку рома.
 * С create создаётся, без create null, если её ещё нет; места по компоновке нет — null.
 * The ROM media folder for writing and the "already there" check, never the ROM folder.
 */
export async function mediaMirrorDirFor(romDir: any, create: boolean): Promise<any | null> {
  return layoutMediaDir(romDir, create);
}

/** Ром вне roms/ активной единой папки и вне любой другой единой папки. / A ROM outside any roms/. */
export async function isOutsideLayoutRoms(romDir: any): Promise<boolean> {
  const layout = active;
  if (!layout || !layout.dirs.roms || !layout.dirs.media || !romDir) return false;
  if ((await activeRomsSegs(romDir)) !== null) return false;
  return (await layoutRootOfDir(romDir)) === null;
}

/**
 * Папка, которую выбрал пользователь. Если в ней метка единой папки (или это корень активной),
 * работаем с её roms/ и возвращаем раскладку, чтобы её включить. Иначе — сама папка.
 * A folder the user picked. With the single-folder marker (or the active root) we work in its
 * roms/ and return the layout so it gets switched on. Otherwise the folder itself.
 */
export async function resolvePickedFolder(handle: any): Promise<{ dir: any; layout: ActiveStorageLayout | null }> {
  if (!handle) return { dir: handle, layout: null };
  const cur = active;
  if (cur) {
    const segs = await resolveUnder(cur.root, handle);
    if (segs && segs.length === 0) return { dir: cur.dirs.roms, layout: cur };
  }
  const opened = await openStorageLayout(handle);
  if (opened) return { dir: opened.dirs.roms, layout: opened };
  return { dir: handle, layout: null };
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

// ---------------------------------------------------------------------------------------------
// Служебные данные приложения в единой папке: base/<вид>/<путь от roms/ или media/>.
// Раньше они лежали скрытыми папками в roms/ и media/ (.aegis-saves, .aegis-media) и уезжали
// вместе с ромами в сборки и бэкапы. В «Отдельных папках» стандартного места нет — там старые имена.
// App service data in the single folder: base/<kind>/<path under roms/ or media/>. It used to sit
// in hidden folders inside roms/ and media/ and travelled with ROMs into builds and backups. In
// "Separate folders" there is no standard place, so the old names stay there.
// ---------------------------------------------------------------------------------------------

export type ServiceDirKind = 'saves-history' | 'media-versions';

/**
 * Папка служебных данных для папки рома (или медиа). inLayout=false — папка не в единой папке,
 * пусть вызывающий пользуется старым местом. dir=null — в единой папке, но папки ещё нет.
 * The service data folder for a ROM (or media) folder. inLayout=false: not in the single folder,
 * the caller uses the old place. dir=null: in the single folder but the folder does not exist yet.
 */
export async function serviceDirFor(
  dir: any,
  kind: ServiceDirKind,
  opts: { create?: boolean } = {}
): Promise<{ inLayout: boolean; dir: any | null }> {
  const layout = active;
  if (!layout || !dir || !layout.dirs.base) return { inLayout: false, dir: null };
  let segs = await resolveUnder(layout.dirs.roms, dir);
  if (!segs) segs = await resolveUnder(layout.dirs.media, dir);
  if (!segs) return { inLayout: false, dir: null };
  let cur = layout.dirs.base;
  try {
    for (const seg of [kind, ...segs]) cur = await cur.getDirectoryHandle(seg, opts.create ? { create: true } : undefined);
  } catch {
    return { inLayout: true, dir: null };
  }
  return { inLayout: true, dir: cur };
}

/**
 * Переносит содержимое старой папки в новую (файлы не затираются) и удаляет старую.
 * Moves an old folder's contents into the new one (no overwrites) and removes the old one.
 */
export async function moveDirContents(from: any, to: any): Promise<number> {
  let moved = 0;
  for await (const e of from.values()) {
    const name = String(e.name);
    if (e.kind === 'directory') {
      moved += await moveDirContents(e, await to.getDirectoryHandle(name, { create: true }));
      continue;
    }
    let exists = false;
    try {
      await to.getFileHandle(name);
      exists = true;
    } catch {}
    if (exists) continue;
    const file = await e.getFile();
    const fh = await to.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(await file.arrayBuffer());
    await w.close();
    moved++;
  }
  return moved;
}

/**
 * Служебная папка вида kind для dir с переносом старой скрытой папки legacyName (если есть).
 * Вне единой папки — dir/legacyName, как раньше. null — папки нет и create=false.
 * The kind service folder for dir, moving the old hidden legacyName folder in (if any).
 * Outside the single folder dir/legacyName, as before. null: no folder and create=false.
 */
export async function serviceDirWithLegacy(
  dir: any,
  kind: ServiceDirKind,
  legacyName: string,
  create: boolean
): Promise<any | null> {
  let legacy: any = null;
  try {
    legacy = await dir.getDirectoryHandle(legacyName);
  } catch {}
  const svc = await serviceDirFor(dir, kind, { create: create || Boolean(legacy) });
  if (!svc.inLayout) {
    if (legacy) return legacy;
    if (!create) return null;
    return dir.getDirectoryHandle(legacyName, { create: true });
  }
  if (legacy && svc.dir) {
    try {
      await moveDirContents(legacy, svc.dir);
      await dir.removeEntry(legacyName, { recursive: true });
    } catch {}
  }
  return svc.dir;
}

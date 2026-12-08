// Мастер: что лежит в папке-источнике (своя папка со старой базой) и что из этого переносить.
// Обходим все подпапки и раскладываем каждый файл по видам: ромы, хаки, патчи, обложки,
// скриншоты, логотипы и баннеры, фоны, видео, карты, мануалы, сейвы, читы, BIOS, темы,
// эмуляторы, прочее. По каждому виду — количество, размер и пара примеров. Пользователь
// отмечает галочками, что переносить.
//
// Setup wizard: what the source folder (the user's old library) holds and what to carry over.
// Every subfolder is walked and each file gets a category with a count, size and examples.
// The user ticks what to carry.

import { isBiosDirName, isKnownBiosFile } from './biosFilter.ts';
import { classifyGameMediaFile, type GameMediaKind } from './gameMediaKinds.ts';
import { slotFromPath, stripMediaSuffix } from './localMediaIndex.ts';
import { looksLikeSaveFile } from './saveFiles.ts';
import type { MediaSlot } from './scrapePlan';

export type CarryCategory =
  | 'roms'
  | 'hacks'
  | 'patches'
  | 'covers'
  | 'screens'
  | 'logos'
  | 'fanart'
  | 'videos'
  | 'maps'
  | 'manuals'
  | 'saves'
  | 'cheats'
  | 'bios'
  | 'themes'
  | 'emuls'
  | 'other';

/** Порядок строк в списке. / Row order. */
export const CARRY_CATEGORIES: readonly CarryCategory[] = [
  'roms',
  'hacks',
  'patches',
  'covers',
  'screens',
  'logos',
  'fanart',
  'videos',
  'maps',
  'manuals',
  'saves',
  'cheats',
  'bios',
  'themes',
  'emuls',
  'other',
];

/** Виды медиа → строка списка. / Media kinds → list row. */
export const MEDIA_KIND_CATEGORY: Readonly<Record<GameMediaKind, CarryCategory>> = {
  boxart: 'covers',
  box3d: 'covers',
  boxback: 'covers',
  image: 'covers',
  support: 'covers',
  supporttexture: 'covers',
  snap: 'screens',
  title: 'screens',
  marquee: 'logos',
  screenmarquee: 'logos',
  steamgrid: 'logos',
  bezel: 'logos',
  fanart: 'fanart',
  video: 'videos',
  map: 'maps',
  manual: 'manuals',
  tips: 'manuals',
};

const SLOT_CATEGORY: Readonly<Record<MediaSlot, CarryCategory>> = {
  image: 'covers',
  thumb: 'screens',
  marquee: 'logos',
  video: 'videos',
};

export const MEDIA_CATEGORIES: readonly CarryCategory[] = ['covers', 'screens', 'logos', 'fanart', 'videos', 'maps', 'manuals'];

/** Готовые наборы для кнопок. / Presets for the buttons. */
export type CarryPreset = 'roms' | 'media' | 'docs' | 'all';
export const CARRY_PRESETS: readonly CarryPreset[] = ['roms', 'media', 'docs', 'all'];

export function presetCategories(preset: CarryPreset, available: Iterable<CarryCategory>): Set<CarryCategory> {
  const have = new Set(available);
  const out = new Set<CarryCategory>(['roms']);
  const add = (list: readonly CarryCategory[]) => list.forEach((c) => have.has(c) && out.add(c));
  if (preset === 'roms') return out;
  add(['covers', 'screens', 'logos', 'fanart', 'videos']);
  if (preset === 'media') return out;
  add(['maps', 'manuals']);
  if (preset === 'docs') return out;
  for (const c of have) if (c !== 'other') out.add(c);
  return out;
}

/** Слоты основного переноса медиа (обложка, скриншот, логотип, видео) по выбору. / Core slots by selection. */
export function selectedMediaSlots(sel: ReadonlySet<CarryCategory>): Set<MediaSlot> {
  const out = new Set<MediaSlot>();
  for (const [slot, cat] of Object.entries(SLOT_CATEGORY) as Array<[MediaSlot, CarryCategory]>) if (sel.has(cat)) out.add(slot);
  return out;
}

/**
 * Виды, которые основной перенос (4 слота) не берёт, а выбор включает: фон, карты, мануалы,
 * 3D-коробка, задник, картридж, steamgrid, маркиза, рамка, советы. Титульный экран не здесь:
 * основной перенос берёт его скриншотом, второй копией он не нужен.
 * Kinds the core 4-slot carry skips that the selection includes.
 */
export const EXTRA_MEDIA_KINDS: readonly GameMediaKind[] = [
  'box3d',
  'boxback',
  'support',
  'supporttexture',
  'screenmarquee',
  'steamgrid',
  'bezel',
  'fanart',
  'map',
  'manual',
  'tips',
];

export function selectedExtraKinds(sel: ReadonlySet<CarryCategory>): Set<GameMediaKind> {
  return new Set(EXTRA_MEDIA_KINDS.filter((k) => sel.has(MEDIA_KIND_CATEGORY[k])));
}

export interface CarryRow {
  id: CarryCategory;
  count: number;
  bytes: number;
  /** До трёх путей для примера. / Up to three example paths. */
  examples: string[];
  /** «Прочее»: самые частые расширения. / "Other": the most common extensions. */
  exts?: string[];
}

/** Файл, который переносится отдельно от ромов (патч, чит). / A file carried apart from ROMs. */
export interface LooseFile {
  category: 'patches' | 'cheats';
  handle: any;
  /** Папка файла от корня источника. / The file's folder from the source root. */
  dirRel: string;
  name: string;
  size: number;
}

export interface SourceInventory {
  rows: Map<CarryCategory, CarryRow>;
  loose: LooseFile[];
  files: number;
}

export const PATCH_FILE_EXTS: ReadonlySet<string> = new Set(['.ips', '.bps', '.ups', '.xdelta', '.vcdiff', '.delta', '.ppf', '.aps']);
const CHEAT_EXTS = new Set(['.cht', '.cheat']);
const CHEAT_DIR_RE = /^(cheats?|читы)$/i;
const SAVE_DIR_RE = /^(saves?|savestates?|states?|memcards?|сейвы|сохранения)$/i;
const THEMES_DIR_RE = /^(themes?|es[-_ ]?themes?|темы)$/i;
const EMULS_DIR_RE = /^(emuls?|emulators?|emus|эмуляторы)$/i;
// Карантин мастера и служебное: не считаем. / Quarantine and service folders: not counted.
export const SKIP_DIR_RE = /^(_duplicates_1g1r|_baddumps_junk|\$recycle\.bin|system volume information)$/i;
const IGNORE_FILES = new Set(['gamelist.xml', 'thumbs.db', 'desktop.ini', '.ds_store', 'aegisrom-layout.json']);
const MAX_DEPTH = 12;

const extOf = (name: string) => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i).toLowerCase();
};

/**
 * Размер файла без чтения: в нативном режиме он уже пришёл со списком папки.
 * File size without reading it: in native mode it came with the folder listing.
 */
export async function fileSizeOf(handle: any): Promise<number> {
  const known = handle?.known;
  if (known && typeof known.size === 'number') return known.size;
  try {
    // Только размер: без чтения байтов в окно. / Size only: no bytes read into the window.
    const f = typeof handle?.getLazyFile === 'function' ? await handle.getLazyFile() : await handle.getFile();
    return Number(f?.size) || 0;
  } catch {
    return 0;
  }
}

export function emptyRow(id: CarryCategory): CarryRow {
  return { id, count: 0, bytes: 0, examples: [] };
}

export function addToRow(rows: Map<CarryCategory, CarryRow>, id: CarryCategory, bytes: number, example?: string): void {
  let row = rows.get(id);
  if (!row) rows.set(id, (row = emptyRow(id)));
  row.count++;
  row.bytes += bytes;
  if (example && row.examples.length < 3) row.examples.push(example);
}

const SLOT_KIND: Readonly<Record<MediaSlot, GameMediaKind>> = {
  image: 'boxart',
  thumb: 'snap',
  marquee: 'marquee',
  video: 'video',
};

/** Что за файл: строка списка, вид медиа и имя рома в имени файла. / What the file is. */
export interface SourceFileClass {
  category: CarryCategory;
  /** Вид медиа (для строк медиа). / Media kind (media rows only). */
  mediaKind?: GameMediaKind;
  /** Имя рома из имени файла: без расширения и суффикса вида. / ROM stem from the file name. */
  stem?: string;
}

const stemOfName = (name: string) => {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
};

/**
 * Общая классификация файла папки-источника (мастер, «Разбор доп. файлов», скраппер).
 * Ромы: 'roms' или 'hacks' (isHackRom). null — не считать (gamelist.xml, мусор ОС).
 * Shared classification of a source folder file (wizard, extras sort, scraper).
 * ROM files: 'roms' or 'hacks'. null: not counted.
 */
export function classifySourceFile(
  relPath: string,
  size: number,
  isRomFile: (name: string) => boolean,
  isHackRom: (name: string, relPath: string) => boolean = () => false
): SourceFileClass | null {
  const parts = relPath.split('/').filter(Boolean);
  const name = parts.pop() || '';
  const low = name.toLowerCase();
  if (IGNORE_FILES.has(low)) return null;
  const ext = extOf(name);
  if (parts.some(isBiosDirName)) return { category: 'bios' };
  if (parts.some((p) => THEMES_DIR_RE.test(p.trim()))) return { category: 'themes' };
  if (parts.some((p) => EMULS_DIR_RE.test(p.trim()))) return { category: 'emuls' };
  if (isKnownBiosFile(name, size)) return { category: 'bios' };
  if (PATCH_FILE_EXTS.has(ext)) return { category: 'patches', stem: stemOfName(name) };
  if (CHEAT_EXTS.has(ext) || parts.some((p) => CHEAT_DIR_RE.test(p))) return { category: 'cheats', stem: stemOfName(name) };
  if (looksLikeSaveFile(name) || parts.some((p) => SAVE_DIR_RE.test(p))) return { category: 'saves' };
  if (isRomFile(name)) return { category: isHackRom(name, relPath) ? 'hacks' : 'roms', stem: stemOfName(name) };
  const dirPath = parts.join('/');
  const c = classifyGameMediaFile(name, dirPath);
  if (c) return { category: MEDIA_KIND_CATEGORY[c.kind], mediaKind: c.kind, stem: c.stem };
  const slot = slotFromPath(relPath);
  if (slot) return { category: SLOT_CATEGORY[slot], mediaKind: SLOT_KIND[slot], stem: stripMediaSuffix(stemOfName(name)).stem };
  return { category: 'other' };
}

/**
 * Вид файла по пути от корня источника. null — не считать (ром, gamelist.xml, мусор ОС).
 * The file's category from its path; null: not counted (ROM, gamelist.xml, OS junk).
 */
export function categorizeSourceFile(
  relPath: string,
  size: number,
  isRomFile: (name: string) => boolean
): CarryCategory | null {
  const c = classifySourceFile(relPath, size, isRomFile);
  if (!c || c.category === 'roms' || c.category === 'hacks') return null;
  return c.category;
}

/**
 * Обходит папку-источник целиком и считает файлы по видам. Ромы (и хаки) сюда не входят:
 * их список уже есть после скана, App добавляет их через addRomsToInventory.
 * Walks the whole source folder and counts files per category. ROMs (and hacks) are not
 * included: App adds them from the scan via addRomsToInventory.
 */
export async function inventorySourceFolder(
  root: any,
  isRomFile: (name: string) => boolean,
  shouldStop: () => boolean = () => false
): Promise<SourceInventory> {
  const rows = new Map<CarryCategory, CarryRow>();
  const loose: LooseFile[] = [];
  const otherExts = new Map<string, number>();
  let files = 0;
  const walk = async (dir: any, prefix: string, depth: number) => {
    for await (const e of dir.values()) {
      if (shouldStop()) return;
      const name = String(e.name || '');
      if (!name || name.startsWith('.')) continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (e.kind === 'directory') {
        if (SKIP_DIR_RE.test(name)) continue;
        if (depth < MAX_DEPTH) await walk(e, rel, depth + 1);
        continue;
      }
      const size = await fileSizeOf(e);
      const cat = categorizeSourceFile(rel, size, isRomFile);
      if (!cat) continue;
      files++;
      addToRow(rows, cat, size, rel);
      if (cat === 'other') {
        const ext = extOf(name) || '—';
        otherExts.set(ext, (otherExts.get(ext) || 0) + 1);
      }
      if (cat === 'patches' || cat === 'cheats') loose.push({ category: cat, handle: e, dirRel: prefix, name, size });
    }
  };
  await walk(root, '', 0);
  const other = rows.get('other');
  if (other) {
    other.exts = [...otherExts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([ext, n]) => `${ext} ×${n}`);
  }
  return { rows, loose, files };
}

/** Ромы и хаки из скана в те же строки. / ROMs and hacks from the scan into the rows. */
export function addRomsToInventory(
  inv: SourceInventory,
  roms: Array<{ hack: boolean; bytes: number; path: string }>
): void {
  for (const r of roms) addToRow(inv.rows, r.hack ? 'hacks' : 'roms', r.bytes, r.path);
}

/** Строки по порядку, только непустые. / Non-empty rows in order. */
export function inventoryRows(inv: SourceInventory): CarryRow[] {
  return CARRY_CATEGORIES.map((c) => inv.rows.get(c)).filter((r): r is CarryRow => Boolean(r && r.count > 0));
}

// Папки, которые снимаем с конца пути патча или чита, чтобы найти папку консоли.
// Folders stripped from the end of a patch or cheat path to reach the console folder.
const LOOSE_WRAPPER_RE = /^(patch(es)?|ips|bps|ups|xdelta|cheats?|читы|hackroms|hacks?|translations?)$/i;

/**
 * Консоль патча или чита: по ромам в той же папке (без обёрток patch/, cheats/, hackroms/),
 * потом в её подпапках, потом в родительской. null — не поняли, файл не переносится.
 * The console of a patch or cheat: by ROMs in the same folder (wrappers stripped), then in its
 * subfolders, then in the parent. null: unknown, the file is not carried.
 */
export function consoleForLooseFile(dirRel: string, consolesByDir: Map<string, Map<string, number>>): string | null {
  const parts = dirRel.split('/').filter(Boolean);
  while (parts.length && LOOSE_WRAPPER_RE.test(parts[parts.length - 1])) parts.pop();
  const best = (counts: Map<string, number> | undefined): string | null => {
    if (!counts || counts.size === 0) return null;
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  const dir = parts.join('/').toLowerCase();
  const exact = best(consolesByDir.get(dir));
  if (exact) return exact;
  // Подпапки (ромы глубже, например NES/hackroms/…). / Subfolders (ROMs deeper).
  if (dir) {
    const merged = new Map<string, number>();
    for (const [d, counts] of consolesByDir) {
      if (!d.startsWith(`${dir}/`)) continue;
      for (const [c, n] of counts) merged.set(c, (merged.get(c) || 0) + n);
    }
    const deeper = best(merged);
    if (deeper) return deeper;
  }
  if (parts.length > 1) return best(consolesByDir.get(parts.slice(0, -1).join('/').toLowerCase()));
  return null;
}

/** Папка → консоли ромов в ней (путь в нижнем регистре). / Folder → its ROMs' consoles. */
export function buildConsolesByDir(roms: Array<{ relativePath: string; consoleCode: string }>): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const r of roms) {
    const rel = String(r.relativePath || '').replace(/\\/g, '/');
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    // Ромы из hackroms/ относятся к папке консоли. / ROMs in hackroms/ belong to the console folder.
    const parts = dir.split('/').filter(Boolean);
    while (parts.length && LOOSE_WRAPPER_RE.test(parts[parts.length - 1])) parts.pop();
    const key = parts.join('/').toLowerCase();
    let m = out.get(key);
    if (!m) out.set(key, (m = new Map()));
    m.set(r.consoleCode, (m.get(r.consoleCode) || 0) + 1);
  }
  return out;
}

/** Размер для людей: 1,2 ГБ / 340 МБ. / Human size. */
export function formatBytes(bytes: number, lang: 'ru' | 'en' = 'en'): string {
  const units = lang === 'ru' ? ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'] : ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = Math.max(0, bytes);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  const num = i === 0 ? String(Math.round(v)) : v.toFixed(v < 10 ? 1 : 0);
  return `${lang === 'ru' ? num.replace('.', ',') : num} ${units[i]}`;
}

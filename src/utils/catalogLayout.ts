// Раскладка папок консолей (настройка catalogMode) — одна функция для ромов и медиа.
//   r36s_flat_console → <консоль>/
//   r36s_gen_direct   → <битность>/<консоль>/
//   gen_then_console  → Organized/<битность>/<консоль>/ (только «Отдельные папки»; в «Единой
//                       папке» обёртки Organized нет, получается <битность>/<консоль>/)
// В «Единой папке» media/ повторяет путь roms/ (mediaHomeFor в storageLayout.ts), так что
// ромы и медиа всегда лежат по одной схеме.
// Плюс перенос уже разложенного в выбранную схему (повторный запуск мастера): папки консолей
// в другом месте (в корне, под Organized/, под чужой битностью) сливаются в правильные без
// дублей: тот же файл на месте — исходный удаляется, отличающийся — остаётся где был.
//
// Console folder layout (the catalogMode setting): one function for ROMs and media (see above).
// In single-folder mode there is no Organized wrapper. Plus moving existing folders into the
// chosen layout (wizard re-run): console folders found elsewhere are merged into the right place
// without duplicates; an identical file already there drops the source, a different one stays put.

import type { CatalogMode } from './appSettings';
import { fileLocation, segLocation } from './fileLocation.ts';
import { copyFileHandle } from './diskFile.ts';

export const ORGANIZED_DIR = 'Organized';

/**
 * Путь папки консоли от корня ромов. / Console folder path from the ROM root.
 * unified: режим «Единая папка» (без обёртки Organized). / single-folder mode (no Organized wrapper).
 */
export function catalogSegments(
  mode: CatalogMode | string,
  consoleCode: string,
  generationFolder: string,
  unified: boolean
): string[] {
  // Порты всегда в корне ромов: roms/ports, без битности и Organized (решение Valentin 2026-12-09).
  // Ports always sit at the ROM root: roms/ports, no generation or Organized wrapper.
  if (String(consoleCode || '').toLowerCase() === 'ports') return ['ports'];
  if (mode === 'gen_then_console') {
    return unified ? [generationFolder, consoleCode] : [ORGANIZED_DIR, generationFolder, consoleCode];
  }
  if (mode === 'r36s_gen_direct') return [generationFolder, consoleCode];
  return [consoleCode];
}

/** Тот же путь строкой с «/». / The same path joined with "/". */
export function catalogPath(
  mode: CatalogMode | string,
  consoleCode: string,
  generationFolder: string,
  unified: boolean
): string {
  return catalogSegments(mode, consoleCode, generationFolder, unified).join('/');
}

/** В «Единой папке» «Organized → …» и «Поколение → …» дают одно и то же. / Same layout in single-folder mode. */
export function effectiveCatalogMode(mode: CatalogMode, unified: boolean): CatalogMode {
  return unified && mode === 'gen_then_console' ? 'r36s_gen_direct' : mode;
}

// ---------- перенос в выбранную схему / moving into the chosen layout ----------

const GEN_DIR_RE = /^[1-9]_(8bit|16bit|portable|32_64bit)\b/i;

/** Папка-обёртка (Organized или битность), внутри которой лежат папки консолей. / A wrapper folder. */
export function isLayoutWrapperName(name: string, generationFolders: Iterable<string> = []): boolean {
  const low = String(name || '').toLowerCase();
  if (low === ORGANIZED_DIR.toLowerCase() || GEN_DIR_RE.test(low)) return true;
  for (const g of generationFolders) if (g.toLowerCase() === low) return true;
  return false;
}

export interface ConsoleDirFound {
  segs: string[];
  consoleCode: string;
}

/**
 * Папки консолей под корнем: в корне, под битностью, под Organized/битностью.
 * Console folders under the root: at the top, under a generation folder, under Organized/generation.
 */
export async function findConsoleDirs(
  root: any,
  consoleOf: (dirName: string) => string | null,
  generationFolders: Iterable<string> = []
): Promise<ConsoleDirFound[]> {
  const out: ConsoleDirFound[] = [];
  const gens = [...generationFolders];
  const walk = async (dir: any, segs: string[], depth: number) => {
    let entries: any[] = [];
    try {
      for await (const e of dir.values()) if (e.kind === 'directory') entries.push(e);
    } catch {
      return;
    }
    entries = entries.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    for (const e of entries) {
      const code = consoleOf(e.name);
      if (code) out.push({ segs: [...segs, e.name], consoleCode: code });
      else if (depth < 2 && isLayoutWrapperName(e.name, gens)) await walk(e, [...segs, e.name], depth + 1);
    }
  };
  if (root) await walk(root, [], 0);
  return out;
}

export interface RelayoutItem {
  from: string[];
  to: string[];
  consoleCode: string;
}

const sameSegs = (a: string[], b: string[]) =>
  a.length === b.length && a.every((s, i) => s.toLowerCase() === b[i].toLowerCase());

/**
 * Что куда переносить, чтобы корень соответствовал схеме. / What to move so the root matches the layout.
 */
export function planRelayout(found: ConsoleDirFound[], target: (consoleCode: string) => string[]): RelayoutItem[] {
  const out: RelayoutItem[] = [];
  for (const f of found) {
    const to = target(f.consoleCode);
    if (!sameSegs(f.segs, to)) out.push({ from: f.segs, to, consoleCode: f.consoleCode });
  }
  return out;
}

export interface RelayoutResult {
  moved: number;
  dupDropped: number;
  conflicts: number;
  conflictExamples: string[];
  removedDirs: number;
  errors: number;
}

export const emptyRelayoutResult = (): RelayoutResult => ({
  moved: 0,
  dupDropped: 0,
  conflicts: 0,
  conflictExamples: [],
  removedDirs: 0,
  errors: 0,
});

async function getDirAt(root: any, segs: string[], create: boolean): Promise<any | null> {
  let cur = root;
  try {
    for (const s of segs) cur = await cur.getDirectoryHandle(s, create ? { create: true } : undefined);
    return cur;
  } catch {
    return null;
  }
}

/** Файлы одинаковые: размер и (до 64 МБ) содержимое. / Files are the same: size and (up to 64 MB) bytes. */
/**
 * Байт в байт, кусками по 8 МБ. Раньше файлы больше 64 МБ считались одинаковыми по одному размеру,
 * и при переносе папок исходник мог удалиться как «дубль», хотя это другой образ того же размера.
 * Byte for byte, in 8 MB pieces. Files over 64 MB used to count as identical by size alone, so a
 * relayout could delete the source as a "duplicate" of a different image of the same size.
 */
/** Файл без чтения байтов в своём окне (см. nativeFs getScanFile). / A file without reading bytes natively. */
function getScanFile(fh: any): Promise<File> {
  return typeof fh?.getLazyFile === 'function' ? fh.getLazyFile() : fh.getFile();
}

export async function sameFileContent(a: File, b: File): Promise<boolean> {
  if (a.size !== b.size) return false;
  const step = 8 * 1024 * 1024;
  for (let off = 0; off < a.size; off += step) {
    const end = Math.min(a.size, off + step);
    const [x, y] = await Promise.all([a.slice(off, end).arrayBuffer(), b.slice(off, end).arrayBuffer()]);
    const u = new Uint8Array(x);
    const v = new Uint8Array(y);
    if (u.length !== v.length) return false;
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
  }
  return true;
}

async function moveFile(fh: any, srcDir: any, destDir: any, name: string): Promise<void> {
  if (typeof fh.move === 'function') {
    try {
      await fh.move(destDir, name);
      return;
    } catch {
      // Нет move между папками — копия + удаление. / No cross-folder move: copy + delete.
    }
  }
  await copyFileHandle(fh, destDir, name);
  await srcDir.removeEntry(name);
}

async function isEmptyDir(dir: any): Promise<boolean> {
  for await (const _ of dir.values()) return false;
  return true;
}

/**
 * Сливает папку src в dest: новое переносится, тот же файл — исходный удаляется, отличающийся остаётся.
 * Merges src into dest: new files move, an identical one drops the source, a different one stays.
 */
/** Откуда → куда (полные пути, если известны). / From → to (full paths when known). */
export type RelayoutFileHook = (from: string, to: string) => void;

async function mergeDir(
  src: any,
  dest: any,
  rel: string,
  res: RelayoutResult,
  onFile?: RelayoutFileHook
): Promise<void> {
  const entries: any[] = [];
  for await (const e of src.values()) entries.push(e);
  for (const e of entries) {
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (e.kind === 'directory') {
      const sub = await dest.getDirectoryHandle(e.name, { create: true });
      await mergeDir(e, sub, path, res, onFile);
      try {
        if (await isEmptyDir(e)) {
          await src.removeEntry(e.name);
          res.removedDirs++;
        }
      } catch {}
      continue;
    }
    try {
      let existing: File | null = null;
      try {
        existing = await getScanFile(await dest.getFileHandle(e.name));
      } catch {
        existing = null;
      }
      if (!existing) {
        onFile?.(fileLocation(src, e.name), fileLocation(dest, e.name));
        await moveFile(e, src, dest, e.name);
        res.moved++;
        continue;
      }
      if (await sameFileContent(await getScanFile(e), existing)) {
        await src.removeEntry(e.name);
        res.dupDropped++;
      } else {
        res.conflicts++;
        if (res.conflictExamples.length < 3) res.conflictExamples.push(fileLocation(src, e.name));
      }
    } catch {
      res.errors++;
    }
  }
}

/** Удаляет пустые папки по пути вверх (саму папку и обёртки). / Removes empty folders up the path. */
async function pruneEmpty(root: any, segs: string[], res: RelayoutResult): Promise<void> {
  for (let n = segs.length; n > 0; n--) {
    const parent = await getDirAt(root, segs.slice(0, n - 1), false);
    const dir = parent ? await getDirAt(parent, [segs[n - 1]], false) : null;
    if (!parent || !dir) return;
    try {
      if (!(await isEmptyDir(dir))) return;
      await parent.removeEntry(segs[n - 1]);
      res.removedDirs++;
    } catch {
      return;
    }
  }
}

/** Только пустые папки внутри (без файлов). / Holds only empty folders (no files). */
async function onlyEmptyDirs(dir: any): Promise<boolean> {
  for await (const e of dir.values()) {
    if (e.kind !== 'directory' || !(await onlyEmptyDirs(e))) return false;
  }
  return true;
}

/**
 * Удаляет обёртки (Organized, битность) без файлов внутри — остатки старой схемы.
 * Removes wrapper folders (Organized, generation) with no files inside: leftovers of an old layout.
 */
export async function pruneEmptyWrappers(
  root: any,
  generationFolders: Iterable<string> = [],
  res: RelayoutResult = emptyRelayoutResult()
): Promise<RelayoutResult> {
  const gens = [...generationFolders];
  const entries: any[] = [];
  try {
    for await (const e of root.values()) if (e.kind === 'directory' && isLayoutWrapperName(e.name, gens)) entries.push(e);
  } catch {
    return res;
  }
  for (const e of entries) {
    try {
      if (await onlyEmptyDirs(e)) {
        await root.removeEntry(e.name, { recursive: true });
        res.removedDirs++;
      } else {
        await pruneEmptyWrappers(e, gens, res);
      }
    } catch {}
  }
  return res;
}

/**
 * Переносит папки консолей по плану внутри одного корня (roms/ или media/).
 * Moves console folders per the plan inside one root (roms/ or media/).
 */
export async function applyRelayout(
  root: any,
  plan: RelayoutItem[],
  res: RelayoutResult = emptyRelayoutResult(),
  stopped: () => boolean = () => false,
  generationFolders: Iterable<string> = [],
  hooks: { onFolder?: RelayoutFileHook; onFile?: RelayoutFileHook } = {}
): Promise<RelayoutResult> {
  for (const item of plan) {
    if (stopped()) break;
    const src = await getDirAt(root, item.from, false);
    if (!src) continue;
    const dest = await getDirAt(root, item.to, true);
    if (!dest) {
      res.errors++;
      continue;
    }
    hooks.onFolder?.(segLocation(root, item.from), segLocation(root, item.to));
    await mergeDir(src, dest, item.from.join('/'), res, hooks.onFile);
    await pruneEmpty(root, item.from, res);
  }
  await pruneEmptyWrappers(root, generationFolders, res);
  return res;
}

/** Сколько файлов под папками плана (для вопроса). / File count under the plan's folders (for the question). */
export async function countPlanFiles(root: any, plan: RelayoutItem[]): Promise<number> {
  let n = 0;
  const walk = async (dir: any) => {
    for await (const e of dir.values()) {
      if (e.kind === 'directory') await walk(e);
      else n++;
    }
  };
  for (const item of plan) {
    const dir = await getDirAt(root, item.from, false);
    if (dir) await walk(dir);
  }
  return n;
}

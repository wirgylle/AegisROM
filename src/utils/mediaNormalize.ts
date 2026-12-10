// «Упорядочить медиа»: файлы медиа (Skraper, старые images/ и marquees/ рядом с ромами) переезжают
// в папки видов базы по компоновке (<консоль>/media/<вид>/ или media/<путь консоли>/<вид>/, см.
// src/utils/gameMediaKinds.ts и docs/storage-layout.md) и получают имя рома без суффиксов. Одинаковые копии (байт в байт) можно удалить. Сначала строится план,
// применяется он отдельно. Обе стадии сообщают прогресс и останавливаются по AbortSignal.
//
// "Tidy media": media files (Skraper, old images/ and marquees/ next to ROMs) move into the
// library's kind folders by layout and get the ROM's name without suffixes. Identical copies (byte
// for byte) can be deleted. A plan is built first and applied separately. Both stages report
// progress and stop on an AbortSignal.
//
// Модуль без импортов приложения, чтобы тесты шли через `node --test`.
// No app imports, so tests run with `node --test`.

import { MEDIA_CONTAINER_DIRS } from './skraperMedia.ts';
import { copyFileHandle, diskIdentical, diskSameFile, diskTrashFile, isDiskHandle, openLazyFile } from './diskFile.ts';
import { mediaScopeOf } from './scanMediaIndex.ts';
import {
  GAME_MEDIA_DIR_KIND,
  classifyGameMediaFile,
  extOfName,
  gameMediaTargetPath,
  KIND_DIR,
  LAYOUT_MEDIA_DIRS,
  mapIndexOf,
  stripScraperHash,
  type GameMediaKind,
} from './gameMediaKinds.ts';

export type NormSlot = GameMediaKind;

export interface NormFile {
  kind: 'file';
  name: string;
  getFile(): Promise<Blob & { size: number }>;
}
export interface NormDir {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<NormFile | NormDir>;
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<NormDir>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<any>;
  removeEntry(name: string): Promise<void>;
}

export type NormAction =
  /** Переместить (и, если renamed, переименовать). / Move (and rename when renamed). */
  | { type: 'move'; from: string; to: string; slot: NormSlot; renamed: boolean }
  /** Такой же файл уже лежит в цели: источник можно удалить. / The same file is already at the target. */
  | { type: 'duplicate'; from: string; to: string; slot: NormSlot }
  /** В цели другой файл: ничего не трогаем. / A different file is at the target: left alone. */
  | { type: 'conflict'; from: string; to: string; slot: NormSlot }
  /** Не переносится. / Not moved. */
  | { type: 'skip'; from: string; reason: 'no-rom' | 'not-cover' | 'unknown' | 'extra' };

export interface ConsoleNormPlan {
  /** Путь папки-источника от выбранной папки. / Source folder path from the chosen folder. */
  path: string;
  /** Папка-источник: пути from считаются от неё. / The source folder: `from` paths are relative to it. */
  dir: NormDir;
  actions: NormAction[];
  /**
   * Куда класть раскладку проекта (пути to). Нет — в dir. В «Единой папке» это зеркало в media/.
   * Where the project layout goes (`to` paths). Absent: dir. In single-folder mode, the media/ mirror.
   */
  targetDir?: NormDir;
  /** Папка ромов: имена ромов и gamelist.xml. Нет — dir. / The ROM folder: ROM names and gamelist.xml. */
  romDir?: NormDir;
  /**
   * Папки видов лежат прямо в dir (downloaded_media/<консоль>/covers ES-DE, media/<консоль>/box2dfront),
   * а не в dir/media/. / Kind folders sit right in dir instead of dir/media/.
   */
  direct?: boolean;
}

const PROBE_PREFIX = '.aegis-same-probe-';

/**
 * Проба: пустой файл в a, виден ли он в b. Так узнаём одну папку, даже когда handle'ы разного рода
 * (нативный из Go и браузерный из IndexedDB) и isSameEntry отвечает «нет». Не удалось записать
 * пробу — «та же» (ничего не тронем).
 * A probe: an empty file in a, is it visible in b. Detects one folder even when the handles are of
 * different kinds and isSameEntry says no. Could not write the probe: "the same" (nothing is touched).
 */
async function probeSameDir(a: any, b: any): Promise<boolean> {
  if (typeof a?.getFileHandle !== 'function' || typeof b?.getFileHandle !== 'function') return true;
  const name = `${PROBE_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  try {
    await a.getFileHandle(name, { create: true });
  } catch {
    return true;
  }
  let same = false;
  try {
    await b.getFileHandle(name);
    same = true;
  } catch {}
  try {
    await a.removeEntry(name);
  } catch {}
  return same;
}

/**
 * Одна ли это папка на диске, а не просто «тот же объект handle». Ошибка здесь стоила медиа
 * Valentin (2026-12-10): папка базы и выбранная папка пришли разными handle'ами, isSameEntry сказал
 * «нет», и каждый файл стал «одинаковой копией» самого себя — «Удалить одинаковые копии» стёр всё.
 * Порядок: тот же объект → isSameEntry → путь/os.SameFile через Go → проба файлом.
 * Is this the same folder on disk, not just the same handle object. Getting this wrong deleted a
 * user's media: each file became an "identical copy" of itself. Order: same object → isSameEntry →
 * path/os.SameFile through Go → a probe file.
 */
export async function sameDirEntry(a: any, b: any): Promise<boolean> {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    if (typeof a.isSameEntry === 'function' && (await a.isSameEntry(b))) return true;
  } catch {}
  const disk = await diskIdentical(a, b);
  if (disk !== null) return disk;
  return probeSameDir(a, b);
}

/**
 * Один ли это файл на диске: файл a в папке aDir и файл b в папке bDir.
 * Is this one file on disk: file a in folder aDir and file b in folder bDir.
 */
export async function sameFileEntry(a: any, aDir: any, b: any, bDir: any): Promise<boolean> {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    if (typeof a.isSameEntry === 'function' && (await a.isSameEntry(b))) return true;
  } catch {}
  const disk = await diskIdentical(a, b);
  if (disk !== null) return disk;
  if (String(a.name).toLowerCase() !== String(b.name).toLowerCase()) return false;
  return sameDirEntry(aDir, bDir);
}

const PROJECT_MEDIA_DIRS = new Set(['images', 'marquees', 'videos', 'manuals']);

/** Где лежат файлы источника: пары «папка вида + префикс пути». / Source kind folders with their path prefix. */
async function kindDirsOf(
  dir: NormDir,
  direct: boolean,
  skipLayout: boolean
): Promise<Array<{ sub: NormDir; prefix: string }>> {
  const out: Array<{ sub: NormDir; prefix: string }> = [];
  if (direct) {
    for await (const sub of dir.values()) {
      if (sub.kind !== 'directory' || sub.name.startsWith('.')) continue;
      // Папки видов цели тоже смотрим: файл на месте пропускается в плане, слитый с суффиксом — возвращается.
      // The target's kind folders are read too: files in place are skipped, suffixed merged ones go back.
      void skipLayout;
      // Не папка вида (hackroms/ и т. п. внутри media/) — не источник. / Not a kind folder: not a source.
      if (!PROJECT_MEDIA_DIRS.has(sub.name.toLowerCase()) && !GAME_MEDIA_DIR_KIND[sub.name.toLowerCase()]) continue;
      out.push({ sub, prefix: sub.name });
    }
    return out;
  }
  for await (const c of dir.values()) {
    if (c.kind !== 'directory' || !MEDIA_CONTAINER_DIRS.has(c.name.toLowerCase())) continue;
    for await (const sub of c.values()) {
      if (sub.kind !== 'directory') continue;
      out.push({ sub, prefix: `${c.name}/${sub.name}` });
    }
  }
  return out;
}

/** Прогресс: сделано из всего и что сейчас. / Progress: done of total and the current item. */
export type NormProgress = (p: { done: number; total: number; current?: string }) => void;

export interface NormRunOptions {
  signal?: AbortSignal;
  onProgress?: NormProgress;
}

export class NormAbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

const checkAbort = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new NormAbortedError();
};

/** Отдать управление интерфейсу. / Let the UI breathe. */
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mkv', '.avi', '.mov', '.m4v']);
const NON_ROM_EXT = new Set([
  ...IMAGE_EXT,
  ...VIDEO_EXT,
  '.pdf', '.xml', '.txt', '.json', '.nfo', '.md', '.ini', '.cfg', '.db', '.dat', '.log',
  '.srm', '.sav', '.state', '.auto', '.rtc', '.mcr', '.ips', '.bps', '.ups', '.xdelta', '.sh',
]);
const LAYOUT_DIRS = new Set(['images', 'marquees', 'videos', 'manuals', 'patch', 'hackroms', 'saves', 'states']);

const extOf = extOfName;
const stemOf = (name: string) => name.replace(/\.[^/.]+$/, '');

/** Внутри вида: какая папка лучше. / Within a kind: which folder is better. */
const DIR_PRIORITY: Record<string, number> = {
  covers: 1,
  cover: 1,
  named_boxarts: 1,
  thumbnails: 2,
  wheel: 1,
  wheels: 1,
  wheelhd: 1,
  'wheel-hd': 1,
  logos: 1,
  named_logos: 1,
  wheelcarbon: 2,
  'wheel-carbon': 2,
  wheelsteel: 2,
  'wheel-steel': 2,
};

/**
 * Вид файла источника; null — не переносим. Папки Skraper (boxes, maps…) решают вид по папке.
 * В старых папках раскладки проекта (images/, marquees/, videos/, manuals/) решает суффикс
 * (-map, -fanart, -image…): так слитые раньше файлы возвращаются в папки своих видов.
 * Вид не сливается с другими: микс, титульный экран, маркиза едут в свои папки.
 * The kind of a source file; null: not moved. Skraper folders decide by folder; in the old project
 * layout folders the suffix decides, so files merged before go back to their kind folders.
 */
export function normSlotOf(
  fileName: string,
  dirName: string
): { slot: NormSlot; own: NormSlot; priority: number; stem: string } | null {
  const low = dirName.toLowerCase();
  let c = null as ReturnType<typeof classifyGameMediaFile>;
  if (LAYOUT_MEDIA_DIRS.has(low)) {
    const legacy = classifyGameMediaFile(fileName, dirName);
    const base = stripScraperHash(stemOf(fileName).trim());
    if (legacy && legacy.stem !== base) c = legacy;
  }
  if (!c) c = classifyGameMediaFile(fileName, `media/${dirName}`);
  if (!c) return null;
  const priority = (DIR_PRIORITY[low] || 0) / 10;
  return { slot: c.kind, own: c.kind, priority, stem: c.stem };
}

/** Целевой путь от папки медиа: <папка вида>/<ром>. / Target path from the media folder. */
export function normTargetPath(slot: NormSlot, romStem: string, ext: string, mapIndex = 0): string {
  return gameMediaTargetPath(slot, romStem, ext, mapIndex);
}

export function normKey(name: string): string {
  return stemOf(name)
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(/[^a-z0-9а-яё]/gi, '')
    .toLowerCase();
}

/**
 * Сопоставляет имя медиа с ромом: точное имя, затем нормализованное название (только если ром один).
 * Matches a media name to a ROM: the exact name, then the normalized title (only when unique).
 */
export function matchRomStem(mediaStem: string, romStems: string[]): string | null {
  const low = mediaStem.toLowerCase();
  const exact = romStems.find((r) => r.toLowerCase() === low);
  if (exact) return exact;
  const k = normKey(mediaStem);
  if (!k || /^\d+$/.test(k)) return null;
  const hits = romStems.filter((r) => normKey(r) === k);
  return hits.length === 1 ? hits[0] : null;
}

async function getPathIn(dir: NormDir, rel: string): Promise<{ file: NormFile; parent: NormDir } | null> {
  const parts = rel.split('/');
  const name = parts.pop()!;
  try {
    let d = dir;
    for (const p of parts) d = await d.getDirectoryHandle(p);
    return { file: (await d.getFileHandle(name)) as NormFile, parent: d };
  } catch {
    return null;
  }
}

async function getPath(dir: NormDir, rel: string): Promise<NormFile | null> {
  return (await getPathIn(dir, rel))?.file || null;
}

const CMP_CHUNK = 1 << 20;

async function readBytes(b: any, start: number, end: number): Promise<Uint8Array> {
  if (typeof b.slice === 'function') return new Uint8Array(await b.slice(start, end).arrayBuffer());
  // Нативный LazyFile без slice: читаем целиком. / A native LazyFile without slice: read it whole.
  return new Uint8Array(await b.arrayBuffer()).subarray(start, end);
}

/**
 * Совпадают ли файлы байт в байт. Читает кусками по 1 МБ и отдаёт управление интерфейсу,
 * поэтому видео на сотни мегабайт не вешают окно.
 * Byte-for-byte equality, read in 1 MB chunks with UI yields, so big videos do not freeze the window.
 */
export async function sameBytes(a: Blob, b: Blob, signal?: AbortSignal): Promise<boolean> {
  if (a.size !== b.size) return false;
  for (let off = 0; off < a.size; off += CMP_CHUNK) {
    checkAbort(signal);
    const end = Math.min(a.size, off + CMP_CHUNK);
    const [u, v] = await Promise.all([readBytes(a, off, end), readBytes(b, off, end)]);
    if (u.length !== v.length) return false;
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
    if (end < a.size) await yieldToUi();
  }
  return true;
}

/**
 * Одинаковы ли два файла. В своём окне и в Edge сравнивает Go на диске (байты не идут в окно,
 * blob_storage не растёт, см. PR #141), иначе — кусками через slice.
 * Are two files equal. In the native window and Edge Go compares them on disk (no bytes reach the
 * window, blob_storage does not grow), otherwise chunk by chunk via slice.
 */
export async function sameFileHandles(a: NormFile, b: NormFile, signal?: AbortSignal): Promise<boolean> {
  checkAbort(signal);
  const [fa, fb] = await Promise.all([openLazyFile(a), openLazyFile(b)]);
  if (fa.size !== fb.size) return false;
  const disk = await diskSameFile(a, b).catch(() => null);
  if (disk !== null) return disk;
  return sameBytes(fa, fb, signal);
}

/** Имена ромов в папке консоли: файлы ромов и папки многодисковых игр. / ROM names in a console folder. */
export async function listRomStems(dir: NormDir): Promise<string[]> {
  const out: string[] = [];
  for await (const e of dir.values()) {
    if (e.name.startsWith('.')) continue;
    const low = e.name.toLowerCase();
    if (e.kind === 'directory') {
      if (MEDIA_CONTAINER_DIRS.has(low) || LAYOUT_DIRS.has(low) || GAME_MEDIA_DIR_KIND[low] || low.startsWith('_')) continue;
      out.push(e.name);
    } else if (!NON_ROM_EXT.has(extOf(e.name)) && extOf(e.name)) {
      out.push(stemOf(e.name));
    }
  }
  return Array.from(new Set(out));
}

/** Сколько файлов в media/* папки консоли (для прогресса). / Files in a console's media/* (for progress). */
export async function countConsoleMediaFiles(
  dir: NormDir,
  signal?: AbortSignal,
  opts: { direct?: boolean; targetDir?: NormDir } = {}
): Promise<number> {
  let n = 0;
  const direct = Boolean(opts.direct);
  const same = !opts.targetDir || (await sameDirEntry(opts.targetDir, dir));
  for (const { sub } of await kindDirsOf(dir, direct, direct && same)) {
    for await (const f of sub.values()) {
      if (f.kind === 'file') n++;
    }
    checkAbort(signal);
  }
  return n;
}

/**
 * План для одной папки консоли с media/. onFile вызывается после каждого просмотренного файла.
 * The plan for one console folder with media/. onFile is called after every file looked at.
 */
export async function planConsoleMedia(
  dir: NormDir,
  path = '',
  opts: {
    signal?: AbortSignal;
    onFile?: (rel: string) => void;
    /** Папка ромов, если медиа лежит не рядом с ними. / The ROM folder when media is not next to the ROMs. */
    romDir?: NormDir;
    /** Куда класть раскладку проекта. / Where the project layout goes. */
    targetDir?: NormDir;
    direct?: boolean;
  } = {}
): Promise<ConsoleNormPlan> {
  const { signal, onFile } = opts;
  const romDir = opts.romDir || dir;
  const target = opts.targetDir || dir;
  const direct = Boolean(opts.direct);
  const targetIsSource = await sameDirEntry(target, dir);
  const actions: NormAction[] = [];
  // Папки видов, что уже есть в цели: слитый раньше файл возвращается в свою (maps, wheels…).
  // Kind folders already in the target: a file merged before goes back to its own (maps, wheels…).
  const targetKindDirs = new Map<GameMediaKind, string>();
  try {
    for await (const e of target.values()) {
      if (e.kind !== 'directory') continue;
      const k = GAME_MEDIA_DIR_KIND[e.name.toLowerCase()];
      if (k && !LAYOUT_MEDIA_DIRS.has(e.name.toLowerCase()) && !targetKindDirs.has(k)) targetKindDirs.set(k, e.name);
    }
  } catch {}
  let romStems: string[] | null = null;
  type Cand = { rel: string; to: string; slot: NormSlot; file: NormFile; parent: NormDir; renamed: boolean };
  const groups = new Map<string, Cand[]>(); // путь цели → кандидаты / target path → candidates
  let seen = 0;
  for (const { sub, prefix } of await kindDirsOf(dir, direct, false)) {
    const subLow = sub.name.toLowerCase();
    for await (const f of sub.values()) {
      if (f.kind !== 'file' || f.name.startsWith(PROBE_PREFIX)) continue;
      checkAbort(signal);
      const rel = `${prefix}/${f.name}`;
      onFile?.(rel);
      if (++seen % 200 === 0) await yieldToUi();
      const s = normSlotOf(f.name, sub.name);
      if (!s) {
        actions.push({ type: 'skip', from: rel, reason: 'unknown' });
        continue;
      }
      // Как у Skraper: папка вида и имя файла не меняются. Только слитые раньше файлы с суффиксом
      // (images/<ром>-map.png) возвращаются в папку своего вида под именем рома.
      // Like Skraper: the kind folder and file name stay. Only files merged before with a suffix
      // (images/<rom>-map.png) go back to their kind folder under the ROM name.
      const base = stripScraperHash(stemOf(f.name).trim());
      const merged = LAYOUT_MEDIA_DIRS.has(subLow) && s.stem !== base;
      // media/ внутри папки, которая сама цель: файлы остаются в своей media/. / A media/ inside the target itself stays.
      const keep = targetIsSource && prefix.includes('/') ? `${prefix.slice(0, prefix.lastIndexOf('/'))}/` : '';
      let to = `${keep}${sub.name}/${f.name}`;
      if (merged) {
        romStems ||= await listRomStems(romDir);
        const rom = matchRomStem(s.stem, romStems) || s.stem;
        const n = s.slot === 'map' ? mapIndexOf(f.name) : 0;
        const folder = targetKindDirs.get(s.slot) || KIND_DIR[s.slot];
        to = `${keep}${folder}/${rom}${n > 1 ? `-map${n}` : ''}${extOf(f.name)}`;
      }
      // Файл уже на месте. / Already in place.
      if (targetIsSource && rel.toLowerCase() === to.toLowerCase()) continue;
      const key = to.toLowerCase();
      const list = groups.get(key) || [];
      list.push({ rel, to, slot: s.slot, file: f, parent: sub, renamed: merged });
      groups.set(key, list);
    }
  }
  for (const list of groups.values()) {
    checkAbort(signal);
    const [first, ...rest] = list;
    const hit = await getPathIn(target, first.to);
    const existing = hit?.file || null;
    // Цель — это сам файл источника (папки совпали, хоть handle'ы и разные): он на месте, его не трогаем.
    // The target is the source file itself (same folders, different handles): it is in place, left alone.
    if (hit && (await sameFileEntry(first.file, first.parent, hit.file, hit.parent))) continue;
    if (existing) {
      const same = await sameFileHandles(first.file, existing, signal);
      actions.push(same ? { type: 'duplicate', from: first.rel, to: first.to, slot: first.slot } : { type: 'conflict', from: first.rel, to: first.to, slot: first.slot });
    } else {
      actions.push({ type: 'move', from: first.rel, to: first.to, slot: first.slot, renamed: first.renamed });
    }
    for (const r of rest) {
      checkAbort(signal);
      // Две папки-источника оказались одной: это тот же файл, а не копия. / Two sources are one folder: the same file.
      if (await sameFileEntry(first.file, first.parent, r.file, r.parent)) continue;
      if (await sameFileHandles(first.file, r.file, signal)) actions.push({ type: 'duplicate', from: r.rel, to: r.to, slot: r.slot });
      else actions.push({ type: 'conflict', from: r.rel, to: r.to, slot: r.slot });
    }
  }
  const plan: ConsoleNormPlan = { path, dir, actions };
  if (!targetIsSource) plan.targetDir = target;
  if (romDir !== dir) plan.romDir = romDir;
  if (direct) plan.direct = true;
  return plan;
}

export interface TidySource {
  dir: NormDir;
  path: string;
  romDir?: NormDir;
  targetDir?: NormDir;
  direct?: boolean;
}

/** Есть ли в папке ромы (файл с расширением рома). / Does a folder hold ROM files. */
async function hasRomFiles(d: NormDir): Promise<boolean> {
  for await (const e of d.values()) {
    if (e.kind === 'file' && !e.name.startsWith('.') && extOf(e.name) && !NON_ROM_EXT.has(extOf(e.name)) && !IMAGE_EXT.has(extOf(e.name)) && !VIDEO_EXT.has(extOf(e.name))) return true;
  }
  return false;
}

/**
 * Где искать медиа для «Упорядочить» с учётом иерархии папок:
 * 1) папки ромов с media/ внутри (Skraper: <консоль>/media/<вид>, на любой глубине до maxDepth:
 *    roms/<консоль>, roms/<битность>/<консоль>, подпапки);
 * 2) общая media/ или downloaded_media/ в корне с деревом по консолям (ES-DE downloaded_media/<консоль>/covers,
 *    media/<консоль>/box2dfront): ром ищется по совпадению папок пути.
 * targetFor даёт папку раскладки проекта для папки ромов (в «Единой папке» — зеркало в media/).
 * Where "Tidy media" looks, respecting the folder hierarchy: ROM folders with media/ inside
 * (Skraper, any depth up to maxDepth), and a root media/ or downloaded_media/ with a per-console tree
 * (ES-DE), matched to ROM folders by path. targetFor gives the project layout folder for a ROM folder.
 */
/**
 * Цель для папки-источника (ядро путей, src/core/mediaTarget.ts): srcRomDir — папка ромов в источнике
 * или null (в источнике только media/), path — путь внутри источника. null — писать некуда (вне базы,
 * консоль не понять): папка пропускается, на месте не раскладывается.
 * The target for a source folder (path core). null: nowhere to write, the folder is skipped.
 */
export type TidyTargetResolver = (
  srcRomDir: NormDir | null,
  path: string
) => Promise<{ targetDir: NormDir; romDir: NormDir } | null>;

export async function findConsoleDirsWithMedia(
  root: NormDir,
  maxDepth = 4,
  targetFor?: ((romDir: NormDir) => Promise<NormDir>) | { resolve: TidyTargetResolver; onSkip?: (path: string) => void }
): Promise<TidySource[]> {
  const out: TidySource[] = [];
  const romDirs = new Map<string, NormDir>(); // область → папка ромов / scope → ROM folder
  const rootContainers: Array<{ dir: NormDir; name: string }> = [];
  const resolver = targetFor && typeof targetFor === 'object' ? targetFor : null;
  const target = async (d: NormDir) => (typeof targetFor === 'function' ? await targetFor(d).catch(() => d) : d);
  const visit = async (d: NormDir, path: string, depth: number) => {
    let hasMedia = false;
    const subs: NormDir[] = [];
    const conts: NormDir[] = [];
    let ownKinds = false;
    for await (const e of d.values()) {
      if (e.kind !== 'directory' || e.name.startsWith('.')) continue;
      const low = e.name.toLowerCase();
      if (PROJECT_MEDIA_DIRS.has(low) || GAME_MEDIA_DIR_KIND[low]) ownKinds = true;
      if (MEDIA_CONTAINER_DIRS.has(low)) {
        hasMedia = true;
        conts.push(e);
        if (depth === 0) rootContainers.push({ dir: e, name: e.name });
      } else if (!LAYOUT_DIRS.has(low) && !GAME_MEDIA_DIR_KIND[low] && !low.startsWith('_')) subs.push(e);
    }
    const romsHere = await hasRomFiles(d);
    if (romsHere) {
      const key = mediaScopeOf(`${path}/x`).join('/');
      if (!romDirs.has(key)) romDirs.set(key, d);
    }
    // Корень с одной лишь media/ (без ромов) — это источник случая 2. / A root with only media/ is case 2.
    if ((hasMedia || (resolver && ownKinds && romsHere)) && (depth > 0 || romsHere)) {
      if (resolver) {
        const r = await resolver.resolve(d, path).catch(() => null);
        if (!r) resolver.onSkip?.(path || d.name);
        else if (await sameDirEntry(r.targetDir, d)) out.push({ dir: d, path });
        else {
          // Каждая media/ как прямой источник: если она и есть цель («Отдельные папки»: <консоль>/media),
          // её images/, videos/… уже на месте. / Each media/ as a direct source; when it is the target itself
          // (separate folders: <console>/media) its images/, videos/… are already in place.
          for (const c of conts) {
            out.push({ dir: c, path: path ? `${path}/${c.name}` : c.name, romDir: r.romDir, targetDir: r.targetDir, direct: true });
          }
          // images/, videos/… рядом с ромами (старая раскладка устройства) тоже уезжают в папку медиа базы.
          // images/, videos/… next to the ROMs (an old device layout) move into the library media folder too.
          if (ownKinds) out.push({ dir: d, path: path || d.name, romDir: r.romDir, targetDir: r.targetDir, direct: true });
        }
      } else {
        const t = await target(d);
        out.push((await sameDirEntry(t, d)) ? { dir: d, path } : { dir: d, path, targetDir: t });
      }
    }
    if (depth >= maxDepth) return;
    for (const s of subs) await visit(s, path ? `${path}/${s.name}` : s.name, depth + 1);
  };
  await visit(root, '', 0);

  // Случай 2: дерево по консолям внутри общей media/. / Case 2: a per-console tree inside a root media/.
  const visitMirror = async (d: NormDir, rel: string, prefix: string, depth: number) => {
    let kindDirs = 0;
    let layoutDirs = 0;
    const subs: NormDir[] = [];
    for await (const e of d.values()) {
      if (e.kind !== 'directory' || e.name.startsWith('.')) continue;
      const low = e.name.toLowerCase();
      if (LAYOUT_DIRS.has(low)) layoutDirs++;
      else if (GAME_MEDIA_DIR_KIND[low]) kindDirs++;
      else subs.push(e);
    }
    if (kindDirs + layoutDirs > 0 && rel) {
      const key = mediaScopeOf(`${rel}/x`).join('/');
      const srcRomDir = romDirs.get(key) || null;
      if (resolver) {
        const r = await resolver.resolve(srcRomDir, `${prefix}/${rel}`).catch(() => null);
        if (!r) resolver.onSkip?.(`${prefix}/${rel}`);
        else {
          // И в самой цели: слитые раньше файлы (images/<ром>-map…) возвращаются в папки видов.
          // In the target itself too: files merged before (images/<rom>-map…) go back to kind folders.
          out.push({ dir: d, path: `${prefix}/${rel}`, romDir: r.romDir, targetDir: r.targetDir, direct: true });
        }
      } else if (srcRomDir) {
        const romDir = srcRomDir;
        const t = await target(romDir);
        // И в самой цели: слитые раньше файлы возвращаются в папки видов. / In the target too: merged files go back.
        out.push({ dir: d, path: `${prefix}/${rel}`, romDir, targetDir: t, direct: true });
      }
    }
    if (depth >= maxDepth) return;
    for (const s of subs) await visitMirror(s, rel ? `${rel}/${s.name}` : s.name, prefix, depth + 1);
  };
  for (const c of rootContainers) await visitMirror(c.dir, '', c.name, 0);
  return out;
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&apos;');

/** Заменяет пути медиа в тексте gamelist.xml. / Replaces media paths in gamelist.xml text. */
export function rewriteGamelistPaths(xml: string, moves: Array<{ from: string; to: string }>): string {
  let out = xml;
  for (const { from, to } of moves) {
    for (const [a, b] of [
      [from, to],
      [escXml(from), escXml(to)],
    ]) {
      for (const prefix of ['./', '']) {
        out = out.split(`>${prefix}${a}<`).join(`>./${b}<`);
      }
    }
  }
  return out;
}

export interface ApplyResult {
  moved: number;
  deleted: number;
  failed: number;
  /** Остановлено пользователем. / Stopped by the user. */
  aborted?: boolean;
}

async function ensureDir(dir: NormDir, rel: string): Promise<NormDir> {
  let d = dir;
  for (const p of rel.split('/')) d = await d.getDirectoryHandle(p, { create: true });
  return d;
}

/**
 * Применяет план: перенос (копия + удаление), удаление дублей (если deleteDuplicates),
 * правка gamelist.xml и удаление опустевших папок media/*.
 * Applies a plan: move (copy + delete), duplicate deletion (when deleteDuplicates),
 * gamelist.xml update and removal of emptied media/* folders.
 */
export async function applyConsolePlan(
  plan: ConsoleNormPlan,
  opts: { deleteDuplicates: boolean; signal?: AbortSignal; onAction?: (a: NormAction) => void }
): Promise<ApplyResult> {
  const { dir } = plan;
  const targetRoot = plan.targetDir || dir;
  let aborted = false;
  const res: ApplyResult = { moved: 0, deleted: 0, failed: 0 };
  const rewrites: Array<{ from: string; to: string }> = [];
  const removeFile = async (rel: string) => {
    const parts = rel.split('/');
    const name = parts.pop()!;
    let d = dir;
    for (const p of parts) d = await d.getDirectoryHandle(p);
    await d.removeEntry(name);
  };
  // Одинаковая копия уходит в корзину (своё окно, Edge через Go); без корзины (браузер) — насовсем.
  // Ошибка корзины — файл остаётся. / An identical copy goes to the Recycle Bin; a trash error keeps it.
  const dropDuplicate = async (rel: string) => {
    const src = await getPath(dir, rel);
    if (!src) throw new Error('missing');
    if (isDiskHandle(src)) {
      await diskTrashFile(src);
      return;
    }
    await removeFile(rel);
  };
  // Удалять источник можно, только если цель — другой файл на диске. / The source goes only if the target is another file.
  const isSelf = async (rel: string, to: string): Promise<boolean> => {
    const a = await getPathIn(dir, rel);
    const b = await getPathIn(targetRoot, to);
    if (!a || !b) return false;
    return sameFileEntry(a.file, a.parent, b.file, b.parent);
  };
  let step = 0;
  for (const a of plan.actions) {
    // Остановка между файлами: gamelist.xml ниже всё равно правится под уже перенесённое.
    // Stop between files: gamelist.xml below is still updated for what was already moved.
    if (opts.signal?.aborted) {
      aborted = true;
      break;
    }
    opts.onAction?.(a);
    if (++step % 25 === 0) await yieldToUi();
    try {
      if (a.type === 'move') {
        const src = await getPath(dir, a.from);
        if (!src) throw new Error('missing');
        const parts = a.to.split('/');
        const name = parts.pop()!;
        const target = await ensureDir(targetRoot, parts.join('/'));
        // Цель могла появиться после плана (другая папка-источник той же консоли): не затираем.
        // Одинаковая — источник лишний (только с галочкой), другая — оба остаются.
        // The target may have appeared after planning (another source of the same console): never overwrite.
        let busy: NormFile | null = null;
        try {
          busy = (await target.getFileHandle(name)) as NormFile;
        } catch {}
        if (busy) {
          if (await isSelf(a.from, a.to)) continue;
          if (opts.deleteDuplicates && (await sameFileHandles(src, busy))) {
            await dropDuplicate(a.from);
            res.deleted++;
          } else res.failed++;
          continue;
        }
        // Копия на диске через Go (без Blob в окне), иначе потоком. / On-disk copy via Go, else a stream.
        await copyFileHandle(src, target, name);
        // Источник удаляется только когда копия на месте и того же размера. / The source goes only once the copy is there.
        const copied = (await target.getFileHandle(name)) as NormFile;
        const [cs, ss] = await Promise.all([openLazyFile(copied as any), openLazyFile(src as any)]);
        if (cs.size !== ss.size) throw new Error('copy size mismatch');
        // Копия легла в тот же файл — источник и есть цель, удалять нечего. / The copy landed on the source itself.
        if (await isSelf(a.from, a.to)) continue;
        await removeFile(a.from);
        rewrites.push({ from: a.from, to: a.to });
        res.moved++;
      } else if (a.type === 'duplicate' && opts.deleteDuplicates) {
        // Повторная проверка перед удалением: «копия» не должна быть тем же файлом. / Re-check before deleting.
        if (await isSelf(a.from, a.to)) continue;
        const kept = await getPath(targetRoot, a.to);
        if (!kept) throw new Error('kept copy missing');
        await dropDuplicate(a.from);
        rewrites.push({ from: a.from, to: a.to });
        res.deleted++;
      }
    } catch {
      res.failed++;
    }
  }
  // gamelist.xml правим, только когда медиа и раскладка лежат в папке ромов (пути от неё).
  // gamelist.xml is edited only when media and layout sit in the ROM folder (paths are from it).
  if (rewrites.length && !plan.targetDir && !plan.romDir && !plan.direct) {
    try {
      const gl = await dir.getFileHandle('gamelist.xml');
      const text = await (await gl.getFile()).text();
      const next = rewriteGamelistPaths(text, rewrites);
      if (next !== text) {
        const w = await gl.createWritable();
        await w.write(next);
        await w.close();
      }
    } catch {}
  }
  // Опустевшие папки видов прямо в источнике. / Emptied kind folders right in the source.
  if (plan.direct) {
    try {
      const subs: NormDir[] = [];
      for await (const s of dir.values()) if (s.kind === 'directory') subs.push(s);
      for (const s of subs) {
        let empty = true;
        for await (const _ of s.values()) {
          empty = false;
          break;
        }
        if (empty) await dir.removeEntry(s.name).catch(() => {});
      }
    } catch {}
  }
  // Опустевшие папки media/<вид> и сама media/. / Emptied media/<kind> folders and media/ itself.
  try {
    const containers: NormDir[] = [];
    for await (const c of dir.values()) {
      if (c.kind === 'directory' && MEDIA_CONTAINER_DIRS.has(c.name.toLowerCase())) containers.push(c);
    }
    for (const c of containers) {
      const subs: NormDir[] = [];
      for await (const s of c.values()) if (s.kind === 'directory') subs.push(s);
      for (const s of subs) {
        let empty = true;
        for await (const _ of s.values()) {
          empty = false;
          break;
        }
        if (empty) await c.removeEntry(s.name).catch(() => {});
      }
      let empty = true;
      for await (const _ of c.values()) {
        empty = false;
        break;
      }
      if (empty) await dir.removeEntry(c.name).catch(() => {});
    }
  } catch {}
  if (aborted) res.aborted = true;
  return res;
}

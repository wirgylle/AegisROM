// Мастер первоначальной настройки: что переносится вместе с ромами из своей папки.
//   • медиа рома (images/, marquees/, videos/, Skraper media/*, gamelist.xml) → папка медиа базы по
//     компоновке (<консоль>/media/<вид>/ или media/<путь консоли>/<вид>/), имя файла = имя рома;
//     нет папки по компоновке — файл не пишется (src/core/mediaTarget.ts);
//   • папки BIOS и известные BIOS-файлы → bios/, папки тем → themes/, эмуляторов → emuls/;
//   • то же самое (размер и содержимое) не копируется, отличающееся — по выбору: заменить, не трогать, копия;
//   • повторный запуск: файл с тем же именем и размером уже на месте — не копируем заново.
// Setup wizard: what travels with the ROMs from the user's own folder (see above). A re-run skips
// files already in place with the same name and size.

import { isBiosDirName, isKnownBiosFile } from './biosFilter.ts';
import { lookupLocalMedia, readLocalMedia, type LocalConsoleIndex } from './localMediaIndex.ts';
import type { MediaSlot } from './scrapePlan';
import { uniqueSiblingName } from './bufferConflicts.ts';
import { classifyGameMediaFile, gameMediaNameKey, gameMediaTargetPath, type GameMediaKind } from './gameMediaKinds.ts';
import { fileSizeOf } from './sourceInventory.ts';
import { copyFileHandle, diskSameFile, openLazyFile } from './diskFile.ts';

// Папки, где служебное не ищем: медиа и карантин. / Folders not searched: media and quarantine.
const SKIP_DIRS = /^(images|videos|marquees|media|downloaded_media|_duplicates_1g1r|_baddumps_junk)$/i;

const extOf = (name: string) => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i).toLowerCase();
};

/** Куда кладётся файл слота: папка и имя, как пишет скраппер. / Where a slot file goes, as the scraper names it. */
export function mediaTargetFor(slot: MediaSlot, stem: string, srcName: string): { folder: string; name: string } {
  const ext = extOf(srcName) || (slot === 'video' ? '.mp4' : '.png');
  // Папка = вид, имя = имя рома (как у Skraper). / Folder = kind, name = ROM name (like Skraper).
  const kind = slot === 'image' ? 'boxart' : slot === 'thumb' ? 'snap' : slot === 'marquee' ? 'marquee' : 'video';
  const rel = gameMediaTargetPath(kind, stem, ext);
  const i = rel.lastIndexOf('/');
  return { folder: rel.slice(0, i), name: rel.slice(i + 1) };
}

/** Файл с таким именем и размером уже есть. / A file with this name and size is already there. */
export async function fileAlreadyPlaced(dir: any, name: string, size: number): Promise<boolean> {
  if (!dir || !name || !(size > 0)) return false;
  try {
    return (await fileSizeOf(await dir.getFileHandle(name))) === size;
  } catch {
    return false;
  }
}

async function writeBytes(dir: any, name: string, data: ArrayBuffer | Blob): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

export interface CarryMediaResult {
  copied: number;
  skipped: number;
}

/**
 * Копирует медиа рома из индекса исходной папки в destHome под новым именем newStem.
 * Copies a ROM's media from the source folder index into destHome under the new stem.
 */
export async function carryRomMedia(
  idx: LocalConsoleIndex | null,
  romStem: string,
  title: string,
  norm: (name: string) => string,
  destHome: any,
  newStem: string,
  policy: ExistingFilePolicy = 'keep_old',
  /** Какие слоты переносить (выбор в мастере); по умолчанию все. / Slots to carry; all by default. */
  only?: ReadonlySet<MediaSlot>
): Promise<CarryMediaResult> {
  const out: CarryMediaResult = { copied: 0, skipped: 0 };
  if (!idx || !destHome || !newStem) return out;
  const slots = lookupLocalMedia(idx, romStem, title, norm);
  if (!slots) return out;
  for (const slot of ['image', 'thumb', 'marquee', 'video'] as MediaSlot[]) {
    if (only && !only.has(slot)) continue;
    const entry = slots[slot];
    if (!entry) continue;
    try {
      const target = mediaTargetFor(slot, newStem, entry.handle.name);
      const dir = await destHome.getDirectoryHandle(target.folder, { create: true });
      const srcSize = await fileSizeOf(entry.handle);
      // Уже скопировано в прошлый запуск. / Already copied by an earlier run.
      if (srcSize > 0 && (await fileAlreadyPlaced(dir, target.name, srcSize))) {
        out.skipped++;
        continue;
      }
      const read = await readLocalMedia(entry);
      if (read.status !== 'ok' || !read.buf || read.buf.byteLength === 0) continue;
      if (await fileAlreadyPlaced(dir, target.name, read.buf.byteLength)) {
        out.skipped++;
        continue;
      }
      // Другая картинка под тем же именем: заменяем только по выбору «Заменить».
      // A different image under the same name: replaced only when "Replace" was chosen.
      let exists = false;
      try {
        await dir.getFileHandle(target.name);
        exists = true;
      } catch {}
      if (exists && policy !== 'replace') {
        out.skipped++;
        continue;
      }
      await writeBytes(dir, target.name, read.buf);
      out.copied++;
    } catch {
      // Одна битая картинка не останавливает перенос. / One broken image does not stop the transfer.
    }
  }
  return out;
}

// ---------- служебные папки: BIOS, темы, эмуляторы / service folders: BIOS, themes, emulators ----------

export type ServiceKind = 'bios' | 'themes' | 'emuls';
export const SERVICE_KINDS: readonly ServiceKind[] = ['bios', 'themes', 'emuls'];
/** Что делать с файлом, который уже есть и отличается. / What to do with an existing, different file. */
export type ExistingFilePolicy = 'replace' | 'keep_old' | 'keep_both';

const THEMES_DIR_RE = /^(themes?|es[-_ ]?themes?|темы)$/i;
const EMULS_DIR_RE = /^(emuls?|emulators?|emus|эмуляторы)$/i;

/** Вид служебной папки по имени. / Service folder kind by name. */
export function serviceKindOfDir(name: string): ServiceKind | null {
  if (isBiosDirName(name)) return 'bios';
  if (THEMES_DIR_RE.test(String(name || '').trim())) return 'themes';
  if (EMULS_DIR_RE.test(String(name || '').trim())) return 'emuls';
  return null;
}

export interface ServicePlanItem {
  kind: ServiceKind;
  file: any;
  /** Подпапки внутри папки назначения. / Subfolders inside the destination folder. */
  segs: string[];
  name: string;
  size: number;
  state: 'new' | 'same' | 'differ';
}

const MAX_SERVICE_DEPTH = 8;

async function subDir(root: any, segs: string[], create: boolean): Promise<any | null> {
  let d = root;
  try {
    for (const s of segs) d = await d.getDirectoryHandle(s, create ? { create: true } : undefined);
    return d;
  } catch {
    return null;
  }
}

/**
 * Одинаковые файлы: на диске через Go (без чтения в окно), иначе по байтам кусками.
 * Same files: on disk through Go (nothing read into the window), else byte chunks.
 */
async function sameHandles(a: any, b: any): Promise<boolean> {
  const disk = await diskSameFile(a, b);
  if (disk !== null) return disk;
  return sameBytes(await openLazyFile(a), await openLazyFile(b));
}

async function sameBytes(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  // Кусками по 8 МБ: целый файл в памяти не нужен. / 8 MB pieces: no whole file in memory.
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

/**
 * План переноса служебных папок из своей папки: папки BIOS → bios/, темы → themes/,
 * эмуляторы → emuls/ (со структурой), отдельные известные BIOS-файлы → bios/.
 * Для каждого файла: новый, такой же (размер и содержимое) или отличается.
 * Plans carrying service folders from the user's folder (see above). Each file is new,
 * the same (size and bytes) or different.
 */
export async function planServiceCarry(
  own: any,
  dests: Partial<Record<ServiceKind, any>>,
  shouldStop: () => boolean = () => false
): Promise<ServicePlanItem[]> {
  const plan: ServicePlanItem[] = [];
  if (!own) return plan;

  const add = async (kind: ServiceKind, fileHandle: any, segs: string[]) => {
    const dest = dests[kind];
    if (!dest) return;
    try {
      const size = await fileSizeOf(fileHandle);
      let state: ServicePlanItem['state'] = 'new';
      const dir = await subDir(dest, segs, false);
      if (dir) {
        try {
          const existing = await dir.getFileHandle(fileHandle.name);
          state = (await sameHandles(fileHandle, existing)) ? 'same' : 'differ';
        } catch {}
      }
      plan.push({ kind, file: fileHandle, segs, name: fileHandle.name, size, state });
    } catch {}
  };

  const takeTree = async (kind: ServiceKind, dir: any, segs: string[], depth: number) => {
    for await (const e of dir.values()) {
      if (shouldStop()) return;
      if (e.name.startsWith('.')) continue;
      if (e.kind === 'directory') {
        if (depth < MAX_SERVICE_DEPTH) await takeTree(kind, e, [...segs, e.name], depth + 1);
      } else await add(kind, e, segs);
    }
  };

  const walk = async (dir: any, depth: number) => {
    for await (const e of dir.values()) {
      if (shouldStop()) return;
      if (e.name.startsWith('.')) continue;
      if (e.kind === 'directory') {
        if (SKIP_DIRS.test(e.name)) continue;
        const kind = serviceKindOfDir(e.name);
        if (kind) {
          await takeTree(kind, e, [], 0);
          continue;
        }
        if (depth < MAX_SERVICE_DEPTH) await walk(e, depth + 1);
      } else {
        // Размер без чтения файла (в нативном режиме getFile читает его целиком).
        // Size without reading the file (in native mode getFile reads all of it).
        if (isKnownBiosFile(e.name, await fileSizeOf(e))) await add('bios', e, []);
      }
    }
  };

  await walk(own, 0);
  return plan;
}

export interface ServiceCarryResult {
  copied: number;
  same: number;
  replaced: number;
  keptOld: number;
  keptBoth: number;
}

/** Переносит файлы по плану с выбранным правилом для отличающихся. / Applies the plan with the chosen rule. */
export async function applyServiceCarry(
  plan: readonly ServicePlanItem[],
  dests: Partial<Record<ServiceKind, any>>,
  policy: ExistingFilePolicy,
  shouldStop: () => boolean = () => false
): Promise<Record<ServiceKind, ServiceCarryResult>> {
  const zero = (): ServiceCarryResult => ({ copied: 0, same: 0, replaced: 0, keptOld: 0, keptBoth: 0 });
  const out = { bios: zero(), themes: zero(), emuls: zero() } as Record<ServiceKind, ServiceCarryResult>;
  for (const it of plan) {
    if (shouldStop()) break;
    const r = out[it.kind];
    if (it.state === 'same') {
      r.same++;
      continue;
    }
    if (it.state === 'differ' && policy === 'keep_old') {
      r.keptOld++;
      continue;
    }
    try {
      const dir = await subDir(dests[it.kind], it.segs, true);
      if (!dir) continue;
      let name = it.name;
      if (it.state === 'differ' && policy === 'keep_both') {
        const taken = new Set<string>();
        for await (const e of dir.values()) taken.add(String(e.name).toLowerCase());
        name = uniqueSiblingName(name, (n) => taken.has(n));
      }
      await copyFileHandle(it.file, dir, name);
      if (it.state === 'new') r.copied++;
      else if (policy === 'replace') r.replaced++;
      else r.keptBoth++;
    } catch {}
  }
  return out;
}

// ---------- остальные виды медиа: фон, карты, мануалы, 3D-коробка… / other media kinds ----------

interface ExtraMediaEntry {
  kind: GameMediaKind;
  handle: any;
  ext: string;
}

/** Медиа папки консоли, которое не входит в 4 основных слота. / Console folder media outside the 4 core slots. */
export interface ExtraMediaIndex {
  byStem: Map<string, ExtraMediaEntry[]>;
  byKey: Map<string, ExtraMediaEntry[]>;
  files: number;
}

const EXTRA_INDEX_DEPTH = 4;

/**
 * Индекс фонов, карт, мануалов и т. п. в папке консоли источника (media/<вид>/, images/<ром>-map…).
 * Index of fan art, maps, manuals etc. in the source console folder.
 */
export async function buildExtraMediaIndex(
  dir: any,
  kinds: ReadonlySet<GameMediaKind>,
  shouldStop: () => boolean = () => false
): Promise<ExtraMediaIndex> {
  const idx: ExtraMediaIndex = { byStem: new Map(), byKey: new Map(), files: 0 };
  if (!dir || kinds.size === 0) return idx;
  const push = (map: Map<string, ExtraMediaEntry[]>, key: string, e: ExtraMediaEntry) => {
    if (!key) return;
    const list = map.get(key) || [];
    list.push(e);
    map.set(key, list);
  };
  const walk = async (d: any, prefix: string, depth: number) => {
    for await (const e of d.values()) {
      if (shouldStop()) return;
      const name = String(e.name || '');
      if (!name || name.startsWith('.')) continue;
      if (e.kind === 'directory') {
        if (/^(_duplicates_1g1r|_baddumps_junk|hackroms|patch)$/i.test(name)) continue;
        if (depth < EXTRA_INDEX_DEPTH) await walk(e, prefix ? `${prefix}/${name}` : name, depth + 1);
        continue;
      }
      const c = classifyGameMediaFile(name, prefix);
      if (!c || !kinds.has(c.kind)) continue;
      const entry: ExtraMediaEntry = { kind: c.kind, handle: e, ext: extOf(name) };
      push(idx.byStem, c.stem.toLowerCase(), entry);
      const key = gameMediaNameKey(c.stem);
      if (key && !/^\d+$/.test(key)) push(idx.byKey, key, entry);
      idx.files++;
    }
  };
  await walk(dir, '', 0);
  return idx;
}

/**
 * Копирует дополнительное медиа рома под новым именем по раскладке проекта
 * (images/<ром>-fanart.png, images/<ром>-map.png, manuals/<ром>.pdf …).
 * Copies a ROM's extra media under the new name, in the project layout.
 */
export async function carryExtraMedia(
  idx: ExtraMediaIndex | null,
  romStem: string,
  title: string,
  destHome: any,
  newStem: string,
  policy: ExistingFilePolicy = 'keep_old'
): Promise<CarryMediaResult> {
  const out: CarryMediaResult = { copied: 0, skipped: 0 };
  if (!idx || idx.files === 0 || !destHome || !newStem) return out;
  let list = idx.byStem.get(romStem.toLowerCase());
  if (!list) {
    for (const k of [gameMediaNameKey(romStem), gameMediaNameKey(title)]) {
      if (!k || /^\d+$/.test(k)) continue;
      list = idx.byKey.get(k);
      if (list) break;
    }
  }
  if (!list) return out;
  // Один файл на вид и расширение (карта PNG и карта PDF — разные файлы). / One file per kind and extension.
  const seen = new Set<string>();
  for (const e of list) {
    const target = gameMediaTargetPath(e.kind, newStem, e.ext);
    if (seen.has(target.toLowerCase())) continue;
    seen.add(target.toLowerCase());
    try {
      const segs = target.split('/');
      const name = segs.pop()!;
      const dir = await subDir(destHome, segs, true);
      if (!dir) continue;
      const size = await fileSizeOf(e.handle);
      if (await fileAlreadyPlaced(dir, name, size)) {
        out.skipped++;
        continue;
      }
      let exists = false;
      try {
        await dir.getFileHandle(name);
        exists = true;
      } catch {}
      if (exists && policy !== 'replace') {
        out.skipped++;
        continue;
      }
      await copyFileHandle(e.handle, dir, name);
      out.copied++;
    } catch {
      // Один битый файл не останавливает перенос. / One broken file does not stop the transfer.
    }
  }
  return out;
}

// ---------- патчи и читы: в patch/ и cheats/ папки консоли / patches and cheats ----------

export interface LooseCarryResult {
  copied: number;
  same: number;
  keptOld: number;
  replaced: number;
  keptBoth: number;
  /** Консоль не понятна — не перенесены. / Console unknown: not carried. */
  unplaced: string[];
}

export const emptyLooseResult = (): LooseCarryResult => ({ copied: 0, same: 0, keptOld: 0, replaced: 0, keptBoth: 0, unplaced: [] });

/**
 * Кладёт файл в папку назначения: такой же (размер и байты) пропускается, отличающийся — по правилу.
 * Writes a file into the destination: the same one is skipped, a different one follows the policy.
 */
export async function carryOneFile(
  srcHandle: any,
  dir: any,
  name: string,
  policy: ExistingFilePolicy,
  res: LooseCarryResult
): Promise<void> {
  // Ни исходник, ни файл на месте не читаются в окно: размер из списка папки, сравнение и копия
  // на диске (Go) или кусками. Иначе на десятках тысяч файлов окно падает (Out of Memory).
  // Neither file is read into the window: size from the listing, compare and copy on disk (Go) or
  // in pieces. Otherwise tens of thousands of files crash the window (Out of Memory).
  let existing: any = null;
  try {
    existing = await dir.getFileHandle(name);
  } catch {}
  if (existing) {
    if (await sameHandles(srcHandle, existing)) {
      res.same++;
      return;
    }
    if (policy === 'keep_old') {
      res.keptOld++;
      return;
    }
    if (policy === 'keep_both') {
      const taken = new Set<string>();
      for await (const e of dir.values()) taken.add(String(e.name).toLowerCase());
      await copyFileHandle(srcHandle, dir, uniqueSiblingName(name, (n) => taken.has(n)));
      res.keptBoth++;
      return;
    }
    await copyFileHandle(srcHandle, dir, name);
    res.replaced++;
    return;
  }
  await copyFileHandle(srcHandle, dir, name);
  res.copied++;
}

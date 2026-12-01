// Действия над одним ромом из полного вида игры: имя файла, копии под устройства, медиа.
// Здесь только работа с папками (handle'ами) и чистые функции; состояние сеанса правит App.
//
// Actions on one ROM from the full game view: file name, device copies, media.
// Only folder (handle) work and pure functions live here; App updates the session state.

import { rewriteCue } from './romCheckActions.ts';
import type { GameMediaKind } from './gameMediaKinds.ts';
import type { UnifiedGameRow } from '../components/FigmaConceptStudio';

/**
 * Папка готовых копий рядом с ромом. Скан пропускает папки с точкой, сборка берёт копию отсюда
 * вместо конвертации.
 * The prepared-copies folder next to the ROM. The scan skips dot folders; a build takes the copy
 * from here instead of converting.
 */
export const COPIES_DIR = '.aegis-copies';

/** Итог действия для окна: код текста и параметры. / An action outcome: text code and params. */
export interface RomActionResult {
  ok: boolean;
  code: string;
  params?: Record<string, string | number>;
}

/** Итог действия, после которого строку базы надо поправить или убрать. / An outcome that patches or removes the database row. */
export interface RomRowActionResult extends RomActionResult {
  rowPatch?: Partial<UnifiedGameRow>;
  removed?: boolean;
}

export interface RomMediaAddResult extends RomActionResult {
  /** Поле gamelist.xml, которое задаёт файл. / The gamelist.xml field the file sets. */
  field?: 'image' | 'thumbnail' | 'marquee' | 'video';
  /** Путь для gamelist.xml (./images/…). / The gamelist.xml path. */
  path?: string;
}

/** Действия над ромом, которые выполняет App (папки и сеанс). / ROM actions App performs (folders and session). */
export interface RomActionsApi {
  renameFile: (row: UnifiedGameRow, newStem: string) => Promise<RomRowActionResult>;
  move: (row: UnifiedGameRow) => Promise<RomRowActionResult>;
  remove: (row: UnifiedGameRow) => Promise<RomRowActionResult>;
  reveal: (row: UnifiedGameRow) => Promise<RomActionResult>;
  listCopies: (row: UnifiedGameRow) => Promise<PreparedCopy[] | null>;
  createCopy: (row: UnifiedGameRow, ext: string) => Promise<RomActionResult>;
  deleteCopy: (row: UnifiedGameRow, name: string) => Promise<RomActionResult>;
  listMedia: (row: UnifiedGameRow) => Promise<RomMediaFile[] | null>;
  deleteMedia: (row: UnifiedGameRow, key: string) => Promise<RomActionResult>;
  addMedia: (row: UnifiedGameRow, kind: GameMediaKind, file: File) => Promise<RomMediaAddResult>;
}

export const stemOf = (name: string): string => String(name || '').replace(/\.[^/.]+$/, '');
export const extOf = (name: string): string => {
  const i = String(name || '').lastIndexOf('.');
  return i <= 0 ? '' : name.slice(i).toLowerCase();
};

/**
 * Имя файла без запрещённых в Windows символов, без точек и пробелов на конце.
 * A file name stem without characters Windows forbids and without trailing dots or spaces.
 */
export function sanitizeFileStem(name: string): string {
  return String(name || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
}

// ---------- Копии под устройства / Device copies ----------

/** Источник для правил конвертации: .cue с дорожками — это .bin+.cue. / Source format for the conversion rules. */
export function sourceExtFor(fileName: string, companions: string[] = []): string {
  const ext = extOf(fileName);
  if (ext === '.cue') return companions.some((n) => extOf(n) === '.img') ? '.img+.cue' : '.bin+.cue';
  return ext;
}

/** Готовая копия рома в формате ext или null. / The ROM's prepared copy in format ext, or null. */
export async function findPreparedCopy(romDir: any, romFileName: string, ext: string): Promise<File | null> {
  if (!romDir || !romFileName || !ext) return null;
  try {
    const dir = await romDir.getDirectoryHandle(COPIES_DIR);
    const fh = await dir.getFileHandle(`${stemOf(romFileName)}${ext.toLowerCase()}`);
    const f: File = await fh.getFile();
    return f && f.size > 0 ? f : null;
  } catch {
    return null;
  }
}

export interface PreparedCopy {
  name: string;
  ext: string;
  size: number;
}

/** Готовые копии для этих имён файлов (без расширения). / Prepared copies for these file stems. */
export async function listPreparedCopies(romDir: any, stems: string[]): Promise<PreparedCopy[]> {
  const out: PreparedCopy[] = [];
  if (!romDir) return out;
  const want = new Set(stems.map((s) => s.toLowerCase()));
  let dir: any;
  try {
    dir = await romDir.getDirectoryHandle(COPIES_DIR);
  } catch {
    return out;
  }
  try {
    for await (const e of dir.values()) {
      if (e.kind !== 'file' || !want.has(stemOf(e.name).toLowerCase())) continue;
      let size = 0;
      try {
        size = (await e.getFile()).size || 0;
      } catch {}
      out.push({ name: e.name, ext: extOf(e.name), size });
    }
  } catch {}
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function removePreparedCopy(romDir: any, name: string): Promise<boolean> {
  try {
    const dir = await romDir.getDirectoryHandle(COPIES_DIR);
    await dir.removeEntry(name);
    return true;
  } catch {
    return false;
  }
}

/** Копии едут за переименованным ромом. / Copies follow a renamed ROM. */
export async function renamePreparedCopies(romDir: any, oldStem: string, newStem: string): Promise<number> {
  if (!romDir || oldStem === newStem) return 0;
  let dir: any;
  try {
    dir = await romDir.getDirectoryHandle(COPIES_DIR);
  } catch {
    return 0;
  }
  const names: string[] = [];
  try {
    for await (const e of dir.values()) {
      if (e.kind === 'file' && stemOf(e.name).toLowerCase() === oldStem.toLowerCase()) names.push(e.name);
    }
  } catch {}
  let n = 0;
  for (const name of names) {
    try {
      await moveInDir(dir, name, `${newStem}${extOf(name)}`);
      n++;
    } catch {}
  }
  return n;
}

export async function writeBytes(dir: any, name: string, data: BufferSource | Blob | string): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  if (data instanceof Blob && typeof data.stream === 'function') {
    await data.stream().pipeTo(w);
    return;
  }
  await w.write(data);
  await w.close();
}

// ---------- Переименование файла / File rename ----------

async function exists(dir: any, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

async function moveInDir(dir: any, from: string, to: string): Promise<void> {
  if (from === to) return;
  const fh = await dir.getFileHandle(from);
  if (typeof fh.move === 'function') {
    try {
      await fh.move(to);
      return;
    } catch {}
  }
  const f: File = await fh.getFile();
  await writeBytes(dir, to, f);
  // Регистр поменялся — тот же файл в Windows, удалять нельзя. / Case-only change: same file on Windows.
  if (from.toLowerCase() !== to.toLowerCase()) await dir.removeEntry(from);
}

/**
 * Новое имя спутника: имя рома в начале меняется на новое (Игра (Track 2).bin).
 * A companion's new name: the ROM's name at the start is replaced (Game (Track 2).bin).
 */
export function companionNewName(companion: string, oldStem: string, newStem: string): string {
  if (companion.toLowerCase().startsWith(oldStem.toLowerCase())) return newStem + companion.slice(oldStem.length);
  return companion;
}

export interface RenamePlan {
  main: { from: string; to: string };
  companions: Array<{ from: string; to: string }>;
}

export function planRomRename(fileName: string, companions: string[], newStem: string): RenamePlan {
  const oldStem = stemOf(fileName);
  return {
    main: { from: fileName, to: `${newStem}${fileName.slice(oldStem.length)}` },
    companions: companions
      .map((c) => ({ from: c, to: companionNewName(c, oldStem, newStem) }))
      .filter((x) => x.from !== x.to),
  };
}

/**
 * Переименовывает ром и его дорожки в папке. В .cue ссылки на дорожки переписываются.
 * Renames the ROM and its tracks in the folder. A .cue gets its track references rewritten.
 */
export async function renameRomInDir(
  dir: any,
  fileName: string,
  companions: string[],
  newStem: string
): Promise<RomActionResult & { newName?: string }> {
  const plan = planRomRename(fileName, companions, newStem);
  if (plan.main.to === fileName) return { ok: true, code: 'renameSame' };
  const targets = [plan.main, ...plan.companions];
  for (const x of targets) {
    if (x.to.toLowerCase() !== x.from.toLowerCase() && (await exists(dir, x.to))) {
      return { ok: false, code: 'renameExists', params: { name: x.to } };
    }
  }
  for (const c of plan.companions) await moveInDir(dir, c.from, c.to);
  if (extOf(fileName) === '.cue' && plan.companions.length > 0) {
    const f: File = await (await dir.getFileHandle(fileName)).getFile();
    const text = await f.text();
    const map = new Map(plan.companions.map((c) => [c.from, c.to] as const));
    await writeBytes(dir, fileName, rewriteCue(text, map));
  }
  await moveInDir(dir, fileName, plan.main.to);
  return { ok: true, code: 'renamed', params: { name: plan.main.to }, newName: plan.main.to };
}

// ---------- Медиа / Media ----------

/** Файл медиа рома для окна действий. / A ROM media file for the actions panel. */
export interface RomMediaFile {
  /** Откуда файл и путь от папки: «0:images/x.png». / Base index and path: "0:images/x.png". */
  key: string;
  kind: GameMediaKind;
  name: string;
  rel: string;
  size: number;
  url: string;
}

const SUFFIX_FOR: Partial<Record<GameMediaKind, string>> = {
  boxart: 'image',
  box3d: 'box3d',
  boxback: 'boxback',
  image: 'mix',
  snap: 'thumb',
  title: 'title',
  screenmarquee: 'screenmarquee',
  steamgrid: 'steamgrid',
  fanart: 'fanart',
  support: 'cartridge',
  supporttexture: 'supporttexture',
  map: 'map',
  bezel: 'bezel',
  tips: 'tips',
};

/** Виды, которые можно добавить вручную. / Kinds that can be added by hand. */
export const ADDABLE_MEDIA_KINDS: GameMediaKind[] = [
  'boxart',
  'snap',
  'title',
  'marquee',
  'video',
  'box3d',
  'boxback',
  'fanart',
  'support',
  'map',
  'bezel',
  'manual',
];

/**
 * Куда положить медиа вида kind (раскладка проекта рядом с ромами), и какое поле gamelist.xml оно задаёт.
 * Where a media file of this kind goes (the project layout next to the ROMs) and which gamelist.xml field it sets.
 */
export function mediaTargetFor(
  kind: GameMediaKind,
  stem: string,
  pickedName: string
): { dir: string; name: string; field?: 'image' | 'thumbnail' | 'marquee' | 'video' } {
  const ext = extOf(pickedName) || (kind === 'video' ? '.mp4' : kind === 'manual' ? '.pdf' : '.png');
  if (kind === 'video') return { dir: 'videos', name: `${stem}-video${ext}`, field: 'video' };
  if (kind === 'manual') return { dir: 'manuals', name: `${stem}-manual${ext}` };
  if (kind === 'marquee') return { dir: 'marquees', name: `${stem}-marquee${ext}`, field: 'marquee' };
  const field = kind === 'boxart' ? 'image' : kind === 'snap' ? 'thumbnail' : undefined;
  return { dir: 'images', name: `${stem}-${SUFFIX_FOR[kind] || kind}${ext}`, field };
}

export async function writeMediaFile(base: any, target: { dir: string; name: string }, file: File): Promise<void> {
  const dir = await base.getDirectoryHandle(target.dir, { create: true });
  await writeBytes(dir, target.name, file);
}

/** Удаляет файл по пути от папки (images/x.png, media/box2dfront/x.png). / Removes a file by its path from the folder. */
export async function removeRelFile(base: any, rel: string): Promise<boolean> {
  const parts = String(rel || '').split(/[\\/]/).filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === '..' || p === '.')) return false;
  try {
    let d = base;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
    await d.removeEntry(parts[parts.length - 1]);
    return true;
  } catch {
    return false;
  }
}

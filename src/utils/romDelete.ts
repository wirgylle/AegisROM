// Удаление ромов из библиотеки: только из базы или насовсем вместе со связанными файлами.
// Deleting ROMs from the library: from the database only, or for good with the related files.
//
// RU: Здесь логика без React: какие файлы относятся к игре (ром, дорожки .cue, диски и .m3u,
// медиа, мануалы, сохранения и их история, готовые копии, патчи), какие из них нельзя трогать,
// потому что они нужны другому рому, и само удаление (в корзину через Go или через папку).
// Папки — это FileSystemDirectoryHandle или shim из nativeFs.ts (одинаковый интерфейс).
// Ключ папки (dirKey) — путь папки от корня библиотеки в нижнем регистре, как в relativePath записи.
//
// EN: React-free logic: which files belong to a game (ROM, .cue tracks, discs and .m3u, media,
// manuals, saves and their history, prepared copies, patches), which of them must stay because
// another ROM needs them, and the deletion itself (to the Recycle Bin via Go or through the folder).
// Folders are FileSystemDirectoryHandle or the nativeFs.ts shim (same interface).
// A folder key (dirKey) is the folder path from the library root in lower case, as in a record's relativePath.

import { parseCue } from './romCheck.ts';
import { classifyGameMediaFile, listGameMediaInDir, mediaStemMatches } from './gameMediaKinds.ts';
import { SAVE_HISTORY_DIR, saveHistoryRootFor, saveSuffixOf } from './saveFiles.ts';
import { COPIES_DIR } from './romActions.ts';
import { PATCH_DIR } from './romHacks.ts';
import type { UnifiedGameRow } from '../components/FigmaConceptStudio';

export type DeleteKind =
  | 'rom'
  | 'track'
  | 'playlist'
  | 'media'
  | 'manual'
  | 'save'
  | 'saveHistory'
  | 'copy'
  | 'patch';

/** Группы в окне подтверждения. rom всегда включена. / Groups in the confirm window; rom is always on. */
export type DeleteCategory = 'rom' | 'media' | 'manual' | 'saves' | 'copies' | 'patches';

export const DELETE_CATEGORIES: readonly DeleteCategory[] = ['rom', 'media', 'manual', 'saves', 'copies', 'patches'];

export function categoryOf(kind: DeleteKind): DeleteCategory {
  switch (kind) {
    case 'rom':
    case 'track':
    case 'playlist':
      return 'rom';
    case 'media':
      return 'media';
    case 'manual':
      return 'manual';
    case 'save':
    case 'saveHistory':
      return 'saves';
    case 'copy':
      return 'copies';
    case 'patch':
      return 'patches';
  }
}

/** Виды, которые ищутся по имени рома (stem), а не по точному пути. / Kinds found by the ROM name, not by exact path. */
const STEM_KINDS: ReadonlySet<DeleteKind> = new Set<DeleteKind>(['media', 'manual', 'save', 'saveHistory', 'copy', 'patch']);
const LOOSE_KINDS: ReadonlySet<DeleteKind> = new Set<DeleteKind>(['media', 'manual']);

export const PATCH_EXTS: ReadonlySet<string> = new Set(['.ips', '.bps', '.ups', '.xdelta', '.vcdiff', '.ppf', '.aps']);

export interface DeleteFile {
  rowId: string;
  kind: DeleteKind;
  /** Папка, где лежит файл (handle). / The folder holding the file (handle). */
  dir: any;
  name: string;
  /** Путь для показа: папка от корня библиотеки + имя. / Display path. */
  display: string;
  size: number;
  /** File / LazyFile: по нему nativePathOf даёт путь на диске. / Gives the disk path via nativePathOf. */
  file?: any;
  /** Папка-владелец для проверки «нужен другому рому». / Owner folder for the "needed by another ROM" check. */
  ownerDir: string;
  /** Имя рома, по которому файл найден. / The ROM name the file was matched by. */
  stem: string;
  /** Совпало ли имя точно (а не только по ключу без скобок). / Whether the name matched exactly. */
  exact: boolean;
  /** Уникальный ключ файла. / Unique file key. */
  key: string;
}

export interface KeptFile {
  file: DeleteFile;
  /** used — на этот файл ссылается другой ром; sharedName — то же имя у другого рома. */
  reason: 'used' | 'sharedName';
  /** Чей файл (имя другого рома или файла). / Whose file (another ROM or file name). */
  by: string;
}

// ---------- Ключи и имена / Keys and names ----------

export const normRel = (p: string): string =>
  String(p || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .join('/')
    .toLowerCase();

/** Папка пути (регистр сохраняется). / The folder of a path (case kept). */
export const dirOfRel = (p: string): string => {
  const parts = String(p || '').replace(/\\/g, '/').split('/').filter(Boolean);
  parts.pop();
  return parts.join('/');
};

const baseOfRel = (p: string): string => String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() || '';

export const stemOfName = (name: string): string => {
  const b = baseOfRel(name);
  const i = b.lastIndexOf('.');
  return i > 0 ? b.slice(0, i) : b;
};

export const extOfName = (name: string): string => {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i).toLowerCase() : '';
};

export const fileKey = (dirKey: string, name: string): string => `${normRel(dirKey)}/${String(name).toLowerCase()}`;

// ---------- Что остаётся в библиотеке / What stays in the library ----------

/** Запись базы, нужная для проверки (подмножество UnifiedGameRow). / The record fields the check needs. */
export interface RowLike {
  id: string;
  title?: string;
  relativePath?: string;
  oldFile?: string;
  isMultiDisc?: boolean;
  multiDiscFolderName?: string;
  m3uFileName?: string;
  discs?: Array<{ relativePath?: string; oldFile?: string }>;
}

export interface RemainingIndex {
  /** Файлы, на которые ссылаются оставшиеся ромы: ключ → чей. / Files used by remaining ROMs: key → owner. */
  files: Map<string, string>;
  /** Имена оставшихся ромов по папкам. / Remaining ROM names per folder. */
  stems: Map<string, Array<{ stem: string; by: string }>>;
}

export function emptyRemaining(): RemainingIndex {
  return { files: new Map(), stems: new Map() };
}

export function addRemainingStem(idx: RemainingIndex, dirKey: string, stem: string, by: string): void {
  const s = String(stem || '').trim();
  if (!s) return;
  const k = normRel(dirKey);
  const list = idx.stems.get(k) || [];
  if (!list.some((x) => x.stem.toLowerCase() === s.toLowerCase())) list.push({ stem: s, by });
  idx.stems.set(k, list);
}

export function addRemainingFile(idx: RemainingIndex, dirKey: string, name: string, by: string): void {
  if (!name) return;
  const k = fileKey(dirKey, name);
  if (!idx.files.has(k)) idx.files.set(k, by);
}

/**
 * Индекс того, что остаётся: все записи, кроме удаляемых. Многодисковая игра даёт имя и в своей папке,
 * и в папке консоли (там её медиа и .m3u).
 * The index of what stays: all records except the deleted ones. A multi-disc game adds its name both
 * in its own folder and in the console folder (where its media and .m3u live).
 */
export function indexRemainingRows(rows: RowLike[], deletingIds: ReadonlySet<string>): RemainingIndex {
  const idx = emptyRemaining();
  for (const r of rows) {
    if (deletingIds.has(r.id)) continue;
    const by = String(baseOfRel(r.relativePath || '') || r.oldFile || r.title || r.id);
    const multi = Boolean(r.isMultiDisc || (r.discs && r.discs.length > 1));
    const paths = [r.relativePath, ...(r.discs || []).map((d) => d.relativePath)].filter(Boolean) as string[];
    for (const p of paths) {
      addRemainingFile(idx, dirOfRel(p), baseOfRel(p), by);
      addRemainingStem(idx, dirOfRel(p), stemOfName(p), by);
    }
    if (!multi) {
      if (r.relativePath && r.oldFile) addRemainingStem(idx, dirOfRel(r.relativePath), stemOfName(r.oldFile), by);
      continue;
    }
    const gameDir = dirOfRel(r.relativePath || paths[0] || '');
    const consoleDir = dirOfRel(gameDir);
    const names = [r.multiDiscFolderName, r.m3uFileName ? stemOfName(r.m3uFileName) : ''].filter(Boolean) as string[];
    for (const n of names) {
      addRemainingStem(idx, gameDir, n, by);
      addRemainingStem(idx, consoleDir, n, by);
    }
    if (r.m3uFileName) {
      addRemainingFile(idx, gameDir, r.m3uFileName, by);
      addRemainingFile(idx, consoleDir, r.m3uFileName, by);
    }
  }
  return idx;
}

/** Строки .m3u: имена дисков. / .m3u lines: disc names. */
export function parseM3u(text: string): string[] {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

/** Дорожки .gdi (Dreamcast): имя в кавычках или пятое поле. / .gdi tracks: quoted name or the fifth field. */
export function parseGdi(text: string): string[] {
  return String(text || '')
    .split(/\r?\n/)
    .slice(1)
    .map((l) => /^\s*\d+\s+\d+\s+\d+\s+\d+\s+(?:"([^"]+)"|(\S+))/.exec(l))
    .map((m) => (m ? m[1] || m[2] : ''))
    .filter(Boolean);
}

/**
 * Файлы рома в папке, которые не удаляются: их имена тоже защищают медиа и сохранения, а .cue/.m3u
 * защищают дорожки и диски, на которые ссылаются. isRomFile — расширение рома.
 * ROM files in the folder that are not deleted: their names protect media and saves too, and .cue/.m3u
 * protect the tracks and discs they point to. isRomFile: a ROM extension.
 */
export async function protectFolderSiblings(
  idx: RemainingIndex,
  dir: any,
  dirKey: string,
  deletingKeys: ReadonlySet<string>,
  isRomFile: (name: string) => boolean
): Promise<void> {
  if (!dir) return;
  const entries: any[] = [];
  try {
    for await (const e of dir.values()) if (e.kind === 'file' && !String(e.name).startsWith('.')) entries.push(e);
  } catch {
    return;
  }
  for (const e of entries) {
    const name = String(e.name);
    if (deletingKeys.has(fileKey(dirKey, name))) continue;
    const ext = extOfName(name);
    if (!isRomFile(name) && ext !== '.cue' && ext !== '.m3u' && ext !== '.gdi') continue;
    addRemainingStem(idx, dirKey, stemOfName(name), name);
    if (ext !== '.cue' && ext !== '.m3u' && ext !== '.gdi') continue;
    try {
      const text: string = String(await (await e.getFile()).text());
      const refs: string[] =
        ext === '.cue'
          ? parseCue(text).map((r) => r.file)
          : ext === '.m3u'
          ? parseM3u(text)
          : parseGdi(text);
      for (const ref of refs) {
        const parts = String(ref).replace(/\\/g, '/').split('/').filter(Boolean);
        const refName = parts.pop() || '';
        const refDir = parts.length ? normRel(`${dirKey}/${parts.join('/')}`) : dirKey;
        addRemainingFile(idx, refDir, refName, name);
      }
    } catch {}
  }
}

/**
 * Делит найденные файлы на «удалить» и «оставить». Файл остаётся, если на него ссылается другой ром,
 * или его имя совпадает с именем другого рома в той же папке. Медиа ищутся и по ключу без скобок
 * («Contra (USA)» ~ «Contra (Japan)»): такое неточное совпадение не удаляет файл, если рядом есть
 * другой ром с тем же ключом.
 * Splits the found files into "delete" and "keep". A file stays when another ROM points to it, or its
 * name matches another ROM in the same folder. Media are also matched by a bracket-free key; such a loose
 * match does not delete a file when another ROM with the same key is next to it.
 */
export function splitShared(files: DeleteFile[], idx: RemainingIndex): { remove: DeleteFile[]; kept: KeptFile[] } {
  const remove: DeleteFile[] = [];
  const kept: KeptFile[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    if (seen.has(f.key)) continue;
    seen.add(f.key);
    if (!STEM_KINDS.has(f.kind)) {
      const by = idx.files.get(fileKey(f.ownerDir, f.name));
      if (by) kept.push({ file: f, reason: 'used', by });
      else remove.push(f);
      continue;
    }
    const others = idx.stems.get(normRel(f.ownerDir)) || [];
    const low = f.stem.trim().toLowerCase();
    const exactOther = others.find((o) => o.stem.trim().toLowerCase() === low);
    if (exactOther) {
      kept.push({ file: f, reason: 'sharedName', by: exactOther.by });
      continue;
    }
    if (LOOSE_KINDS.has(f.kind) && !f.exact) {
      const looseOther = others.find((o) => mediaStemMatches(f.stem, [o.stem]));
      if (looseOther) {
        kept.push({ file: f, reason: 'sharedName', by: looseOther.by });
        continue;
      }
    }
    remove.push(f);
  }
  return { remove, kept };
}

// ---------- Поиск файлов игры / Finding a game's files ----------

/** Один файл рома: одиночная игра или один диск. / One ROM file: a single game or one disc. */
export interface DeleteUnit {
  fileName: string;
  /** Папка файла от корня библиотеки. / The file's folder from the library root. */
  dirKey: string;
  dir: any;
  file?: any;
  companions?: any[];
  cueText?: string;
}

export interface DeleteGameInput {
  rowId: string;
  title: string;
  units: DeleteUnit[];
  multi: boolean;
  /** Папка консоли (handle и ключ): медиа и .m3u многодисковой игры. / Console folder: media and .m3u of a multi-disc game. */
  consoleDir?: any;
  consoleDirKey?: string;
  /** Имена для поиска медиа (как у полного вида игры). / Names to look media up by. */
  mediaStems: string[];
  /** Где искать медиа: папка консоли и отдельная папка медиа (единая папка). / Where to look for media. */
  mediaBases: Array<{ dir: any; label: string }>;
  m3uFileName?: string;
  /** Патчи, найденные сканом (имена в patch/). / Patches found by the scan (names in patch/). */
  patchNames?: string[];
}

const joinDisplay = (dirKey: string, name: string, dirLabel?: string) =>
  [dirLabel ?? dirKey, name].filter(Boolean).join('/');

async function listDirFiles(dir: any): Promise<any[]> {
  const out: any[] = [];
  if (!dir) return out;
  try {
    for await (const e of dir.values()) if (e.kind === 'file') out.push(e);
  } catch {}
  return out;
}

async function subDir(dir: any, name: string): Promise<any | null> {
  if (!dir) return null;
  try {
    return await dir.getDirectoryHandle(name);
  } catch {
    return null;
  }
}

async function sizeOf(e: any): Promise<{ size: number; file?: any }> {
  try {
    const f = await e.getFile();
    return { size: Number(f?.size || 0), file: f };
  } catch {
    return { size: 0 };
  }
}

const baseName = (p: string) => String(p || '').replace(/\\/g, '/').split('/').pop() || '';

/**
 * Все файлы одной игры на диске (без проверки на общие файлы — её делает splitShared).
 * Every file of one game on disk (no shared check here; splitShared does it).
 */
export async function collectGameFiles(g: DeleteGameInput): Promise<DeleteFile[]> {
  const out: DeleteFile[] = [];
  const keys = new Set<string>();
  const push = (f: Omit<DeleteFile, 'rowId' | 'key'> & { keyDir?: string }) => {
    const key = `${normRel(f.keyDir ?? f.ownerDir)}|${f.kind === 'media' || f.kind === 'manual' ? f.display.toLowerCase() : f.name.toLowerCase()}`;
    if (keys.has(key)) return;
    keys.add(key);
    const { keyDir: _k, ...rest } = f;
    out.push({ ...rest, rowId: g.rowId, key });
  };

  // 1. Ром, сопутствующие файлы, дорожки .cue. / ROM, companions, .cue tracks.
  const romStems = new Set<string>();
  for (const u of g.units) {
    if (!u.dir || !u.fileName) continue;
    romStems.add(stemOfName(u.fileName));
    const listing = await listDirFiles(u.dir);
    const byLower = new Map(listing.map((e) => [String(e.name).toLowerCase(), e] as const));
    const addRomFile = async (name: string, kind: DeleteKind, file?: any) => {
      const e = byLower.get(name.toLowerCase());
      if (!e && !file) return;
      const real = e ? String(e.name) : name;
      const s = file ? { size: Number(file.size || 0), file } : await sizeOf(e);
      push({ kind, dir: u.dir, name: real, display: joinDisplay(u.dirKey, real), size: s.size, file: s.file, ownerDir: u.dirKey, stem: stemOfName(real), exact: true });
    };
    await addRomFile(u.fileName, 'rom', u.file);
    for (const c of u.companions || []) await addRomFile(String(c.name), 'track', c);
    if (extOfName(u.fileName) === '.cue') {
      let text = u.cueText || '';
      if (!text) {
        try {
          text = await (u.file || (await byLower.get(u.fileName.toLowerCase())?.getFile()))?.text();
        } catch {}
      }
      for (const ref of parseCue(text || '')) await addRomFile(baseName(ref.file), 'track');
    }
    if (extOfName(u.fileName) === '.gdi') {
      try {
        const text = String(await (u.file || (await byLower.get(u.fileName.toLowerCase())?.getFile()))?.text());
        for (const ref of parseGdi(text)) await addRomFile(baseName(ref), 'track');
      } catch {}
    }
  }

  // 2. Плейлист .m3u многодисковой игры: в папке дисков и в папке консоли. / The .m3u: in the disc folder and the console folder.
  const m3uStem = g.m3uFileName ? stemOfName(g.m3uFileName) : '';
  if (g.multi && g.m3uFileName) {
    const places: Array<{ dir: any; key: string }> = [];
    const firstDir = g.units.find((u) => u.dir);
    if (firstDir) places.push({ dir: firstDir.dir, key: firstDir.dirKey });
    if (g.consoleDir && g.consoleDirKey !== undefined) places.push({ dir: g.consoleDir, key: g.consoleDirKey });
    for (const p of places) {
      try {
        const fh = await p.dir.getFileHandle(g.m3uFileName);
        const s = await sizeOf(fh);
        push({ kind: 'playlist', dir: p.dir, name: g.m3uFileName, display: joinDisplay(p.key, g.m3uFileName), size: s.size, file: s.file, ownerDir: p.key, stem: m3uStem, exact: true });
      } catch {}
    }
  }

  // 3. Сохранения, история сохранений, готовые копии, патчи — по имени каждого файла рома (и .m3u).
  //    Saves, save history, prepared copies, patches — by each ROM file name (and the .m3u).
  const unitDirs = new Map<string, { dir: any; key: string; stems: Set<string> }>();
  for (const u of g.units) {
    if (!u.dir) continue;
    const k = normRel(u.dirKey);
    const slot = unitDirs.get(k) || { dir: u.dir, key: u.dirKey, stems: new Set<string>() };
    slot.stems.add(stemOfName(u.fileName));
    if (m3uStem) slot.stems.add(m3uStem);
    unitDirs.set(k, slot);
  }
  if (g.multi && m3uStem && g.consoleDir && g.consoleDirKey !== undefined) {
    const k = normRel(g.consoleDirKey);
    const slot = unitDirs.get(k) || { dir: g.consoleDir, key: g.consoleDirKey, stems: new Set<string>() };
    slot.stems.add(m3uStem);
    unitDirs.set(k, slot);
  }
  for (const slot of unitDirs.values()) {
    const stems = [...slot.stems].filter(Boolean);
    const lowStems = new Set(stems.map((s) => s.toLowerCase()));
    for (const e of await listDirFiles(slot.dir)) {
      const name = String(e.name);
      for (const st of stems) {
        if (saveSuffixOf(name, st)) {
          const s = await sizeOf(e);
          push({ kind: 'save', dir: slot.dir, name, display: joinDisplay(slot.key, name), size: s.size, file: s.file, ownerDir: slot.key, stem: st, exact: true });
          break;
        }
      }
      if (PATCH_EXTS.has(extOfName(name)) && lowStems.has(stemOfName(name).toLowerCase())) {
        const s = await sizeOf(e);
        push({ kind: 'patch', dir: slot.dir, name, display: joinDisplay(slot.key, name), size: s.size, file: s.file, ownerDir: slot.key, stem: stemOfName(name), exact: true });
      }
    }
    const hist = await saveHistoryRootFor(slot.dir, false).catch(() => null);
    for (const st of stems) {
      const h = hist ? await subDir(hist, st) : null;
      if (!h) continue;
      for (const e of await listDirFiles(h)) {
        const s = await sizeOf(e);
        const rel = `${SAVE_HISTORY_DIR}/${st}`;
        push({ kind: 'saveHistory', dir: h, name: String(e.name), display: joinDisplay(slot.key, `${rel}/${e.name}`), size: s.size, file: s.file, ownerDir: slot.key, stem: st, exact: true, keyDir: `${slot.key}/${rel}` });
      }
    }
    const copies = await subDir(slot.dir, COPIES_DIR);
    for (const e of await listDirFiles(copies)) {
      const name = String(e.name);
      if (!lowStems.has(stemOfName(name).toLowerCase())) continue;
      const s = await sizeOf(e);
      push({ kind: 'copy', dir: copies, name, display: joinDisplay(slot.key, `${COPIES_DIR}/${name}`), size: s.size, file: s.file, ownerDir: slot.key, stem: stemOfName(name), exact: true, keyDir: `${slot.key}/${COPIES_DIR}` });
    }
    const patchDir = await subDir(slot.dir, PATCH_DIR);
    const wantPatches = new Set((g.patchNames || []).map((n) => n.toLowerCase()));
    for (const e of await listDirFiles(patchDir)) {
      const name = String(e.name);
      const byStem = PATCH_EXTS.has(extOfName(name)) && lowStems.has(stemOfName(name).toLowerCase());
      if (!byStem && !wantPatches.has(name.toLowerCase())) continue;
      const s = await sizeOf(e);
      // Патч из списка скана подходит к рому по CRC: его имя проверяем как имя рома. / A scan-listed patch fits by CRC.
      const stem = byStem ? stemOfName(name) : stems[0] || stemOfName(name);
      push({ kind: 'patch', dir: patchDir, name, display: joinDisplay(slot.key, `${PATCH_DIR}/${name}`), size: s.size, file: s.file, ownerDir: slot.key, stem, exact: true, keyDir: `${slot.key}/${PATCH_DIR}` });
    }
  }

  // 4. Медиа и мануалы. / Media and manuals.
  const ownLow = new Set(g.mediaStems.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const mediaOwner = g.multi ? g.consoleDirKey ?? g.units[0]?.dirKey ?? '' : g.units[0]?.dirKey ?? g.consoleDirKey ?? '';
  for (const base of g.mediaBases) {
    if (!base.dir || g.mediaStems.length === 0) continue;
    const items = await listGameMediaInDir<any>(base.dir, g.mediaStems);
    for (const it of items) {
      const c = classifyGameMediaFile(it.name, it.rel.slice(0, Math.max(0, it.rel.length - it.name.length - 1)));
      const stem = c?.stem || stemOfName(it.name);
      const parts = it.rel.split('/');
      let dir = base.dir;
      try {
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
      } catch {
        continue;
      }
      push({
        kind: it.kind === 'manual' ? 'manual' : 'media',
        dir,
        name: it.name,
        display: joinDisplay(base.label, it.rel),
        size: Number(it.file?.size || 0),
        file: it.file,
        ownerDir: mediaOwner,
        stem,
        exact: ownLow.has(stem.trim().toLowerCase()),
        keyDir: `${base.label}`,
      });
    }
  }
  return out;
}

// ---------- План и итог / Plan and summary ----------

export interface DeleteGamePlan {
  rowId: string;
  title: string;
  files: DeleteFile[];
  /** Файлов рома нет на диске: уберётся только из базы. / No ROM file on disk: database only. */
  missing: boolean;
}

export interface DeletePlan {
  games: DeleteGamePlan[];
  kept: KeptFile[];
  /** Файлы уйдут в корзину (а не удалятся насовсем). / Files go to the Recycle Bin (not deleted for good). */
  trash: boolean;
  /** Почему корзины нет: browser — окно браузера без путей, os — система без корзины. */
  noTrashReason?: 'browser' | 'os' | 'paths';
}

export interface CategoryTotals {
  count: number;
  size: number;
}

export function summarizePlan(
  plan: DeletePlan,
  enabled: ReadonlySet<DeleteCategory>
): { byCategory: Record<DeleteCategory, CategoryTotals>; count: number; size: number; games: number; missing: number } {
  const byCategory = Object.fromEntries(DELETE_CATEGORIES.map((c) => [c, { count: 0, size: 0 }])) as Record<DeleteCategory, CategoryTotals>;
  let count = 0;
  let size = 0;
  for (const g of plan.games) {
    for (const f of g.files) {
      const c = categoryOf(f.kind);
      byCategory[c].count++;
      byCategory[c].size += f.size;
      if (c === 'rom' || enabled.has(c)) {
        count++;
        size += f.size;
      }
    }
  }
  return {
    byCategory,
    count,
    size,
    games: plan.games.length,
    missing: plan.games.filter((g) => g.missing).length,
  };
}

/** Файлы к удалению с учётом включённых групп. / Files to delete for the enabled groups. */
export function filesToRemove(plan: DeletePlan, enabled: ReadonlySet<DeleteCategory>): DeleteFile[] {
  const out: DeleteFile[] = [];
  for (const g of plan.games) for (const f of g.files) if (categoryOf(f.kind) === 'rom' || enabled.has(categoryOf(f.kind))) out.push(f);
  return out;
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

// ---------- Удаление / Deleting ----------

export interface DeleteRunResult {
  mode: 'trash' | 'permanent';
  done: DeleteFile[];
  failed: Array<{ file: DeleteFile; error: string }>;
  /** Записи, которые можно убрать из базы: ни один их файл рома не остался из-за ошибки. */
  removableRowIds: string[];
}

/**
 * Удаляет файлы. trash(paths) — корзина через Go; если она задана, то у всех файлов должен быть путь,
 * и при ошибке корзины ничего не удаляется насовсем (вернётся ошибка). Без trash — через папку, насовсем.
 * Deletes files. trash(paths) is the Recycle Bin via Go; when given, every file needs a path, and a
 * Recycle Bin failure never falls back to deleting for good. Without trash: through the folder, for good.
 */
export async function runDelete(
  files: DeleteFile[],
  rowIds: string[],
  opts: {
    trash?: (paths: string[]) => Promise<{ ok: boolean; error?: string }>;
    pathOf?: (f: DeleteFile) => string | null;
    onProgress?: (done: number, total: number) => void;
  } = {}
): Promise<DeleteRunResult> {
  const done: DeleteFile[] = [];
  const failed: Array<{ file: DeleteFile; error: string }> = [];
  const mode: 'trash' | 'permanent' = opts.trash ? 'trash' : 'permanent';
  if (opts.trash) {
    const withPath = files.map((f) => ({ f, p: opts.pathOf?.(f) || null }));
    for (const x of withPath) if (!x.p) failed.push({ file: x.f, error: 'no path' });
    const ok = withPath.filter((x) => x.p) as Array<{ f: DeleteFile; p: string }>;
    const CHUNK = 500;
    for (let i = 0; i < ok.length; i += CHUNK) {
      const part = ok.slice(i, i + CHUNK);
      let res: { ok: boolean; error?: string };
      try {
        res = await opts.trash(part.map((x) => x.p));
      } catch (e: any) {
        res = { ok: false, error: String(e?.message || e) };
      }
      if (res.ok) done.push(...part.map((x) => x.f));
      else for (const x of part) failed.push({ file: x.f, error: res.error || 'trash failed' });
      opts.onProgress?.(Math.min(ok.length, i + CHUNK), ok.length);
    }
  } else {
    let i = 0;
    for (const f of files) {
      try {
        await f.dir.removeEntry(f.name);
        done.push(f);
      } catch (e: any) {
        if (e?.name === 'NotFoundError') done.push(f);
        else failed.push({ file: f, error: String(e?.message || e) });
      }
      i++;
      if (i % 20 === 0 || i === files.length) opts.onProgress?.(i, files.length);
    }
  }
  const badRows = new Set(failed.filter((x) => categoryOf(x.file.kind) === 'rom').map((x) => x.file.rowId));
  return { mode, done, failed, removableRowIds: rowIds.filter((id) => !badRows.has(id)) };
}

/** Убирает пустую папку (имя в parent). Непустую не трогает. / Removes an empty folder; a non-empty one stays. */
export async function removeIfEmpty(parent: any, name: string): Promise<boolean> {
  if (!parent || !name) return false;
  try {
    const d = await parent.getDirectoryHandle(name);
    for await (const _e of d.values()) return false;
    await parent.removeEntry(name);
    return true;
  } catch {
    return false;
  }
}

// ---------- Связь окна с App / Window ↔ App wiring ----------

export interface RomDeleteRunSummary extends DeleteRunResult {
  bytes: number;
}

export interface RomDeleteApi {
  /** Найти файлы игр. allRows — все записи базы (что остаётся). / Find the games' files; allRows: every record. */
  plan: (rows: UnifiedGameRow[], allRows: UnifiedGameRow[]) => Promise<DeletePlan>;
  /** Удалить файлы включённых групп. / Delete the files of the enabled groups. */
  run: (
    plan: DeletePlan,
    enabled: ReadonlySet<DeleteCategory>,
    onProgress?: (done: number, total: number) => void
  ) => Promise<RomDeleteRunSummary>;
  /** Записи убраны из базы: убрать их и из сеанса, записать в журнал. / Records left the DB: drop from the session, log. */
  forget: (ids: string[], mode: 'db' | 'disk') => void;
}

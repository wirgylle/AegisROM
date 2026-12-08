// «Чистка лишнего» (решение Valentin №3, 2026-12-08): удаляет только дубли — такие же файлы, что уже лежат
// в папке медиа по компоновке базы, но сами лежат не там (roms/<консоль>/images при наличии
// media/<консоль>/images, download_images и т. п.). Папки видов в media/ не трогает. Файлы без копии
// в media/ остаются на месте (их переносит «Упорядочить медиа»). Пустые папки медиа рядом с ромами
// убираются: по компоновке их быть не должно (00-storage-order, 0.2).
// "Clean leftovers" removes only duplicates: files identical to ones in the layout media folder that sit
// elsewhere. Kind folders under media/ are never touched; files without a copy stay; empty media
// folders next to ROMs are removed.

import { GAME_MEDIA_DIR_KIND, LAYOUT_MEDIA_DIRS } from './gameMediaKinds.ts';
import { MEDIA_CONTAINER_DIRS } from './skraperMedia.ts';
import { sameFileHandles, type NormDir, type NormFile } from './mediaNormalize.ts';
import { openLazyFile } from './diskFile.ts';

/** Папки, которые не обходим: служебные папки базы, корзины 1G1R. / Folders never walked. */
const SKIP_DIRS = new Set([
  'base', 'bios', 'emuls', 'themes', 'tools', 'data', 'export', 'saves', 'states', 'patch',
  'media-versions', 'saves-history', 'portmaster', 'ports',
]);

/** Старые названия папок медиа (раскладки прошивок и загрузчиков). / Legacy media folder names. */
const LEGACY_MEDIA_DIRS = new Set([
  'download_images', 'downloaded_images', 'boxart', 'snaps', 'snap', 'wheel', 'titles', 'covers',
  'mix', 'miximages', 'carts', '3dboxes', 'imgs', 'screenshots',
]);

/** Имя папки медиа, которой не место рядом с ромами. / A media folder name that must not sit next to ROMs. */
export function isStrayMediaDirName(name: string): boolean {
  const low = String(name || '').toLowerCase();
  if (MEDIA_CONTAINER_DIRS.has(low)) return false; // media/ — сама папка медиа / media/ is the media home
  return LAYOUT_MEDIA_DIRS.has(low) || LEGACY_MEDIA_DIRS.has(low) || Boolean(GAME_MEDIA_DIR_KIND[low]);
}

const SUFFIX_RE = /[-_](image|thumb|thumbnail|marquee|video|boxart|box|box2d|box3d|wheel|snap|screenshot|fanart|title|titlescreen|manual|mix|cover)$/i;

/** Ключ сравнения: имя без расширения и суффикса вида. / Compare key: stem without kind suffix. */
export function strayKey(fileName: string): string {
  const stem = String(fileName || '').replace(/\.[^/.]+$/, '');
  return stem.replace(SUFFIX_RE, '').trim().toLowerCase();
}

export interface StrayFile {
  name: string;
  handle: NormFile;
  bytes: number;
  /** Копия в папке медиа по компоновке, такая же по содержимому. / The identical copy in the layout media folder. */
  keptAt: string;
}

export interface StrayFolder {
  /** Путь от корня обхода. / Path from the walk root. */
  relPath: string;
  folderName: string;
  parentDir: NormDir;
  dir: NormDir;
  /** Дубли: удаляются. / Duplicates: removed. */
  dups: StrayFile[];
  /** Файлы без копии в media/: остаются. / Files without a copy in media/: kept. */
  uniqueCount: number;
  /** Подпапки внутри: папку целиком не убираем. / Subfolders inside: the folder itself stays. */
  hasSubdirs: boolean;
}

export interface StrayPlanOptions {
  /** Папка медиа по компоновке для папки ромов (без создания) или null. / The layout media folder, or null. */
  homeOf: (romDir: NormDir) => Promise<NormDir | null>;
  /** Не заходить в эту папку (media/ единой папки). / A folder never walked (the single-folder media/). */
  skipDir?: (dir: NormDir) => Promise<boolean>;
  same?: (a: NormFile, b: NormFile) => Promise<boolean>;
  signal?: AbortSignal;
  onProgress?: (current: string) => void;
}

async function sizeOf(h: NormFile): Promise<number> {
  try {
    return (await openLazyFile(h)).size;
  } catch {
    return 0;
  }
}

/** Файлы папки медиа (папки видов на один уровень и вложенные hackroms не нужны). / Files of a media home. */
async function indexHome(home: NormDir): Promise<Map<string, Array<{ path: string; handle: NormFile }>>> {
  const idx = new Map<string, Array<{ path: string; handle: NormFile }>>();
  const add = (path: string, name: string, handle: NormFile) => {
    const k = strayKey(name);
    const list = idx.get(k) || [];
    list.push({ path, handle });
    idx.set(k, list);
  };
  for await (const e of (home as any).values()) {
    if (e.kind === 'file') add(e.name, e.name, e);
    else if (e.kind === 'directory' && !e.name.startsWith('.')) {
      for await (const f of e.values()) if (f.kind === 'file') add(`${e.name}/${f.name}`, f.name, f);
    }
  }
  return idx;
}

/**
 * План «Чистки лишнего»: папки медиа вне компоновки, их дубли и пустые папки. Ничего не удаляет.
 * The "Clean leftovers" plan: media folders outside the layout, their duplicates and empty folders.
 */
export async function planStrayMedia(root: NormDir, opts: StrayPlanOptions): Promise<StrayFolder[]> {
  const same = opts.same || ((a: NormFile, b: NormFile) => sameFileHandles(a, b, opts.signal));
  const out: StrayFolder[] = [];
  const homeCache = new Map<NormDir, Map<string, Array<{ path: string; handle: NormFile }>> | null>();

  const walk = async (dir: NormDir, rel: string, depth: number): Promise<void> => {
    if (depth > 8) return;
    const subs: any[] = [];
    for await (const e of (dir as any).values()) {
      if (opts.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      if (e.kind !== 'directory') continue;
      const low = String(e.name).toLowerCase();
      if (low.startsWith('.') || low.startsWith('_') || SKIP_DIRS.has(low) || MEDIA_CONTAINER_DIRS.has(low)) continue;
      if (opts.skipDir && (await opts.skipDir(e))) continue;
      subs.push(e);
    }
    for (const e of subs) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (!isStrayMediaDirName(e.name)) {
        await walk(e, path, depth + 1);
        continue;
      }
      opts.onProgress?.(path);
      if (!homeCache.has(dir)) {
        const home = await opts.homeOf(dir).catch(() => null);
        homeCache.set(dir, home ? await indexHome(home).catch(() => null) : null);
      }
      const homeIdx = homeCache.get(dir) || null;
      const folder: StrayFolder = { relPath: path, folderName: e.name, parentDir: dir, dir: e, dups: [], uniqueCount: 0, hasSubdirs: false };
      for await (const f of e.values()) {
        if (f.kind === 'directory') {
          folder.hasSubdirs = true;
          continue;
        }
        const cands = homeIdx?.get(strayKey(f.name)) || [];
        let keptAt = '';
        for (const c of cands) {
          if (await same(f, c.handle).catch(() => false)) {
            keptAt = c.path;
            break;
          }
        }
        if (keptAt) folder.dups.push({ name: f.name, handle: f, bytes: await sizeOf(f), keptAt });
        else folder.uniqueCount++;
      }
      // Есть что убрать: дубли или пустая папка. / Something to remove: duplicates or an empty folder.
      if (folder.dups.length > 0 || (folder.uniqueCount === 0 && !folder.hasSubdirs)) out.push(folder);
    }
  };

  await walk(root, '', 0);
  return out;
}

export interface StrayApplyResult {
  removedFiles: number;
  removedDirs: number;
  keptFiles: number;
  failed: number;
  bytes: number;
}

/**
 * Удаляет дубли (в корзину, если дан trash) и опустевшие папки. Файлы без копии не трогает.
 * Removes duplicates (to the Recycle Bin when trash is given) and emptied folders. Unique files stay.
 */
export async function applyStrayMedia(
  folders: StrayFolder[],
  opts: { trash?: (paths: string[]) => Promise<{ ok: boolean }>; pathOf?: (dir: NormDir, name: string) => string | null } = {}
): Promise<StrayApplyResult> {
  const res: StrayApplyResult = { removedFiles: 0, removedDirs: 0, keptFiles: 0, failed: 0, bytes: 0 };
  for (const f of folders) {
    res.keptFiles += f.uniqueCount;
    if (opts.trash && opts.pathOf && f.dups.length > 0) {
      const paths = f.dups.map((d) => opts.pathOf!(f.dir, d.name));
      if (paths.every(Boolean)) {
        const r = await opts.trash(paths as string[]).catch(() => ({ ok: false }));
        if (r.ok) {
          res.removedFiles += f.dups.length;
          res.bytes += f.dups.reduce((n, d) => n + d.bytes, 0);
        } else res.failed += f.dups.length;
      } else res.failed += f.dups.length;
    } else {
      for (const d of f.dups) {
        try {
          await (f.dir as any).removeEntry(d.name);
          res.removedFiles++;
          res.bytes += d.bytes;
        } catch {
          res.failed++;
        }
      }
    }
    // Папка опустела — убираем (без recursive: если в ней что-то есть, она останется).
    // The folder is empty now: remove it (not recursive, so anything left keeps it).
    let empty = true;
    try {
      for await (const _ of (f.dir as any).values()) {
        empty = false;
        break;
      }
    } catch {
      empty = false;
    }
    if (empty) {
      try {
        await (f.parentDir as any).removeEntry(f.folderName);
        res.removedDirs++;
      } catch {}
    }
  }
  return res;
}

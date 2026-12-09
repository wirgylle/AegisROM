// Дубли медиа по принципу 1G1R: у каждой игры базы для каждого вида медиа остаётся одна копия —
// та, что лежит там, где должна по выбранной схеме базы (src/core/mediaTarget.ts, storage.ts:
// единая папка media/<путь консоли>/<вид>, отдельные папки <консоль>/media/<вид>). Остальные копии
// попадают в план на удаление. Сначала план, удаление — только после подтверждения (в корзину).
//
// Дубль — это:
//  • «same»: одинаковое содержимое (размер, затем сравнение байт на диске через Go — /api/native/vfs/same,
//    в окно байты не идут, см. PR #141/#145), в одной папке или в соседних;
//  • «version»: тот же вид медиа той же игры в другом месте или под другим именем, но с другим содержимым,
//    когда на своём месте уже есть файл. По умолчанию не удаляется.
//  • «video»: похожие видео одной игры (mario.mp4 и mario-video.mp4) с разным содержимым, но длительностью,
//    отличающейся не больше чем на заданные секунды. Длительность читается из заголовка (videoDuration.ts,
//    MP4/M4V/MOV/AVI); у WebM/MKV её нет — такие только как точные копии. Остаётся копия на своём месте,
//    иначе самая длинная. Каждый пункт можно снять в окне.
// Файл, который нельзя связать с игрой базы, удаляется только по отдельной галочке (unknown).
// Последнюю копию вида у игры план не трогает: если своего места у неё ещё нет, файл остаётся
// («Упорядочить медиа» перенесёт его).
//
// Media duplicates the 1G1R way: for every game of the library and every media kind one copy stays,
// the one at its place by the chosen library layout. Other copies go into the plan. Plan first,
// deletion only after confirmation (to the Recycle Bin). "same": identical content (size, then a
// byte comparison on disk through Go); "version": the same kind of the same game elsewhere with
// other content while the right place is taken (off by default). Files not tied to a library game
// are deleted only with a separate tick. The last copy of a kind is never planned for deletion.
// "video": similar videos of one game (mario.mp4 and mario-video.mp4) with other bytes but a duration
// within the given seconds (read from the header: MP4/M4V/MOV/AVI; WebM/MKV only as exact copies).
// The copy at its place stays, else the longest. Every item can be unticked in the window.
//
// Модуль без React и App: тесты идут через `node --test`. / No React or App, so `node --test` runs it.

import {
  DOC_EXTS,
  GAME_MEDIA_DIR_KIND,
  IMAGE_EXTS,
  LAYOUT_MEDIA_DIRS,
  TEXT_EXTS,
  VIDEO_EXTS,
  classifyGameMediaFile,
  extOfName,
  gameMediaNameKey,
  gameMediaTargetPath,
  KIND_DIR,
  mapIndexOf,
  stripScraperHash,
  type GameMediaKind,
} from './gameMediaKinds.ts';
import { MEDIA_CONTAINER_DIRS } from './skraperMedia.ts';
import { sameFileHandles, type NormDir, type NormFile } from './mediaNormalize.ts';
import { openLazyFile } from './diskFile.ts';
import { consoleFromPathParts } from '../core/mediaTarget.ts';
import { parentDirOf } from '../core/storage.ts';
import { videoDurationSeconds } from './videoDuration.ts';

/** Игра базы: консоль, папка рома от корня ромов, имена рома. / A library game. */
export interface DedupGame {
  id: string;
  console: string;
  /** Папка рома от корня ромов («psx» или «4_32_64bit/psx/hackroms»). / ROM folder from the ROM root. */
  romDirRel: string;
  /** Имена рома без расширения: файл, чистое имя, папка многодисковой игры. / ROM stems. */
  stems: string[];
}

export interface DedupFile {
  dir: NormDir;
  name: string;
  /** Путь для показа (папка источника + путь). / Display path. */
  display: string;
  size: number;
  handle: NormFile;
  kind: GameMediaKind | null;
  gameId: string | null;
  /** Лежит на своём месте по схеме базы. / At its place by the library layout. */
  home: boolean;
  /** Найден не обходом, а на своём месте вне выбранной папки. / Found at its place outside the walk. */
  external?: boolean;
  /** Имя рома, к которому относится файл (без суффиксов). / The ROM stem of the file (suffixes dropped). */
  stem?: string;
  /** Длительность видео, с (null — не читается). / Video duration, s (null: not readable). */
  duration?: number | null;
}

export type DedupReason = 'same' | 'version' | 'video';

export interface DedupItem {
  file: DedupFile;
  /** Какая копия остаётся. / The copy that stays. */
  keep: DedupFile;
  reason: DedupReason;
  /** Файл связан с игрой базы. / The file belongs to a library game. */
  known: boolean;
}

export interface DedupPlan {
  items: DedupItem[];
  /** Просмотрено файлов медиа. / Media files looked at. */
  scanned: number;
  /** Группы одинаковых файлов. / Groups of identical files. */
  groups: number;
  /** Копии, которые остаются, но не на своём месте («Упорядочить медиа»). / Kept copies not at their place. */
  keptOutOfPlace: number;
}

export interface DedupOptions {
  /** Где искать (только там). / Where to look (only there). */
  roots: Array<{ dir: NormDir; label: string; pathParts?: string[] }>;
  games: DedupGame[];
  /** Папка медиа игры по схеме базы, без создания; null — нет. / The game's media folder by the layout. */
  homeDirFor: (game: DedupGame) => Promise<NormDir | null>;
  consoleOfDirName: (name: string) => string | null;
  signal?: AbortSignal;
  onProgress?: (p: { stage: 'walk' | 'compare'; done: number; total: number; current?: string }) => void;
  maxDepth?: number;
  /**
   * Похожие видео: разница длительности не больше, с. 0 или нет — не искать.
   * Similar videos: duration difference at most this many seconds. 0 or unset: off.
   */
  videoToleranceSec?: number;
  /** Длительность видео (для тестов); по умолчанию из заголовка файла. / Video duration (tests). */
  durationOf?: (f: DedupFile) => Promise<number | null>;
}

export class DedupAbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}
const checkAbort = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DedupAbortedError();
};
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

/** Папки, куда план не заходит: служебные папки базы и приложения. / Folders never walked. */
const SKIP_DIRS = new Set([
  'base', 'bios', 'emuls', 'themes', 'tools', 'data', 'export', 'saves', 'states', 'patch',
  'media-versions', 'saves-history', 'portmaster', 'ports',
]);
const MEDIA_EXTS = new Set([...IMAGE_EXTS, ...VIDEO_EXTS, ...DOC_EXTS, ...TEXT_EXTS]);
const isMediaDirName = (low: string) =>
  MEDIA_CONTAINER_DIRS.has(low) || LAYOUT_MEDIA_DIRS.has(low) || Boolean(GAME_MEDIA_DIR_KIND[low]);

const stemOf = (name: string) => name.replace(/\.[^/.]+$/, '');

/** Имя файла на своём месте для вида и рома (с номером карты). / The file name at its place. */
export function homeNameFor(kind: GameMediaKind, romStem: string, fileName: string): { sub: string; name: string } {
  const n = kind === 'map' ? mapIndexOf(fileName) : 0;
  const rel = gameMediaTargetPath(kind, romStem, extOfName(fileName), n);
  const i = rel.lastIndexOf('/');
  return { sub: rel.slice(0, i), name: rel.slice(i + 1) };
}

/**
 * Файл на своём месте: в папке своего вида прямо в папке медиа рома (boxes/, wheels/, marquees/…),
 * имя без хеша Skraper равно имени рома. Так «как у Skraper» папки (wheels и marquees) обе свои.
 * At its place: in a folder of its kind right in the ROM media folder, the name (Skraper hash dropped)
 * equals the ROM name. Both Skraper folders of a kind (wheels and marquees) count.
 */
function nameIsHome(kind: GameMediaKind, romStem: string, fileName: string, dirName: string): boolean {
  const low = dirName.toLowerCase();
  if (GAME_MEDIA_DIR_KIND[low] !== kind && KIND_DIR[kind] !== low) return false;
  let stem = stripScraperHash(stemOf(fileName).trim());
  if (kind === 'map') stem = stem.replace(/[-_]maps?\d*$/i, '');
  return stem.toLowerCase() === romStem.toLowerCase();
}

async function sameDir(a: any, b: any): Promise<boolean> {
  if (a === b) return true;
  if (!a || !b) return false;
  if (typeof a.path === 'string' && typeof b.path === 'string' && a.path && b.path) {
    return a.path.replace(/[\\/]+$/, '').toLowerCase() === b.path.replace(/[\\/]+$/, '').toLowerCase();
  }
  try {
    return typeof a.isSameEntry === 'function' ? Boolean(await a.isSameEntry(b)) : false;
  } catch {
    return false;
  }
}

/** dir внутри parent (или он сам). / dir is parent or inside it. */
async function insideDir(parent: any, dir: any): Promise<boolean> {
  if (await sameDir(parent, dir)) return true;
  if (typeof parent?.path === 'string' && typeof dir?.path === 'string' && parent.path && dir.path) {
    const a = parent.path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() + '/';
    return dir.path.replace(/\\/g, '/').toLowerCase().startsWith(a);
  }
  try {
    return typeof parent?.resolve === 'function' ? (await parent.resolve(dir)) !== null : false;
  } catch {
    return false;
  }
}

/**
 * План удаления дублей медиа. Ничего не пишет и не удаляет.
 * Builds the media duplicate plan. Writes and deletes nothing.
 */
export async function planMediaDedup(opts: DedupOptions): Promise<DedupPlan> {
  const { signal, onProgress } = opts;
  const maxDepth = opts.maxDepth ?? 8;

  // Индекс игр: консоль|имя и консоль|ключ. / Game index: console|stem and console|key.
  const byStem = new Map<string, DedupGame[]>();
  const byKey = new Map<string, DedupGame[]>();
  const add = (m: Map<string, DedupGame[]>, k: string, g: DedupGame) => {
    const l = m.get(k) || [];
    if (!l.includes(g)) l.push(g);
    m.set(k, l);
  };
  for (const g of opts.games) {
    for (const s of g.stems) {
      if (!s) continue;
      for (const c of [g.console.toLowerCase(), '*']) {
        add(byStem, `${c}|${s.toLowerCase()}`, g);
        const k = gameMediaNameKey(s);
        if (k && !/^\d+$/.test(k)) add(byKey, `${c}|${k}`, g);
      }
    }
  }
  const gamesFor = (consoleCode: string | null, stem: string): DedupGame[] => {
    const c = consoleCode || '*';
    const exact = byStem.get(`${c}|${stem.toLowerCase()}`);
    if (exact?.length) return exact;
    const k = gameMediaNameKey(stem);
    if (!k || /^\d+$/.test(k)) return [];
    return byKey.get(`${c}|${k}`) || [];
  };

  // Своя папка медиа игры и её подпапки (кеш). / The game's media folder and subfolders (cached).
  const homeCache = new Map<string, Promise<NormDir | null>>();
  const homeOf = (g: DedupGame) => {
    let p = homeCache.get(g.id);
    if (!p) {
      p = opts.homeDirFor(g).catch(() => null);
      homeCache.set(g.id, p);
    }
    return p;
  };
  const subCache = new Map<string, Promise<NormDir | null>>();
  const homeSub = (g: DedupGame, sub: string) => {
    const key = `${g.id}|${sub}`;
    let p = subCache.get(key);
    if (!p) {
      p = (async () => {
        let d = await homeOf(g);
        try {
          for (const part of sub.split('/').filter(Boolean)) d = d ? await d.getDirectoryHandle(part) : null;
          return d;
        } catch {
          return null;
        }
      })();
      subCache.set(key, p);
    }
    return p;
  };

  // 1. Обход: только файлы медиа внутри папок медиа. / Walk: only media files inside media folders.
  const files: DedupFile[] = [];
  let walked = 0;
  for (const root of opts.roots) {
    const baseParts = root.pathParts || [];
    const visit = async (d: NormDir, rel: string[], inMedia: boolean, depth: number) => {
      const subs: NormDir[] = [];
      for await (const e of d.values()) {
        checkAbort(signal);
        if (e.name.startsWith('.')) continue;
        const low = e.name.toLowerCase();
        if (e.kind === 'directory') {
          if (SKIP_DIRS.has(low) || low.startsWith('_')) continue;
          subs.push(e);
          continue;
        }
        if (!inMedia || !MEDIA_EXTS.has(extOfName(e.name))) continue;
        const c = classifyGameMediaFile(e.name, rel.join('/'));
        if (!c) continue;
        const f = await openLazyFile(e as any);
        const consoleCode = consoleFromPathParts([...baseParts, ...rel], opts.consoleOfDirName);
        const candidates = gamesFor(consoleCode, c.stem);
        files.push({
          dir: d,
          name: e.name,
          display: [root.label, ...rel, e.name].filter(Boolean).join('/'),
          size: f.size,
          handle: e as NormFile,
          kind: c.kind,
          // Несколько игр с таким именем (основная и hackroms): без своего места файл ничей.
          // Several games share the name (main and hackroms): off its place the file belongs to none.
          gameId: candidates.length === 1 ? candidates[0].id : null,
          home: false,
          stem: c.stem,
          // Все игры с таким именем: файл свой хотя бы для одной — на месте. / Every game with this name.
          ...({ _cands: candidates } as any),
        });
        if (++walked % 200 === 0) {
          onProgress?.({ stage: 'walk', done: walked, total: 0, current: rel.join('/') });
          await yieldToUi();
        }
      }
      if (depth >= maxDepth) return;
      for (const s of subs) await visit(s, [...rel, s.name], inMedia || isMediaDirName(s.name.toLowerCase()), depth + 1);
    };
    await visit(root.dir, [], isMediaDirName(String(root.dir.name || '').toLowerCase()) || baseParts.some((p) => isMediaDirName(p.toLowerCase())), 0);
  }
  onProgress?.({ stage: 'walk', done: walked, total: walked });

  // 2. Своё ли место. / Is the file at its place.
  const homeBySlot = new Map<string, DedupFile[]>(); // gameId|kind → home files
  const pushHome = (slot: string, f: DedupFile) => {
    const l = homeBySlot.get(slot) || [];
    l.push(f);
    homeBySlot.set(slot, l);
  };
  const gameById = new Map(opts.games.map((g) => [g.id, g]));
  for (const f of files) {
    checkAbort(signal);
    const cands: DedupGame[] = (f as any)._cands || [];
    delete (f as any)._cands;
    for (const g of cands) {
      for (const stem of g.stems) {
        if (!nameIsHome(f.kind!, stem, f.name, String(f.dir.name || ''))) continue;
        const sub = await homeSub(g, String(f.dir.name || ''));
        if (sub && (await sameDir(sub, f.dir))) {
          f.home = true;
          f.gameId = g.id;
          break;
        }
      }
      if (f.home) break;
    }
    if (f.home) pushHome(`${f.gameId}|${f.kind}`, f);
    // Не на месте, но внутри папки медиа игры по компоновке (media/…/images/<ром>-image.png): эта копия
    // лучше, чем такая же рядом с ромом (roms/<консоль>/images) — та уходит в план.
    // Off its place but inside the game's layout media folder: better than the same copy next to the ROM.
    else if (f.gameId) {
      const g = gameById.get(f.gameId);
      const home = g ? await homeOf(g) : null;
      if (home && (await insideDir(home, f.dir))) (f as any)._inLayout = true;
    }
  }

  // 3. Своё место вне выбранной папки: файл там есть — он и остаётся. / The right place outside the walk.
  const slots = new Map<string, DedupFile[]>();
  for (const f of files) {
    if (!f.gameId || !f.kind) continue;
    const k = `${f.gameId}|${f.kind}`;
    const l = slots.get(k) || [];
    l.push(f);
    slots.set(k, l);
  }
  for (const [slot, list] of slots) {
    if (homeBySlot.has(slot)) continue;
    checkAbort(signal);
    const g = gameById.get(list[0].gameId!)!;
    const tried = new Set<string>();
    for (const f of list) {
      for (const stem of g.stems) {
        const want = homeNameFor(f.kind!, stem, f.name);
        const key = `${want.sub}/${want.name}`.toLowerCase();
        if (tried.has(key)) continue;
        tried.add(key);
        const sub = await homeSub(g, want.sub);
        if (!sub) continue;
        try {
          const h = (await sub.getFileHandle(want.name)) as NormFile;
          const lf = await openLazyFile(h as any);
          const ext: DedupFile = {
            dir: sub,
            name: want.name,
            display: [(sub as any).path || sub.name, want.name].join('/'),
            size: lf.size,
            handle: h,
            kind: f.kind,
            gameId: g.id,
            home: true,
            external: true,
          };
          pushHome(slot, ext);
        } catch {}
      }
    }
  }

  // 4. Одинаковое содержимое: размер, затем байты на диске. / Identical content: size, then bytes on disk.
  const pool: DedupFile[] = [...files];
  for (const l of homeBySlot.values()) for (const f of l) if (f.external) pool.push(f);
  const bySize = new Map<number, DedupFile[]>();
  for (const f of pool) {
    const l = bySize.get(f.size) || [];
    l.push(f);
    bySize.set(f.size, l);
  }
  const toCompare = Array.from(bySize.values()).filter((l) => l.length > 1);
  const totalCmp = toCompare.reduce((n, l) => n + l.length, 0);
  const clusterOf = new Map<DedupFile, DedupFile[]>();
  const clusters: DedupFile[][] = [];
  let cmpDone = 0;
  for (const list of toCompare) {
    const reps: DedupFile[][] = [];
    for (const f of list) {
      checkAbort(signal);
      let placed = false;
      for (const c of reps) {
        if (await sameFileHandles(c[0].handle, f.handle, signal)) {
          c.push(f);
          placed = true;
          break;
        }
      }
      if (!placed) reps.push([f]);
      if (++cmpDone % 20 === 0) {
        onProgress?.({ stage: 'compare', done: cmpDone, total: totalCmp, current: f.display });
        await yieldToUi();
      }
    }
    for (const c of reps) {
      if (c.length < 2) continue;
      clusters.push(c);
      for (const f of c) clusterOf.set(f, c);
    }
  }
  onProgress?.({ stage: 'compare', done: totalCmp, total: totalCmp });

  // 5. Решение. / Decision.
  const items: DedupItem[] = [];
  const planned = new Set<DedupFile>();
  let keptOutOfPlace = 0;
  const rank = (f: DedupFile) =>
    [f.home ? 0 : 1, (f as any)._inLayout ? 0 : 1, f.gameId ? 0 : 1, f.display.split('/').length, f.display.toLowerCase()] as const;
  const better = (a: DedupFile, b: DedupFile) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i];
    return false;
  };
  for (const c of clusters) {
    const stays = new Set<DedupFile>(c.filter((f) => f.home));
    // Игры без своего места: одна копия на слот остаётся. / Slots without a home keep one copy.
    const bySlot = new Map<string, DedupFile[]>();
    for (const f of c) {
      if (f.home || !f.gameId) continue;
      const slot = `${f.gameId}|${f.kind}`;
      if (homeBySlot.has(slot)) continue;
      const l = bySlot.get(slot) || [];
      l.push(f);
      bySlot.set(slot, l);
    }
    for (const l of bySlot.values()) {
      const best = l.reduce((a, b) => (better(b, a) ? b : a));
      stays.add(best);
      keptOutOfPlace++;
    }
    if (stays.size === 0) {
      // Только файлы вне базы: оставить один. / Only non-library files: keep one.
      stays.add(c.reduce((a, b) => (better(b, a) ? b : a)));
    }
    const keepers = Array.from(stays);
    for (const f of c) {
      if (stays.has(f) || f.external) continue;
      if (f.gameId) {
        const slotHomes = homeBySlot.get(`${f.gameId}|${f.kind}`) || [];
        const homeHere = slotHomes.find((h) => clusterOf.get(h) === c);
        if (slotHomes.length && !homeHere) continue; // другое содержимое на месте — это «version» ниже
        const keep = homeHere || keepers.find((k) => k.gameId === f.gameId && k.kind === f.kind) || keepers[0];
        items.push({ file: f, keep, reason: 'same', known: true });
      } else {
        items.push({ file: f, keep: keepers[0], reason: 'same', known: false });
      }
      planned.add(f);
    }
  }
  // Похожие видео одной игры: длительность почти та же. / Similar videos of one game: nearly the same duration.
  const tol = Number(opts.videoToleranceSec) || 0;
  if (tol > 0) {
    const durationOf =
      opts.durationOf ||
      (async (f: DedupFile) => {
        const lf = await openLazyFile(f.handle as any);
        return videoDurationSeconds(lf as any, f.name);
      });
    const groups = new Map<string, DedupFile[]>();
    const addTo = (k: string, f: DedupFile) => {
      const l = groups.get(k) || [];
      if (!l.includes(f)) l.push(f);
      groups.set(k, l);
    };
    for (const f of files) {
      if (f.kind !== 'video' || planned.has(f)) continue;
      if (f.gameId) addTo(`g|${f.gameId}`, f);
      else {
        const key = gameMediaNameKey(f.stem || stemOf(f.name)) || (f.stem || stemOf(f.name)).toLowerCase();
        addTo(`d|${f.display.slice(0, f.display.length - f.name.length)}|${key}`, f);
      }
    }
    for (const [slot, homes] of homeBySlot) {
      if (!slot.endsWith('|video')) continue;
      for (const h of homes) if (h.external) addTo(`g|${h.gameId}`, h);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      checkAbort(signal);
      for (const f of list) {
        if (f.duration === undefined) {
          try {
            f.duration = await durationOf(f);
          } catch {
            f.duration = null;
          }
        }
      }
      const known = list.filter((f) => f.duration != null);
      if (known.length < 2) continue;
      // Остаётся: на своём месте, затем в папке медиа по схеме, затем длиннее, затем больше.
      // Stays: at its place, then in the layout media folder, then longer, then bigger.
      const homes = known.filter((f) => f.home);
      const keep = (homes.length ? homes : known).reduce((a, b) => {
        const ra = [a.home ? 0 : 1, (a as any)._inLayout ? 0 : 1, -(a.duration as number), -a.size];
        const rb = [b.home ? 0 : 1, (b as any)._inLayout ? 0 : 1, -(b.duration as number), -b.size];
        for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return rb[i] < ra[i] ? b : a;
        return better(b, a) ? b : a;
      });
      for (const f of known) {
        if (f === keep || f.home || f.external || planned.has(f)) continue;
        if (Math.abs((f.duration as number) - (keep.duration as number)) > tol) continue;
        items.push({ file: f, keep, reason: 'video', known: Boolean(f.gameId) });
        planned.add(f);
      }
    }
  }
  // Другие версии того же вида у игры при занятом месте. / Other versions of a kind while the place is taken.
  for (const [slot, list] of slots) {
    const homes = homeBySlot.get(slot);
    if (!homes?.length) continue;
    for (const f of list) {
      if (f.home || planned.has(f)) continue;
      // Другое расширение (jpg рядом с png на месте) — тоже версия. / Another extension is a version too.
      items.push({ file: f, keep: homes[0], reason: 'version', known: true });
      planned.add(f);
    }
  }
  items.sort((a, b) => a.file.display.localeCompare(b.file.display));
  return { items, scanned: files.length, groups: clusters.length, keptOutOfPlace };
}

/** Какие пункты плана удаляются при выбранных галочках. / Plan items removed with the given ticks. */
export function selectDedupItems(
  plan: DedupPlan,
  opts: { versions: boolean; unknown: boolean; videos?: boolean; skip?: ReadonlySet<DedupItem> }
): DedupItem[] {
  return plan.items.filter(
    (i) =>
      (i.reason === 'version' ? opts.versions : i.reason === 'video' ? opts.videos !== false : true) &&
      (i.known || opts.unknown) &&
      !opts.skip?.has(i)
  );
}

export interface DedupApplyResult {
  removed: number;
  failed: number;
  bytes: number;
  mode: 'trash' | 'permanent';
  /** Убрано опустевших папок медиа (roms/<консоль>/images и т. п.). / Emptied media folders removed. */
  prunedDirs?: number;
}

/**
 * Убирает опустевшие папки медиа, из которых ушли копии (images/, marquees/, videos/ рядом с ромами).
 * Только пустые и только с именем папки медиа; файлы не трогает.
 * Removes media folders left empty by the removal. Only empty ones named like a media folder.
 */
export async function pruneEmptyMediaDirs(dirs: NormDir[]): Promise<number> {
  let n = 0;
  const seen = new Set<string>();
  for (const d of dirs) {
    const key = typeof (d as any)?.path === 'string' ? (d as any).path.toLowerCase() : '';
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const name = String(d?.name || '');
    if (!isMediaDirName(name.toLowerCase())) continue;
    try {
      let empty = true;
      for await (const _ of d.values()) {
        empty = false;
        break;
      }
      if (!empty) continue;
      const parent = await parentDirOf(d);
      if (!parent) continue;
      await parent.removeEntry(name);
      n++;
    } catch {}
  }
  return n;
}

/**
 * Удаляет выбранные копии. trash — корзина через Go (путь на диске у каждого файла); при ошибке
 * корзины ничего не удаляется насовсем. Без trash — через папку, насовсем.
 * Deletes the chosen copies. trash: the Recycle Bin through Go; a Recycle Bin failure never falls
 * back to deleting for good. Without trash: through the folder, for good.
 */
export async function applyMediaDedup(
  items: DedupItem[],
  opts: {
    trash?: (paths: string[]) => Promise<{ ok: boolean }>;
    pathOf?: (f: DedupFile) => string | null;
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  } = {}
): Promise<DedupApplyResult> {
  const res: DedupApplyResult = { removed: 0, failed: 0, bytes: 0, mode: opts.trash ? 'trash' : 'permanent' };
  if (opts.trash) {
    const withPath = items.map((i) => ({ i, p: opts.pathOf?.(i.file) || null }));
    res.failed += withPath.filter((x) => !x.p).length;
    const ok = withPath.filter((x) => x.p) as Array<{ i: DedupItem; p: string }>;
    const CHUNK = 200;
    for (let k = 0; k < ok.length; k += CHUNK) {
      if (opts.signal?.aborted) break;
      const part = ok.slice(k, k + CHUNK);
      let r = { ok: false };
      try {
        r = await opts.trash(part.map((x) => x.p));
      } catch {}
      if (r.ok) {
        res.removed += part.length;
        res.bytes += part.reduce((n, x) => n + x.i.file.size, 0);
      } else res.failed += part.length;
      opts.onProgress?.(Math.min(ok.length, k + CHUNK), ok.length);
    }
    res.prunedDirs = await pruneEmptyMediaDirs(items.map((i) => i.file.dir));
    return res;
  }
  let n = 0;
  for (const i of items) {
    if (opts.signal?.aborted) break;
    try {
      await i.file.dir.removeEntry(i.file.name);
      res.removed++;
      res.bytes += i.file.size;
    } catch (e: any) {
      if (String(e?.name || e?.message) === 'NotFoundError') res.removed++;
      else res.failed++;
    }
    if (++n % 25 === 0) {
      opts.onProgress?.(n, items.length);
      await yieldToUi();
    }
  }
  opts.onProgress?.(items.length, items.length);
  res.prunedDirs = await pruneEmptyMediaDirs(items.map((i) => i.file.dir));
  return res;
}

/** Игры базы для плана из строк библиотеки. / Library rows → games for the plan. */
export function dedupGamesFromRows(
  rows: Array<{ id: string; relativePath?: string; oldFile?: string; cleanFile?: string; consoleShort?: string }>,
  consoleOfDirName: (name: string) => string | null
): DedupGame[] {
  const out: DedupGame[] = [];
  for (const r of rows) {
    const rel = String(r.relativePath || r.oldFile || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rel) continue;
    const parts = rel.split('/');
    const file = parts.pop() || '';
    const stems = new Set<string>();
    for (const n of [file, r.oldFile, r.cleanFile]) {
      const s = stemOf(String(n || '').split(/[\\/]/).pop() || '').trim();
      if (s) stems.add(s);
    }
    // Многодисковая игра в своей папке: медиа может называться по папке. / A multi-disc game folder.
    const parent = parts[parts.length - 1];
    if (parent && !consoleOfDirName(parent.toLowerCase()) && !/^(hackroms|hacks?)$/i.test(parent)) stems.add(parent);
    // Консоль по папкам пути, как у файлов медиа; иначе из записи. / Console from the path, like media files.
    const consoleCode =
      consoleFromPathParts(parts, consoleOfDirName) || consoleOfDirName(String(r.consoleShort || '').toLowerCase()) || '';
    out.push({ id: r.id, console: consoleCode, romDirRel: parts.join('/'), stems: Array.from(stems) });
  }
  return out;
}

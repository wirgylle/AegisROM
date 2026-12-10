// Папка портов PortMaster в базе: всегда roms/ports (корень ромов, без битности и Organized), в любой
// схеме каталога и в обоих режимах хранения (решение Valentin 2026-12-09). Здесь же: что в ports/ —
// игра (только .sh в корне ports/), что — заметки (README/LICENSE .md, gamelist.xml), и «Порядок в
// папке портов»: найти папки ports/ в других местах базы и перенести в roms/ports по плану, без удаления.
//
// The PortMaster ports folder in the library is always roms/ports (ROM root, no generation or Organized
// wrapper), in every catalog scheme and both storage modes. Also: what inside ports/ is a game (only a
// .sh at the ports/ root) and what is a note (README/LICENSE .md, gamelist.xml), and "Tidy the ports
// folder": find ports/ folders elsewhere in the library and move them into roms/ports by a plan, deleting nothing.

import { fileLocation, segLocation } from './fileLocation.ts';
import { sameFileContent } from './catalogLayout.ts';
import { copyFileHandle } from './diskFile.ts';

export const PORTS_DIR = 'ports';

/** Имя папки портов (ports, PortMaster). / A ports folder name. */
export function isPortsDirName(name: string): boolean {
  const low = String(name || '').trim().toLowerCase();
  return low === 'ports' || low === 'portmaster';
}

const segsOf = (rel: string) => String(rel || '').replace(/\\/g, '/').split('/').filter((s) => s && s !== '.');

/**
 * Файл внутри папки портов, который не является игрой. Игра порта — только скрипт .sh прямо в ports/;
 * README.md, LICENSE, gamelist.xml, файлы данных порта в подпапках — не игры (раньше .md считался ромом
 * Genesis и попадал в базу как «<имя> (World).md»).
 * A file inside a ports folder that is not a game: only a .sh directly in ports/ is a port game.
 */
export function isPortsNonGame(relPath: string): boolean {
  const segs = segsOf(relPath);
  let idx = -1;
  for (let i = 0; i < segs.length - 1; i++) if (isPortsDirName(segs[i])) idx = i;
  if (idx < 0) return false;
  const inRoot = idx === segs.length - 2;
  return !(inRoot && /\.sh$/i.test(segs[segs.length - 1]));
}

/** То же, но с учётом имени папки файла (скан начат с самой ports/). / Also by the file's own folder name. */
export function isPortsNonGameIn(parentDirName: string, relPath: string): boolean {
  const base = segsOf(relPath).pop() || '';
  return isPortsNonGame(relPath) || isPortsNonGame(`${parentDirName || ''}/${base}`);
}

/**
 * Заметки в корне ports/: описания и лицензии портов, списки ES. На приставке ничего не делают,
 * играми не являются.
 * Notes at the ports/ root: port descriptions and licences, ES lists. Not games.
 */
export function isPortNoteFile(name: string): boolean {
  const n = String(name || '').trim().toLowerCase();
  if (/\.(md|txt|markdown)$/.test(n)) return true;
  if (/^(readme|license|licence|third[ _-]?party|copying|changelog)\b/.test(n)) return true;
  if (/^gamelist.*\.xml$/.test(n)) return true;
  return false;
}

/**
 * Где искать скрипт порта для запуска на ПК: сначала путь, записанный при установке, затем файл из
 * скана, затем корни базы (roms/ единой папки, папка библиотеки, сохранённый корень) с путём из базы,
 * с ports/<скрипт> и с roms/ports/<скрипт>. Только абсолютные пути: Go ищет по ним без угадываний
 * (раньше окно слало имя папки вместо пути, и только что установленный порт «не находился»).
 * Where to look for a port script for the PC launch: the path saved at install, the scanned file, then
 * the library roots with the database path, ports/<script> and roms/ports/<script>. Absolute paths only.
 */
export function portLaunchCandidates(opts: {
  scriptPath?: string;
  filePath?: string;
  relativePath?: string;
  romFileName?: string;
  roots: Array<string | null | undefined>;
}): string[] {
  const out: string[] = [];
  const isAbs = (p: string) => /^([a-zA-Z]:[\\/]|[\\/])/.test(p);
  const push = (p?: string | null) => {
    const v = String(p || '').trim();
    if (v && isAbs(v) && !out.includes(v)) out.push(v);
  };
  const join = (dir: string, rel: string) => {
    const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
    return dir.replace(/[\\/]+$/, '') + sep + segsOf(rel).join(sep);
  };
  push(opts.scriptPath);
  push(opts.filePath);
  const rel = segsOf(opts.relativePath || '');
  const file = segsOf(opts.romFileName || '').pop() || rel[rel.length - 1] || '';
  // Путь из базы от первой папки ports/ (у скана он может начинаться с имени корня). / From the ports/ segment.
  const pIdx = rel.findIndex((s) => isPortsDirName(s));
  const fromPorts = pIdx >= 0 ? rel.slice(pIdx).join('/') : '';
  for (const r of opts.roots) {
    const root = String(r || '').trim();
    if (!root || !isAbs(root)) continue;
    if (rel.length) push(join(root, rel.join('/')));
    if (fromPorts) push(join(root, fromPorts));
    if (file) {
      push(join(root, `${PORTS_DIR}/${file}`));
      push(join(root, `roms/${PORTS_DIR}/${file}`));
    }
  }
  return out;
}

/**
 * Корень ромов для папки портов. Единая папка — её roms/. Отдельные папки — папка библиотеки; если
 * сохранённая папка — это папка консоли, ports/ или base/, берём её родителя (в своём окне), иначе
 * null: пусть пользователь выберет корень, а не порт ляжет в psx/ или base/.
 * The ROM root for the ports folder; null when it cannot be known (the user picks the root then).
 */
export async function portsParentFor(
  candidate: any,
  deps: {
    layoutRoms?: any | null;
    isConsoleName: (name: string) => boolean;
    parentOf: (dir: any) => Promise<any | null>;
  }
): Promise<any | null> {
  if (deps.layoutRoms) return deps.layoutRoms;
  let dir = candidate;
  for (let i = 0; dir && i < 3; i++) {
    const low = String(dir.name || '').toLowerCase();
    const wrong = isPortsDirName(low) || low === 'base' || low === 'media' || (deps.isConsoleName(low) && low !== 'roms');
    if (!wrong) return dir;
    dir = await deps.parentOf(dir);
  }
  return null;
}

// ---------- «Порядок в папке портов» / "Tidy the ports folder" ----------

export interface PortsTidyRoot {
  /** roms | base | media — для подписи. / For the label. */
  label: string;
  dir: any;
  /** Куда сливать найденные папки: путь от destRoot (по умолчанию dir). / Where found folders go, from destRoot. */
  target: string[];
  /** Корень цели, если он другой (base/ports → roms/ports). / The target root when different. */
  destRoot?: any;
  /** Метка корня цели для пути строк базы. / The target root label. */
  destLabel?: string;
}

export interface PortsTidyNote {
  dir: any;
  name: string;
  /** Путь для показа. / Display path. */
  display: string;
  /** Путь от корня ромов (как relativePath у строк базы), если папка в roms/. / From the ROM root. */
  rel?: string;
}

export interface PortsTidyMove {
  label: string;
  root: any;
  destRoot: any;
  destLabel: string;
  from: string[];
  to: string[];
  files: number;
  display: string;
}

export interface PortsTidyPlan {
  moves: PortsTidyMove[];
  notes: PortsTidyNote[];
}

async function listDir(dir: any): Promise<any[]> {
  const out: any[] = [];
  try {
    for await (const e of dir.values()) out.push(e);
  } catch {}
  return out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

async function getDirAt(root: any, segs: string[], create: boolean): Promise<any | null> {
  let cur = root;
  try {
    for (const s of segs) cur = await cur.getDirectoryHandle(s, create ? { create: true } : undefined);
    return cur;
  } catch {
    return null;
  }
}

const sameSegs = (a: string[], b: string[]) =>
  a.length === b.length && a.every((s, i) => s.toLowerCase() === b[i].toLowerCase());

/**
 * Папки портов под корнем (до maxDepth уровней): roms/<битность>/ports, roms/psx/ports, base/ports…
 * Внутрь найденной ports/ не спускаемся.
 * Ports folders under a root, down to maxDepth levels; we do not descend into a found ports/.
 */
export async function findPortsDirs(root: any, maxDepth = 3): Promise<string[][]> {
  const out: string[][] = [];
  const walk = async (dir: any, segs: string[], depth: number) => {
    for (const e of await listDir(dir)) {
      if (e.kind !== 'directory') continue;
      const next = [...segs, e.name];
      if (isPortsDirName(e.name)) out.push(next);
      else if (depth + 1 < maxDepth) await walk(e, next, depth + 1);
    }
  };
  if (root) await walk(root, [], 0);
  return out;
}

async function countFiles(dir: any, skipNotesAtTop: boolean): Promise<number> {
  let n = 0;
  for (const e of await listDir(dir)) {
    if (e.kind === 'directory') n += await countFiles(e, false);
    else if (!(skipNotesAtTop && isPortNoteFile(e.name))) n++;
  }
  return n;
}

async function notesIn(root: any, segs: string[], dir: any, rel: string | undefined): Promise<PortsTidyNote[]> {
  const out: PortsTidyNote[] = [];
  for (const e of await listDir(dir)) {
    if (e.kind === 'file' && isPortNoteFile(e.name)) {
      out.push({ dir, name: e.name, display: segLocation(root, [...segs, e.name]), rel: rel !== undefined ? `${rel}/${e.name}` : undefined });
    }
  }
  return out;
}

/**
 * План: какие папки ports/ перенести в целевую и какие заметки лежат в корне папок портов.
 * Ничего не пишет. Пустые папки в план не попадают.
 * The plan: which ports/ folders move into the target and which notes sit at ports roots. Writes nothing.
 */
export async function planPortsTidy(roots: PortsTidyRoot[], maxDepth = 3): Promise<PortsTidyPlan> {
  const moves: PortsTidyMove[] = [];
  const notes: PortsTidyNote[] = [];
  for (const r of roots) {
    const found = await findPortsDirs(r.dir, maxDepth);
    const relOf = (segs: string[]) => (r.label === 'roms' ? segs.join('/') : undefined);
    for (const segs of found) {
      const dir = await getDirAt(r.dir, segs, false);
      if (!dir) continue;
      notes.push(...(await notesIn(r.dir, segs, dir, relOf(segs))));
      const destRoot = r.destRoot || r.dir;
      if (destRoot === r.dir && sameSegs(segs, r.target)) continue;
      const files = await countFiles(dir, true);
      moves.push({
        label: r.label,
        root: r.dir,
        destRoot,
        destLabel: r.destLabel || r.label,
        from: segs,
        to: r.target,
        files,
        display: `${segLocation(r.dir, segs)} → ${segLocation(destRoot, r.target)}`,
      });
    }
  }
  return { moves, notes };
}

export interface PortsTidyResult {
  moved: number;
  /** Тот же файл уже был в roms/ports — исходный убран. / The same file already there: the source removed. */
  dupDropped: number;
  /** Разные файлы с одним именем: сохранён как «имя (2)». / Different file with the same name, kept as "name (2)". */
  keptBoth: number;
  /** Оставлены на старом месте. / Left where they were. */
  leftInPlace: number;
  examples: string[];
  errors: number;
  /** Перенесённые пути от корня ромов: старый → новый. / Moved paths from the ROM root: old → new. */
  renamedRel: Array<{ from: string; to: string }>;
}

const emptyResult = (): PortsTidyResult => ({
  moved: 0,
  dupDropped: 0,
  keptBoth: 0,
  leftInPlace: 0,
  examples: [],
  errors: 0,
  renamedRel: [],
});

async function freeName(dir: any, name: string): Promise<string> {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; i < 1000; i++) {
    const cand = `${stem} (${i})${ext}`;
    try {
      await dir.getFileHandle(cand);
    } catch {
      return cand;
    }
  }
  return `${stem} (${Date.now()})${ext}`;
}

/** Перенос файла под именем name; исходный убирается только после копии. / Move under name; source removed after the copy. */
async function moveAs(fh: any, srcDir: any, destDir: any, name: string): Promise<void> {
  if (typeof fh.move === 'function') {
    try {
      await fh.move(destDir, name);
      return;
    } catch {}
  }
  await copyFileHandle(fh, destDir, name);
  await srcDir.removeEntry(fh.name);
}

async function isEmptyDir(dir: any): Promise<boolean> {
  for await (const _ of dir.values()) return false;
  return true;
}

/**
 * Сливает src в dest. Новое переносится; тот же файл в dest — исходный убирается (копия уже есть);
 * другой файл с тем же именем — по выбору: «оставить оба» (имя (2)) или оставить на старом месте.
 * Заметки в корне src не трогаем: ими занимается отдельный шаг.
 * Merges src into dest. Same file in dest drops the source; a different one: keep both or leave in place.
 */
async function mergePorts(
  src: any,
  dest: any,
  relFrom: string | undefined,
  relTo: string | undefined,
  top: boolean,
  onConflict: 'keepBoth' | 'leave',
  res: PortsTidyResult,
  onFile?: (from: string, to: string) => void
): Promise<void> {
  for (const e of await listDir(src)) {
    const rf = relFrom !== undefined ? `${relFrom}/${e.name}` : undefined;
    const rt = relTo !== undefined ? `${relTo}/${e.name}` : undefined;
    if (e.kind === 'directory') {
      const sub = await dest.getDirectoryHandle(e.name, { create: true });
      await mergePorts(e, sub, rf, rt, false, onConflict, res, onFile);
      try {
        if (await isEmptyDir(e)) await src.removeEntry(e.name);
      } catch {}
      continue;
    }
    if (top && isPortNoteFile(e.name)) continue;
    try {
      let existing: File | null = null;
      try {
        existing = await (await dest.getFileHandle(e.name)).getFile();
      } catch {
        existing = null;
      }
      let name = e.name;
      if (existing) {
        if (await sameFileContent(await e.getFile(), existing)) {
          await src.removeEntry(e.name);
          res.dupDropped++;
          if (rf !== undefined && rt !== undefined) res.renamedRel.push({ from: rf, to: rt });
          continue;
        }
        if (onConflict === 'leave') {
          res.leftInPlace++;
          if (res.examples.length < 3) res.examples.push(fileLocation(src, e.name));
          continue;
        }
        name = await freeName(dest, e.name);
        res.keptBoth++;
      }
      onFile?.(fileLocation(src, e.name), fileLocation(dest, name));
      await moveAs(e, src, dest, name);
      res.moved++;
      if (rf !== undefined && relTo !== undefined) res.renamedRel.push({ from: rf, to: `${relTo}/${name}` });
    } catch {
      res.errors++;
    }
  }
}

/**
 * Выполняет план: каждая папка ports/ сливается в целевую своего корня. Пустые старые папки ports/
 * убираются, обёртки (битность) — только если стали пустыми.
 * Runs the plan: each ports/ folder is merged into its root's target. Emptied old folders are removed.
 */
export async function applyPortsTidy(
  plan: PortsTidyPlan,
  opts: {
    onConflict?: 'keepBoth' | 'leave';
    stopped?: () => boolean;
    onFolder?: (display: string) => void;
    onFile?: (from: string, to: string) => void;
  } = {}
): Promise<PortsTidyResult> {
  const res = emptyResult();
  const onConflict = opts.onConflict || 'keepBoth';
  for (const m of plan.moves) {
    if (opts.stopped?.()) break;
    const src = await getDirAt(m.root, m.from, false);
    if (!src) continue;
    const dest = await getDirAt(m.destRoot || m.root, m.to, true);
    if (!dest) {
      res.errors++;
      continue;
    }
    opts.onFolder?.(m.display);
    const fromRel = m.label === 'roms' ? m.from.join('/') : undefined;
    const toRel = m.destLabel === 'roms' ? m.to.join('/') : undefined;
    await mergePorts(src, dest, fromRel, toRel, true, onConflict, res, opts.onFile);
    // Пустые папки вверх по пути (ports и обёртка битности). / Empty folders up the path.
    for (let n = m.from.length; n > 0; n--) {
      const parent = await getDirAt(m.root, m.from.slice(0, n - 1), false);
      const dir = parent ? await getDirAt(parent, [m.from[n - 1]], false) : null;
      if (!parent || !dir) break;
      try {
        if (!(await isEmptyDir(dir))) break;
        await parent.removeEntry(m.from[n - 1]);
      } catch {
        break;
      }
    }
  }
  return res;
}

/** Новый путь строки базы после переноса (или тот же). / A DB row's new path after the move. */
export function remapPortRel(rel: string, renamed: Array<{ from: string; to: string }>): string {
  const norm = segsOf(rel).join('/');
  const low = norm.toLowerCase();
  for (const r of renamed) if (r.from.toLowerCase() === low) return r.to;
  return rel;
}

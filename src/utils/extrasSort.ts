// «Разбор доп. файлов»: всё, что лежит рядом с ромами в любой папке (старая база, Skraper,
// ES-DE), раскладывается по библиотеке. Обходим папку, определяем вид каждого файла
// (classifySourceFile — та же классификация, что у мастера), привязываем к рому из базы
// (gamelist.xml → имя файла → название, с учётом консоли по папкам пути) и строим план:
// куда положить, что уже на месте, что без пары. Применение — копирование или перенос по
// галочкам видов, с правилом для отличающихся файлов (оставить, заменить, оба).
//
// "Extras sort": everything that sits next to ROMs in any folder (old library, Skraper, ES-DE)
// goes into the library. The folder is walked, each file classified (classifySourceFile, the
// same as the wizard), tied to a library ROM (gamelist.xml → file name → title, narrowed by the
// console from the path folders), and a plan is built: where it goes, what is already there,
// what has no match. Apply copies or moves the ticked kinds with a rule for differing files.

import { gameMediaNameKey, gameMediaTargetPath, extOfName, mapIndexOf, type GameMediaKind } from './gameMediaKinds.ts';
import { normalizeGamelistPath, parseGamelistEntries, unescapeXml } from './gamelistXml.ts';
import { detectRomMod, isModded, HACKROMS_DIR, PATCH_DIR } from './romHacks.ts';
import { SAVE_SUFFIXES } from './saveFiles.ts';
import { carryOneFile, emptyLooseResult, type ExistingFilePolicy, type LooseCarryResult } from './setupCarry.ts';
import {
  CARRY_CATEGORIES,
  classifySourceFile,
  fileSizeOf,
  SKIP_DIR_RE,
  type CarryCategory,
} from './sourceInventory.ts';

/** Ром библиотеки, к которому можно привязать файл. / A library ROM a file can be tied to. */
export interface ExtrasRom {
  id: string;
  consoleCode: string;
  /** Имя файла рома без расширения (для многодисковых — папка/плейлист). / ROM file stem. */
  stem: string;
  title: string;
  relativePath: string;
}

/** Куда класть: от папки рома, медиа рома, папки консоли или служебной папки. / Target base. */
export type ExtrasTargetBase = 'media' | 'romdir' | 'console' | 'bios' | 'themes' | 'emuls';

export interface ExtrasTarget {
  base: ExtrasTargetBase;
  /** Подпапки от базы. / Subfolders from the base. */
  segs: string[];
  name: string;
}

export type ExtrasMatchBy = 'gamelist' | 'name' | 'title' | 'folder';
export type ExtrasMiss = 'no-rom' | 'ambiguous' | 'no-console' | 'no-layout' | 'rom-file' | 'unknown' | 'outside';
export type ExtrasState = 'new' | 'same' | 'differ';

export interface ExtrasItem {
  rel: string;
  name: string;
  size: number;
  handle: any;
  /** Папка файла в источнике (для переноса). / The file's source folder (for move). */
  parent: any;
  category: CarryCategory;
  mediaKind?: GameMediaKind;
  rom: ExtrasRom | null;
  consoleCode: string | null;
  matchBy: ExtrasMatchBy | null;
  miss?: ExtrasMiss;
  target: ExtrasTarget | null;
  state?: ExtrasState;
  /** Рабочие поля плана (снимаются в конце). / Plan working fields (removed at the end). */
  stem?: string;
  saveSuffix?: string;
  glRef?: GamelistRef;
  hintFromPath?: boolean;
  romConsole?: string;
  /** Полный путь цели, если папка уже есть. / The target's full path when its folder exists. */
  destPath?: string;
}

export interface ExtrasCategoryStat {
  id: CarryCategory;
  count: number;
  bytes: number;
  /** С местом назначения. / With a target. */
  placeable: number;
  placeableBytes: number;
  /** Уже лежат такие же. / Already in place. */
  same: number;
  differ: number;
  /** Почему остаются (без места назначения), по причинам. / Why files stay (no target), by reason. */
  missBy: Partial<Record<ExtrasMiss, number>>;
}

export interface ExtrasPlan {
  items: ExtrasItem[];
  stats: ExtrasCategoryStat[];
  files: number;
  bytes: number;
}

export interface ExtrasPlanOptions {
  roms: readonly ExtrasRom[];
  isRomFile: (name: string) => boolean;
  /** Консоль по имени папки (без регистра), null — не консоль. / Console by folder name. */
  consoleOfDir?: (name: string) => string | null;
  /** Есть ли служебные папки (единая папка). / Whether service folders exist (single folder). */
  hasService?: (kind: 'bios' | 'themes' | 'emuls') => boolean;
  shouldStop?: () => boolean;
  onProgress?: (files: number, current: string) => void;
}

const MAX_DEPTH = 12;
// Папки, которые снимаются с пути, чтобы найти папку консоли (как у мастера).
// Folders stripped from a path to reach the console folder (as in the wizard).
const WRAPPER_DIR_RE = /^(patch(es)?|ips|bps|ups|xdelta|cheats?|читы|hackroms|hacks?|translations?|saves?|savestates?|states?)$/i;

/** Папки → консоль по умолчанию (как в скане). / Default folder → console aliases (as in the scan). */
export const DEFAULT_CONSOLE_DIR_ALIASES: Readonly<Record<string, string>> = {
  famicom: 'famicom', fc: 'famicom', fds: 'fds', nes: 'nes', dendy: 'nes',
  snes: 'snes', sfc: 'snes', superfamicom: 'snes', 'super nintendo': 'snes',
  gba: 'gba', 'game boy advance': 'gba', 'gameboy advance': 'gba',
  gbc: 'gbc', 'game boy color': 'gbc', 'gameboy color': 'gbc',
  gb: 'gb', 'game boy': 'gb', gameboy: 'gb',
  megadrive: 'genesis', genesis: 'genesis', md: 'genesis', 'mega drive': 'genesis',
  mastersystem: 'mastersystem', sms: 'mastersystem', 'master system': 'mastersystem',
  gamegear: 'gamegear', gg: 'gamegear', 'game gear': 'gamegear',
  sega32x: 'sega32x', '32x': 'sega32x',
  pcengine: 'pcengine', pce: 'pcengine', turbografx: 'pcengine', tg16: 'pcengine',
  psx: 'psx', ps1: 'psx', playstation: 'psx',
  psp: 'psp', nds: 'nds', ds: 'nds', n64: 'n64', nintendo64: 'n64',
  arcade: 'arcade', mame: 'arcade', fbneo: 'arcade', neogeo: 'arcade', cps: 'arcade',
  ports: 'ports', portmaster: 'ports',
};

const dirOf = (rel: string) => {
  const i = rel.lastIndexOf('/');
  return i < 0 ? '' : rel.slice(0, i);
};

/** Основа сохранения без суффикса (самый длинный подходящий). / Save stem without its suffix. */
export function saveStemOf(name: string): { stem: string; suffix: string } | null {
  const low = name.toLowerCase();
  let best = '';
  for (const s of SAVE_SUFFIXES) if (low.length > s.length && low.endsWith(s) && s.length > best.length) best = s;
  if (!best) return null;
  return { stem: name.slice(0, name.length - best.length), suffix: name.slice(name.length - best.length) };
}

/** Индекс ромов библиотеки по имени файла и по ключу названия. / Library ROM index. */
export interface RomIndex {
  byStem: Map<string, ExtrasRom[]>;
  byKey: Map<string, ExtrasRom[]>;
  /** Имя папки ромов → консоли (папки самой библиотеки). / Library folder name → consoles. */
  dirConsoles: Map<string, string>;
}

export function buildRomIndex(roms: readonly ExtrasRom[]): RomIndex {
  const byStem = new Map<string, ExtrasRom[]>();
  const byKey = new Map<string, ExtrasRom[]>();
  const dirCount = new Map<string, Map<string, number>>();
  const push = (m: Map<string, ExtrasRom[]>, k: string, r: ExtrasRom) => {
    if (!k) return;
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  };
  for (const r of roms) {
    push(byStem, r.stem.trim().toLowerCase(), r);
    const keys = new Set([gameMediaNameKey(r.stem), gameMediaNameKey(r.title)]);
    for (const k of keys) if (k && !/^\d+$/.test(k)) push(byKey, k, r);
    const parts = dirOf(String(r.relativePath || '').replace(/\\/g, '/')).split('/').filter(Boolean);
    while (parts.length && WRAPPER_DIR_RE.test(parts[parts.length - 1])) parts.pop();
    const last = (parts[parts.length - 1] || '').toLowerCase();
    if (last && r.consoleCode) {
      let m = dirCount.get(last);
      if (!m) dirCount.set(last, (m = new Map()));
      m.set(r.consoleCode, (m.get(r.consoleCode) || 0) + 1);
    }
  }
  const dirConsoles = new Map<string, string>();
  for (const [d, m] of dirCount) dirConsoles.set(d, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  return { byStem, byKey, dirConsoles };
}

/**
 * Консоль по папкам пути, от самой глубокой: папки библиотеки, коды консолей, псевдонимы.
 * The console from the path folders, innermost first.
 */
export function consoleHintFor(
  dirRel: string,
  idx: RomIndex,
  knownCodes: ReadonlySet<string>,
  consoleOfDir?: (name: string) => string | null
): string | null {
  const parts = dirRel.split('/').filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const low = parts[i].trim().toLowerCase();
    const hit =
      idx.dirConsoles.get(low) ||
      (knownCodes.has(low) ? low : null) ||
      consoleOfDir?.(low) ||
      DEFAULT_CONSOLE_DIR_ALIASES[low] ||
      null;
    if (hit) return hit;
  }
  return null;
}

/** Выбор рома из кандидатов: консоль из пути, точное имя. / Pick a ROM from candidates. */
function pickRom(
  list: ExtrasRom[] | undefined,
  console: string | null,
  exactStem: string
): { rom: ExtrasRom | null; ambiguous: boolean } {
  if (!list || list.length === 0) return { rom: null, ambiguous: false };
  let pool = list;
  if (console) {
    const same = list.filter((r) => r.consoleCode === console);
    if (same.length) pool = same;
    else return { rom: null, ambiguous: false };
  }
  const consoles = new Set(pool.map((r) => r.consoleCode));
  if (consoles.size > 1) return { rom: null, ambiguous: true };
  const exact = pool.find((r) => r.stem.toLowerCase() === exactStem.toLowerCase());
  return { rom: exact || pool[0], ambiguous: false };
}

/** Ром для имени: точное имя файла, потом ключ названия. / ROM for a name: exact stem, then title key. */
export function matchRomByName(
  idx: RomIndex,
  stem: string,
  console: string | null,
  title = ''
): { rom: ExtrasRom | null; by: ExtrasMatchBy | null; ambiguous: boolean } {
  const exact = pickRom(idx.byStem.get(stem.trim().toLowerCase()), console, stem);
  if (exact.rom) return { rom: exact.rom, by: 'name', ambiguous: false };
  let ambiguous = exact.ambiguous;
  for (const k of [gameMediaNameKey(stem), gameMediaNameKey(title)]) {
    if (!k || /^\d+$/.test(k)) continue;
    const p = pickRom(idx.byKey.get(k), console, stem);
    if (p.rom) return { rom: p.rom, by: 'title', ambiguous: false };
    ambiguous = ambiguous || p.ambiguous;
  }
  return { rom: null, by: null, ambiguous };
}

/** Медиа из gamelist.xml: путь файла (от корня) → имя рома и название в источнике. */
interface GamelistRef {
  romStem: string;
  name: string;
}

function addGamelistRefs(xml: string, dirRel: string, out: Map<string, GamelistRef>): void {
  for (const e of parseGamelistEntries(xml)) {
    const romPath = normalizeGamelistPath(e.path || '');
    const romFile = romPath.split('/').pop() || '';
    const romStem = romFile.replace(/\.[^/.]+$/, '');
    if (!romStem) continue;
    const name = unescapeXml(e.name || '');
    for (const [tag, value] of Object.entries(e.fields)) {
      if (tag === 'path' || !value || !/[\\/.]/.test(value)) continue;
      const p = normalizeGamelistPath(value);
      if (!p || !/\.[a-z0-9]{2,5}$/i.test(p)) continue;
      const full = (dirRel ? `${dirRel}/${p}` : p).replace(/\/\.\//g, '/').toLowerCase();
      if (!out.has(full)) out.set(full, { romStem, name });
    }
  }
}

/** Цель для файла, привязанного к рому или консоли. / The target for a file tied to a ROM or console. */
function targetFor(item: ExtrasItem, name: string, saveSuffix?: string): ExtrasTarget | null {
  const rom = item.rom;
  switch (item.category) {
    case 'covers':
    case 'screens':
    case 'logos':
    case 'fanart':
    case 'videos':
    case 'maps':
    case 'manuals': {
      if (!rom || !item.mediaKind) return null;
      const path = gameMediaTargetPath(item.mediaKind, rom.stem, extOfName(name));
      const segs = path.split('/');
      let file = segs[segs.length - 1];
      // Skraper: Игра_map001, Игра_map002… — вторая и дальше карты не затирают первую.
      // Skraper: Game_map001, Game_map002… — the second and later maps do not overwrite the first.
      const n = item.mediaKind === 'map' ? mapIndexOf(name) : 0;
      if (n > 1) file = file.replace(/-map(\.[^.]+)$/i, `-map${n}$1`);
      return { base: 'media', segs: segs.slice(0, -1), name: file };
    }
    case 'saves':
      if (!rom || !saveSuffix) return null;
      return { base: 'romdir', segs: [], name: `${rom.stem}${saveSuffix}` };
    case 'patches':
      return item.consoleCode ? { base: 'console', segs: [PATCH_DIR], name } : null;
    case 'cheats':
      return item.consoleCode ? { base: 'console', segs: ['cheats'], name } : null;
    case 'hacks':
      return item.consoleCode ? { base: 'console', segs: [HACKROMS_DIR], name } : null;
    default:
      return null;
  }
}

const SERVICE: ReadonlySet<CarryCategory> = new Set(['bios', 'themes', 'emuls']);
const SERVICE_DIR_RE: Record<'bios' | 'themes' | 'emuls', RegExp> = {
  bios: /^(bios|system|firmware|биос)$/i,
  themes: /^(themes?|es[-_ ]?themes?|темы)$/i,
  emuls: /^(emuls?|emulators?|emus|эмуляторы)$/i,
};

/**
 * Обходит папку-источник и строит план. Ничего не пишет.
 * Walks the source folder and builds the plan. Writes nothing.
 */
export async function planExtrasSort(root: any, opts: ExtrasPlanOptions): Promise<ExtrasPlan> {
  const stop = opts.shouldStop || (() => false);
  const idx = buildRomIndex(opts.roms);
  // Медиа из …/hackroms/ относится к хакам, а не к оригиналу. / Media from …/hackroms/ belongs to hacks.
  const hackIdx = buildRomIndex(opts.roms.filter((r) => HACK_PATH_RE.test(String(r.relativePath || '').replace(/\\/g, '/'))));
  const idxFor = (it: ExtrasItem) => (it.category !== 'hacks' && HACK_PATH_RE.test(it.rel) ? hackIdx : idx);
  const codes = new Set(opts.roms.map((r) => r.consoleCode));
  const gl = new Map<string, GamelistRef>();
  const raw: Array<{ rel: string; name: string; size: number; handle: any; parent: any }> = [];

  const walk = async (dir: any, prefix: string, depth: number) => {
    for await (const e of dir.values()) {
      if (stop()) return;
      const name = String(e.name || '');
      if (!name || name.startsWith('.')) continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (e.kind === 'directory') {
        if (SKIP_DIR_RE.test(name)) continue;
        if (depth < MAX_DEPTH) await walk(e, rel, depth + 1);
        continue;
      }
      if (name.toLowerCase() === 'gamelist.xml') {
        try {
          addGamelistRefs(await (await e.getFile()).text(), prefix, gl);
        } catch {}
        continue;
      }
      raw.push({ rel, name, size: await fileSizeOf(e), handle: e, parent: dir });
      if (raw.length % 200 === 0) opts.onProgress?.(raw.length, rel);
    }
  };
  await walk(root, '', 0);

  // Папки над выбранной: если выбрали саму папку консоли (F:\\BDRoms\\gb), её имени нет в путях
  // от корня — консоль берётся из имени корня и полного пути. / Folders above the picked one: when
  // the console folder itself was picked, its name is not in the relative paths.
  const rootDirs = rootPathParts(root);
  const rootHint = rootDirs.length ? consoleHintFor(rootDirs.join('/'), idx, codes, opts.consoleOfDir) : null;

  const isHack = (name: string, rel: string) => isModded(detectRomMod(name, rel));
  const items: ExtrasItem[] = [];
  for (const f of raw) {
    if (stop()) break;
    const c = classifySourceFile(f.rel, f.size, opts.isRomFile, isHack);
    if (!c) continue;
    const dirRel = dirOf(f.rel);
    const hint = consoleHintFor(dirRel, idx, codes, opts.consoleOfDir) || rootHint;
    const item: ExtrasItem = {
      rel: f.rel,
      name: f.name,
      size: f.size,
      handle: f.handle,
      parent: f.parent,
      category: c.category,
      mediaKind: c.mediaKind,
      rom: null,
      consoleCode: hint,
      matchBy: null,
      target: null,
    };
    let saveSuffix: string | undefined;
    let stem = c.stem || f.name.replace(/\.[^/.]+$/, '');
    let ref: GamelistRef | undefined;
    if (c.category === 'roms') {
      item.miss = 'rom-file';
      // Ром источника голосует за консоль своей папки. / A source ROM votes for its folder's console.
      const r = matchRomByName(idx, stem, hint);
      item.romConsole = r.rom?.consoleCode || hint || undefined;
    } else if (c.category === 'other') {
      item.miss = 'unknown';
    } else if (SERVICE.has(c.category)) {
      const kind = c.category as 'bios' | 'themes' | 'emuls';
      if (opts.hasService && !opts.hasService(kind)) item.miss = 'no-layout';
      else {
        const parts = dirRel.split('/').filter(Boolean);
        const at = parts.findIndex((p) => SERVICE_DIR_RE[kind].test(p.trim()));
        item.target = { base: kind, segs: at >= 0 ? parts.slice(at + 1) : [], name: f.name };
      }
    } else {
      // Привязка к рому. / Tie to a ROM.
      if (c.category === 'saves') {
        const s = saveStemOf(f.name);
        if (s) {
          stem = s.stem;
          saveSuffix = s.suffix;
        }
      }
      if (c.category === 'hacks') stem = detectRomMod(f.name, f.rel).originalName.replace(/\.[^/.]+$/, '');
      ref = gl.get(f.rel.toLowerCase());
      item.stem = stem;
      item.saveSuffix = saveSuffix;
      item.glRef = ref;
      item.hintFromPath = Boolean(hint);
      bindItem(item, idxFor(item), hint);
    }
    items.push(item);
  }
  resolveByNeighbours(items, idxFor);
  for (const it of items) {
    delete it.stem;
    delete it.saveSuffix;
    delete it.glRef;
    delete it.hintFromPath;
    delete it.romConsole;
  }
  return summarize(items);
}

/** Папки полного пути выбранной папки (своё окно) или её имя. / The picked folder's path folders, or its name. */
function rootPathParts(root: any): string[] {
  const p = typeof root?.path === 'string' ? root.path : '';
  if (p) return p.split(/[\\/]+/).filter((x: string) => x && !/^[a-z]:$/i.test(x));
  const n = String(root?.name || '').trim();
  return n ? [n] : [];
}

const HACK_PATH_RE = /(^|\/)hackroms\//i;

const LOOSE_CATS: ReadonlySet<CarryCategory> = new Set(['patches', 'cheats', 'hacks']);

/** Привязка файла к рому при известной (или нет) консоли. / Ties a file to a ROM for a console. */
function bindItem(it: ExtrasItem, idx: RomIndex, hint: string | null): void {
  const stem = it.stem || '';
  let m = { rom: null as ExtrasRom | null, by: null as ExtrasMatchBy | null, ambiguous: false };
  if (it.glRef) {
    m = matchRomByName(idx, it.glRef.romStem, hint, it.glRef.name);
    if (m.rom) m.by = 'gamelist';
  }
  if (!m.rom) {
    const n = matchRomByName(idx, stem, hint);
    m = { ...n, ambiguous: m.ambiguous || n.ambiguous };
  }
  it.rom = m.rom;
  it.matchBy = m.by;
  it.consoleCode = m.rom ? m.rom.consoleCode : hint;
  if (!m.rom && hint && LOOSE_CATS.has(it.category)) it.matchBy = 'folder';
  it.target = targetFor(it, it.name, it.saveSuffix);
  it.miss = undefined;
  if (!it.target) it.miss = m.ambiguous ? 'ambiguous' : it.consoleCode || it.rom ? 'no-rom' : 'no-console';
  if (!it.target && LOOSE_CATS.has(it.category)) it.miss = m.ambiguous ? 'ambiguous' : 'no-console';
}

/**
 * Консоль по соседям: если путь не говорит о консоли, а остальные файлы той же папки (или папок
 * выше) уверенно привязались к одной консоли — файл берёт её. Так решаются «игра есть на
 * нескольких консолях» и общие папки media/<вид>/ без имени консоли.
 * The console from neighbours: when the path says nothing, but the other files of the same folder
 * (or folders above) confidently tied to one console, the file takes it.
 */
export function resolveByNeighbours(items: ExtrasItem[], idxFor: (it: ExtrasItem) => RomIndex): void {
  const votes = new Map<string, Map<string, number>>();
  const vote = (rel: string, code: string) => {
    const parts = dirOf(rel).split('/').filter(Boolean);
    for (let i = parts.length; i >= 0; i--) {
      const k = parts.slice(0, i).join('/').toLowerCase();
      let m = votes.get(k);
      if (!m) votes.set(k, (m = new Map()));
      m.set(code, (m.get(code) || 0) + 1);
    }
  };
  for (const it of items) {
    if (it.rom && it.matchBy !== 'folder') vote(it.rel, it.rom.consoleCode);
    else if (it.category === 'roms' && it.romConsole) vote(it.rel, it.romConsole);
  }
  const dominant = (rel: string): string | null => {
    const parts = dirOf(rel).split('/').filter(Boolean);
    // Корень источника не считается: там обычно все консоли вперемешку. / The source root is mixed.
    for (let i = parts.length; i >= 1; i--) {
      const m = votes.get(parts.slice(0, i).join('/').toLowerCase());
      if (!m) continue;
      let total = 0;
      let best: [string, number] = ['', 0];
      for (const e of m) {
        total += e[1];
        if (e[1] > best[1]) best = e;
      }
      if (total >= 3 && best[1] / total >= 0.8) return best[0];
      // Голоса есть, но спорные — выше по дереву не поднимаемся. / Mixed votes: do not go higher.
      if (total >= 3) return null;
    }
    return null;
  };
  for (const it of items) {
    if (it.hintFromPath || it.category === 'roms' || it.category === 'other' || SERVICE.has(it.category)) continue;
    // Без консоли в пути: не привязан или привязан к игре другой консоли, чем почти все соседи.
    // No console in the path: unbound, or bound to another console than nearly all neighbours.
    const open = !it.target && (it.miss === 'ambiguous' || it.miss === 'no-console');
    const odd = Boolean(it.rom);
    if (!open && !odd) continue;
    const code = dominant(it.rel);
    if (code && (open || it.rom!.consoleCode !== code)) bindItem(it, idxFor(it), code);
  }
}

export function summarize(items: ExtrasItem[]): ExtrasPlan {
  const map = new Map<CarryCategory, ExtrasCategoryStat>();
  let bytes = 0;
  for (const it of items) {
    let s = map.get(it.category);
    if (!s) map.set(it.category, (s = { id: it.category, count: 0, bytes: 0, placeable: 0, placeableBytes: 0, same: 0, differ: 0, missBy: {} }));
    s.count++;
    s.bytes += it.size;
    bytes += it.size;
    if (it.target) {
      s.placeable++;
      s.placeableBytes += it.size;
    } else {
      const why = it.miss || 'unknown';
      s.missBy[why] = (s.missBy[why] || 0) + 1;
    }
    if (it.state === 'same') s.same++;
    if (it.state === 'differ') s.differ++;
  }
  const stats = CARRY_CATEGORIES.map((c) => map.get(c)).filter((s): s is ExtrasCategoryStat => Boolean(s));
  return { items, stats, files: items.length, bytes };
}

/** Где в библиотеке лежит базовая папка цели. / Resolves a target's base folder in the library. */
export interface ExtrasDest {
  romDirFor: (rom: ExtrasRom) => Promise<any | null>;
  consoleDirFor: (code: string, create: boolean) => Promise<any | null>;
  /**
   * Папка медиа рома (в единой папке — media/<путь от roms/>). null без create — её ещё нет.
   * The ROM's media folder (single folder: media/<path under roms/>). null without create: not there yet.
   */
  mediaHomeFor: (romDir: any, create: boolean) => Promise<any | null>;
  serviceDir: (kind: 'bios' | 'themes' | 'emuls') => any | null;
  /**
   * Ром лежит вне библиотеки (не в roms/ единой папки): медиа туда не пишем.
   * The ROM sits outside the library (not under roms/): media is not written there.
   */
  isOutside?: (romDir: any) => Promise<boolean>;
}

/** Папка вне библиотеки. / A folder outside the library. */
export const OUTSIDE = Symbol('outside');

async function walkSegs(dir: any, segs: string[], create: boolean): Promise<any | null> {
  let d = dir;
  try {
    for (const s of segs) d = await d.getDirectoryHandle(s, create ? { create: true } : undefined);
    return d;
  } catch {
    return null;
  }
}

// Ключ папки: путь на диске (своё окно) или номер объекта. Иначе одна и та же папка media/…/images
// читается заново для каждого рома — на всей библиотеке это сотни тысяч записей и падение окна.
// A folder key: the disk path (own window) or an object number. Otherwise one media/…/images folder
// is listed again for every ROM — hundreds of thousands of entries on a whole library, and a crash.
const objIds = new WeakMap<object, number>();
let nextObjId = 1;
export function dirKey(dir: any): string {
  if (dir && typeof dir.path === 'string' && dir.path) return `p:${dir.path.replace(/\\/g, '/').toLowerCase()}`;
  if (!dir || typeof dir !== 'object') return 'none';
  let id = objIds.get(dir);
  if (!id) objIds.set(dir, (id = nextObjId++));
  return `o:${id}`;
}

/** Путь папки для отчёта: полный путь на диске, иначе имя. / A folder path for the report. */
export function dirLabel(dir: any, name = ''): string {
  const base = dir && typeof dir.path === 'string' && dir.path ? dir.path : String(dir?.name || '');
  if (!name) return base;
  const sep = base.includes('\\') ? '\\' : '/';
  return base ? `${base.replace(/[\\/]+$/, '')}${sep}${name}` : name;
}

/** Папка цели (с созданием или без). / The target folder (created or not). */
export function makeTargetResolver(dest: ExtrasDest) {
  const romDirs = new Map<string, Promise<any | null>>();
  const bases = new Map<string, Promise<any | null | typeof OUTSIDE>>();
  const cache = new Map<string, Promise<any | null | typeof OUTSIDE>>();
  const romDir = (rom: ExtrasRom) => {
    let p = romDirs.get(rom.id);
    if (!p) romDirs.set(rom.id, (p = dest.romDirFor(rom).catch(() => null)));
    return p;
  };
  const mediaBase = (rd: any, create: boolean) => {
    const k = `${create ? 1 : 0}|${dirKey(rd)}`;
    let p = bases.get(k);
    if (!p) {
      p = (async () => {
        if (dest.isOutside && (await dest.isOutside(rd).catch(() => false))) return OUTSIDE;
        return dest.mediaHomeFor(rd, create);
      })().catch(() => null);
      bases.set(k, p);
    }
    return p;
  };
  return async (it: ExtrasItem, create: boolean): Promise<any | null | typeof OUTSIDE> => {
    const t = it.target;
    if (!t) return null;
    let base: any = null;
    if (t.base === 'media' || t.base === 'romdir') {
      const rd = it.rom ? await romDir(it.rom) : null;
      if (!rd) return null;
      base = t.base === 'media' ? await mediaBase(rd, create) : rd;
      if (base === OUTSIDE) return OUTSIDE;
    } else if (t.base === 'console') {
      base = it.consoleCode ? await dest.consoleDirFor(it.consoleCode, create) : null;
    } else base = dest.serviceDir(t.base);
    if (!base) return null;
    const key = `${create ? 1 : 0}|${dirKey(base)}|${t.segs.join('/').toLowerCase()}`;
    let p = cache.get(key);
    if (!p) cache.set(key, (p = walkSegs(base, t.segs, create)));
    return p;
  };
}

/**
 * Что уже лежит в библиотеке: такой же (имя и размер) или другой файл с тем же именем.
 * Сравнение по размеру; байты сравнивает применение. Список папки читается один раз.
 * What is already in the library: the same (name and size) or a different file of that name.
 */
export async function markExistingState(
  plan: ExtrasPlan,
  dest: ExtrasDest,
  shouldStop: () => boolean = () => false,
  onProgress?: (done: number, total: number) => void
): Promise<ExtrasPlan> {
  const resolve = makeTargetResolver(dest);
  const listing = new Map<string, Map<string, any>>();
  let done = 0;
  const withTarget = plan.items.filter((i) => i.target);
  for (const it of withTarget) {
    if (shouldStop()) break;
    done++;
    if (done % 200 === 0) onProgress?.(done, withTarget.length);
    const dir = await resolve(it, false);
    if (dir === OUTSIDE) {
      it.target = null;
      it.miss = 'outside';
      continue;
    }
    if (!dir) {
      it.state = 'new';
      continue;
    }
    it.destPath = dirLabel(dir, it.target!.name);
    const k = dirKey(dir);
    let names = listing.get(k);
    if (!names) {
      names = new Map();
      try {
        for await (const e of dir.values()) if (e.kind !== 'directory') names.set(String(e.name).toLowerCase(), e);
      } catch {}
      listing.set(k, names);
    }
    const ex = names.get(it.target!.name.toLowerCase());
    if (!ex) it.state = 'new';
    else it.state = (await fileSizeOf(ex)) === it.size ? 'same' : 'differ';
  }
  return summarize(plan.items);
}

export interface ExtrasApplyOptions {
  categories: ReadonlySet<CarryCategory>;
  policy: ExistingFilePolicy;
  /** Перенести (удалить из источника после записи). / Move: delete from the source after writing. */
  move: boolean;
  shouldStop?: () => boolean;
  onItem?: (done: number, total: number, rel: string) => void;
}

/** Папка, куда легли файлы. / A folder files went to. */
export interface ExtrasDestSummary {
  /** Полный путь на диске (своё окно) или имя папки. / Full disk path, or the folder name. */
  path: string;
  files: number;
  bytes: number;
}

export interface ExtrasApplyResult extends LooseCarryResult {
  removed: number;
  failed: number;
  /** Записано байт. / Bytes written. */
  bytes: number;
  byCategory: Partial<Record<CarryCategory, number>>;
  /** Куда легли файлы, по папкам. / Where files went, by folder. */
  dests: ExtrasDestSummary[];
  /** Не записаны: ром вне библиотеки. / Not written: the ROM is outside the library. */
  outside: number;
  /** Первые ошибки записи. / The first write errors. */
  errors: string[];
}

/** Применяет план по галочкам видов. / Applies the plan for the ticked kinds. */
export async function applyExtrasSort(
  plan: ExtrasPlan,
  dest: ExtrasDest,
  opts: ExtrasApplyOptions
): Promise<ExtrasApplyResult> {
  const stop = opts.shouldStop || (() => false);
  const res: ExtrasApplyResult = {
    ...emptyLooseResult(),
    removed: 0,
    failed: 0,
    bytes: 0,
    byCategory: {},
    dests: [],
    outside: 0,
    errors: [],
  };
  const resolve = makeTargetResolver(dest);
  const byDir = new Map<string, ExtrasDestSummary>();
  const todo = plan.items.filter((i) => i.target && opts.categories.has(i.category));
  let done = 0;
  for (const it of todo) {
    if (stop()) break;
    done++;
    opts.onItem?.(done, todo.length, it.rel);
    try {
      const dir = await resolve(it, true);
      if (dir === OUTSIDE) {
        res.outside++;
        res.unplaced.push(it.rel);
        continue;
      }
      if (!dir) {
        res.unplaced.push(it.rel);
        continue;
      }
      const before = res.keptOld;
      const wrote = res.copied + res.replaced + res.keptBoth;
      await carryOneFile(it.handle, dir, it.target!.name, opts.policy, res);
      if (res.copied + res.replaced + res.keptBoth > wrote) {
        res.byCategory[it.category] = (res.byCategory[it.category] || 0) + 1;
        res.bytes += it.size;
        const k = dirKey(dir);
        let d = byDir.get(k);
        if (!d) byDir.set(k, (d = { path: dirLabel(dir), files: 0, bytes: 0 }));
        d.files++;
        d.bytes += it.size;
      }
      // Перенос: исходный удаляется, если файл теперь в библиотеке (записан или уже такой же).
      // Move: the source goes away once the file is in the library (written or identical).
      if (opts.move && res.keptOld === before && it.parent) {
        try {
          await it.parent.removeEntry(it.name);
          res.removed++;
        } catch {}
      }
    } catch (e) {
      res.failed++;
      if (res.errors.length < 5) res.errors.push(`${it.rel}: ${String((e as any)?.message || e)}`);
    }
  }
  res.dests = [...byDir.values()].sort((a, b) => b.files - a.files);
  return res;
}

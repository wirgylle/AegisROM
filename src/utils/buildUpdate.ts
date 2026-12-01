// Обновление уже записанной сборки из библиотеки: сравнение того, что лежит на флешке,
// с тем, что сейчас в библиотеке, и план «что обновится, что добавится» до записи.
// Здесь только чистая логика (без файловой системы), её проверяют тесты buildUpdate.test.ts.
//
// Updating an already written build from the library: compares what is on the card with what
// is in the library now, and builds a "what will be updated, what will be added" plan before
// anything is written. Pure logic only (no file system); covered by buildUpdate.test.ts.

import type { SavedBuildItem, SavedBuildRecord } from '../types/aegis';
import {
  GAMELIST_INFO_TAGS,
  type GamelistEntry,
  findGamelistEntry,
  indexGamelistEntries,
  normalizeGamelistPath,
  parseGamelistEntries,
  unescapeXml,
} from './gamelistXml.ts';
import { buildSyncComparisonKey } from './syncAndBuildsStorage.ts';

export type BuildUpdateMediaKind = 'image' | 'thumbnail' | 'marquee' | 'video';

/** Поля строки библиотеки, которые нужны плану. / Library row fields the plan needs. */
export interface BuildUpdateLibRow {
  id: string;
  title: string;
  consoleShort: string;
  cleanFile: string;
  oldFile: string;
  region?: string;
  crc32?: string;
  desc?: string;
  developer?: string;
  publisher?: string;
  players?: string;
  rating?: string;
}

// ---------------------------------------------------------------------------
// Сопоставление игры сборки с библиотекой / Matching a build game to the library
// ---------------------------------------------------------------------------

export interface LibraryIndex<R extends BuildUpdateLibRow> {
  byId: Map<string, R>;
  byKey: Map<string, R[]>;
  /** Консоль + имя исходного файла. / Console + source file name. */
  byFile: Map<string, R>;
}

function fileKey(consoleShort: string, file: string): string {
  return `${consoleShort.toUpperCase()}::${(file || '').toLowerCase()}`;
}

export function comparisonKeyOf(consoleShort: string, title: string, file: string): string {
  return `${consoleShort.toUpperCase()}::${buildSyncComparisonKey(title, file)}`;
}

export function indexLibrary<R extends BuildUpdateLibRow>(rows: R[]): LibraryIndex<R> {
  const byId = new Map<string, R>();
  const byKey = new Map<string, R[]>();
  const byFile = new Map<string, R>();
  for (const r of rows) {
    byId.set(r.id, r);
    if (r.oldFile) {
      const fk = fileKey(r.consoleShort, r.oldFile);
      if (!byFile.has(fk)) byFile.set(fk, r);
    }
    const k = comparisonKeyOf(r.consoleShort, r.title, r.cleanFile || r.oldFile);
    const list = byKey.get(k);
    if (list) list.push(r);
    else byKey.set(k, [r]);
  }
  return { byId, byKey, byFile };
}

/**
 * Та же игра в библиотеке: по id, затем по тому же исходному файлу (файл заменили, название
 * поменяли), затем по названию и консоли (русская версия в приоритете, как в старой синхронизации).
 * The same game in the library: by id, then by the same source file (the file was replaced and
 * the title changed), then by title and console (the Russian edition wins, as in the old sync).
 */
export function matchBuildItem<R extends BuildUpdateLibRow>(item: SavedBuildItem, index: LibraryIndex<R>): R | undefined {
  const byId = index.byId.get(item.gameId);
  if (byId) return byId;
  const byFile = item.oldFile ? index.byFile.get(fileKey(item.consoleShort, item.oldFile)) : undefined;
  if (byFile) return byFile;
  const hits = index.byKey.get(comparisonKeyOf(item.consoleShort, item.title, item.cleanFile || item.oldFile)) || [];
  return hits.find((r) => (r.region || '').toUpperCase() === 'RUS') || hits[0];
}

const PLACEHOLDER_CRC = new Set(['', 'A1B2C3D4', 'XMLMATCH']);

export type BuildUpdateReason =
  | { code: 'region'; from: string; to: string }
  | { code: 'crc'; from: string; to: string }
  | { code: 'sourceFile'; file: string }
  | { code: 'rename'; from: string; to: string }
  | { code: 'missingOnCard'; path: string }
  | { code: 'info'; tags: string[] }
  | { code: 'noEntry' }
  | { code: 'media'; kinds: BuildUpdateMediaKind[] }
  | { code: 'newInLibrary'; file: string }
  | { code: 'notInBuild'; file: string }
  | { code: 'goneFromLibrary'; path: string };

/**
 * Чем версия рома в библиотеке отличается от записанной: регион, CRC, исходный файл.
 * How the library's ROM edition differs from the written one: region, CRC, source file.
 */
export function editionChanges(item: SavedBuildItem, lib: BuildUpdateLibRow): BuildUpdateReason[] {
  const out: BuildUpdateReason[] = [];
  const bReg = (item.region || 'USA').toUpperCase();
  const lReg = (lib.region || 'USA').toUpperCase();
  if (bReg !== lReg) out.push({ code: 'region', from: bReg, to: lReg });
  const bCrc = (item.crc32 || '').toUpperCase();
  const lCrc = (lib.crc32 || '').toUpperCase();
  if (!PLACEHOLDER_CRC.has(bCrc) && !PLACEHOLDER_CRC.has(lCrc) && bCrc !== lCrc) {
    out.push({ code: 'crc', from: bCrc.slice(0, 8), to: lCrc.slice(0, 8) });
  }
  const libClean = (lib.cleanFile || lib.oldFile || '').toLowerCase();
  const libOld = (lib.oldFile || '').toLowerCase();
  if ((item.cleanFile || '').toLowerCase() !== libClean && (item.oldFile || '').toLowerCase() !== libOld) {
    out.push({ code: 'sourceFile', file: lib.cleanFile || lib.oldFile });
  }
  return out;
}

/** Имя файла без папки и расширения. / File name without folder and extension. */
export function stemOfPath(path: string): string {
  const name = path.replace(/\\/g, '/').split('/').pop() || '';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Путь в сборке относительно папки консоли. / A build path relative to the console folder. */
export function pathInConsoleFolder(targetPath: string, folderPath: string): string {
  const prefix = `${folderPath.replace(/\/+$/, '')}/`;
  return targetPath.startsWith(prefix) ? targetPath.slice(prefix.length) : targetPath;
}

/**
 * Мультидиск лежит в своей подпапке («psx/Игра/Игра.m3u»): удалять надо её целиком.
 * A multi-disc game sits in its own subfolder ("psx/Game/Game.m3u"): remove it as a whole.
 */
export function oldBuildFilesToRemove(item: SavedBuildItem): { kind: 'file' | 'dir'; path: string } {
  const rel = pathInConsoleFolder(item.targetPath, item.folderPath);
  const parts = rel.split('/').filter(Boolean);
  if (item.m3uFileName && parts.length >= 2) {
    return { kind: 'dir', path: `${item.folderPath}/${parts[0]}` };
  }
  return { kind: 'file', path: item.targetPath };
}

/**
 * Дорожки образа рядом со старым .cue/.gdi/.ccd/.mds: «Имя.bin», «Имя (Track 2).bin» и т.п.
 * Только точное совпадение имени, чтобы не задеть «Contra Force» при удалении «Contra».
 * Image tracks next to an old .cue/.gdi/.ccd/.mds: "Name.bin", "Name (Track 2).bin" and so on.
 * Exact name match only, so removing "Contra" never touches "Contra Force".
 */
export function companionFilesToRemove(oldFileName: string, folderNames: string[]): string[] {
  const lower = oldFileName.toLowerCase();
  if (!/\.(cue|gdi|ccd|mds)$/.test(lower)) return [];
  const stem = stemOfPath(oldFileName).toLowerCase();
  const out: string[] = [];
  for (const name of folderNames) {
    const n = name.toLowerCase();
    if (n === lower) continue;
    const m = n.match(/^(.*)\.(bin|img|raw|sub|mdf|iso|wav)$/);
    if (!m) continue;
    const base = m[1];
    if (base === stem || (base.startsWith(`${stem} (track `) && base.endsWith(')'))) out.push(name);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Данные gamelist.xml / gamelist.xml data
// ---------------------------------------------------------------------------

function escapeXmlText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Поля игры из библиотеки для gamelist.xml (уже экранированные): из gamelist.xml рядом с ромом,
 * ручные правки редактора важнее. Так же считает выгрузка сборки.
 * Library game fields for gamelist.xml (already escaped): from the gamelist.xml next to the ROM,
 * manual editor edits win. The build export computes them the same way.
 */
export function libraryGameInfo(
  sourceFields: Record<string, string> | undefined,
  row: Pick<BuildUpdateLibRow, 'desc' | 'developer' | 'publisher' | 'players' | 'rating'>
): Record<string, string> {
  const info: Record<string, string> = {};
  for (const tag of GAMELIST_INFO_TAGS) {
    if (sourceFields?.[tag]) info[tag] = sourceFields[tag];
  }
  if (row.desc) info.desc = escapeXmlText(row.desc);
  if (row.developer) info.developer = escapeXmlText(row.developer);
  if (row.publisher) info.publisher = escapeXmlText(row.publisher);
  if (row.players) info.players = escapeXmlText(row.players);
  if (row.rating) info.rating = escapeXmlText(row.rating);
  return info;
}

function normText(v: string | undefined): string {
  return unescapeXml(v || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function sameValue(tag: string, a: string, b: string): boolean {
  if (tag === 'rating') {
    const x = parseFloat(a);
    const y = parseFloat(b);
    if (Number.isFinite(x) && Number.isFinite(y)) return Math.abs(x - y) < 0.005;
  }
  return a === b;
}

/**
 * Какие поля записи gamelist.xml на флешке устарели. Пустое поле в библиотеке не считается
 * изменением: запись на флешке его сохранит. 'name' — название игры.
 * Which fields of the card's gamelist.xml entry are outdated. An empty library field is not a
 * change: the card's entry keeps it. 'name' is the game title.
 */
export function diffGamelistInfo(
  libInfo: Record<string, string>,
  libName: string,
  drive: GamelistEntry | undefined
): string[] {
  if (!drive) return [];
  const out: string[] = [];
  if (normText(libName) && normText(libName) !== normText(drive.name)) out.push('name');
  for (const tag of GAMELIST_INFO_TAGS) {
    const lib = normText(libInfo[tag]);
    if (!lib) continue;
    if (!sameValue(tag, lib, normText(drive.fields[tag]))) out.push(tag);
  }
  return out;
}

/**
 * Запись для gamelist.xml при обновлении: чего нет в библиотеке, берём из записи на флешке,
 * чтобы обновление ничего не стирало.
 * A gamelist.xml entry during an update: anything the library lacks is taken from the card's
 * entry, so an update never erases data.
 */
export function mergeWithCardEntry(
  info: Record<string, string>,
  media: Partial<Record<BuildUpdateMediaKind, string>>,
  card: GamelistEntry | undefined,
  mediaExists?: (relInConsole: string) => boolean
): { info: Record<string, string>; media: Partial<Record<BuildUpdateMediaKind, string>> } {
  if (!card) return { info, media };
  const outInfo: Record<string, string> = {};
  for (const tag of GAMELIST_INFO_TAGS) {
    const v = info[tag] || card.fields[tag];
    if (v) outInfo[tag] = v;
  }
  const outMedia: Partial<Record<BuildUpdateMediaKind, string>> = { ...media };
  for (const kind of ['image', 'thumbnail', 'marquee', 'video'] as BuildUpdateMediaKind[]) {
    if (outMedia[kind]) continue;
    const raw = card.fields[kind];
    if (!raw) continue;
    const rel = unescapeXml(raw).replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    if (!rel || rel.includes('..') || rel.startsWith('/')) continue;
    if (mediaExists && !mediaExists(rel)) continue;
    outMedia[kind] = rel;
  }
  return { info: outInfo, media: outMedia };
}

// ---------------------------------------------------------------------------
// Новые ромы / New ROMs
// ---------------------------------------------------------------------------

/** Встроенные демо-игры каталога, у них нет файла. / Built-in demo catalog games, no file. */
export function isDemoRow(id: string): boolean {
  return id.startsWith('b_');
}

/** Консоли сборки. / The build's consoles. */
export function buildConsoles(build: Pick<SavedBuildRecord, 'items'>): Set<string> {
  return new Set(build.items.map((i) => i.consoleShort.toUpperCase()));
}

/**
 * id игр библиотеки по консолям сборки: запоминаются при выгрузке, чтобы потом отличить
 * новые ромы от тех, что были и раньше, но в сборку не вошли.
 * Library game ids for the build's consoles: stored at export so that later new ROMs can be
 * told apart from ones that were there before but were left out of the build.
 */
export function knownIdsForBuild(consoles: Set<string>, libraryRows: BuildUpdateLibRow[]): string[] {
  return libraryRows.filter((r) => consoles.has(r.consoleShort.toUpperCase()) && !isDemoRow(r.id)).map((r) => r.id);
}

/**
 * Игры библиотеки для консолей сборки, которых в сборке нет.
 * fresh — появились после записи сборки (их по умолчанию добавляем);
 * older — были и раньше (галочки сняты). Если сборка записана до этой версии и список не
 * сохранён, все такие игры считаются older: новизну проверить не по чему.
 *
 * Library games for the build's consoles that the build lacks. fresh: appeared after the build
 * was written (added by default); older: were there before (unticked). A build written before
 * this version has no stored list, so all such games are older: there is nothing to compare to.
 */
export function collectNewRomCandidates<R extends BuildUpdateLibRow>(
  build: Pick<SavedBuildRecord, 'items' | 'knownLibraryIds'>,
  libraryRows: R[],
  matchedIds: Set<string>
): { fresh: R[]; older: R[] } {
  const consoles = buildConsoles(build);
  const inBuildIds = new Set(build.items.map((i) => i.gameId));
  const known = Array.isArray(build.knownLibraryIds) ? new Set(build.knownLibraryIds) : null;
  const fresh: R[] = [];
  const older: R[] = [];
  for (const r of libraryRows) {
    if (isDemoRow(r.id)) continue;
    if (!consoles.has(r.consoleShort.toUpperCase())) continue;
    if (matchedIds.has(r.id) || inBuildIds.has(r.id)) continue;
    if (known && !known.has(r.id)) fresh.push(r);
    else older.push(r);
  }
  return { fresh, older };
}

// ---------------------------------------------------------------------------
// План / The plan
// ---------------------------------------------------------------------------

/**
 * Группы плана. full — ром пишется заново (и медиа, и запись gamelist.xml);
 * refresh — ром на месте, обновляются только медиа и запись gamelist.xml; none — только показ.
 * Plan groups. full: the ROM is written again (plus media and the gamelist.xml entry);
 * refresh: the ROM stays, only media and the gamelist.xml entry are updated; none: shown only.
 */
export type BuildUpdateGroup = 'new' | 'changed' | 'missing' | 'refresh' | 'older' | 'gone';
export type BuildUpdateApply = 'full' | 'refresh' | 'none';

export const BUILD_UPDATE_GROUPS: BuildUpdateGroup[] = ['new', 'changed', 'missing', 'refresh', 'older', 'gone'];

export interface BuildUpdateEntry {
  id: string;
  group: BuildUpdateGroup;
  apply: BuildUpdateApply;
  title: string;
  consoleShort: string;
  /** Игра библиотеки. / The library game. */
  libraryId?: string;
  /** Номер игры в build.items (для обновления существующих). / Index in build.items (existing games). */
  itemIndex?: number;
  reasons: BuildUpdateReason[];
  /** Файл рома есть в этом сеансе (нужен для full). / The ROM file is loaded in this session (needed for full). */
  hasFile: boolean;
  selected: boolean;
  /** Медиа, которые надо перезаписать, даже если размер совпал. / Media to rewrite even if the size matches. */
  forceMedia?: BuildUpdateMediaKind[];
}

/** Что известно об одной игре сборки после проверки флешки. / What is known about one build game after the card check. */
export interface BuildItemFacts {
  itemIndex: number;
  item: SavedBuildItem;
  lib?: BuildUpdateLibRow;
  hasFile: boolean;
  /** Ром на флешке на месте. / The ROM is on the card. */
  onCard: boolean;
  /** Папка консоли и имя без расширения, под которыми игра легла бы сейчас. / Folder and stem the game would get now. */
  newFolderPath?: string;
  newStem?: string;
  /** Поля gamelist.xml, которые устарели. / Outdated gamelist.xml fields. */
  infoTags?: string[];
  /** На флешке нет записи gamelist.xml для этой игры. / The card's gamelist.xml has no entry for this game. */
  noEntry?: boolean;
  /** Медиа, которых нет на флешке или которые отличаются. / Media missing on the card or different. */
  mediaKinds?: BuildUpdateMediaKind[];
  /** Из них отличаются (файл есть, но другой). / Of those, different (a file exists, but another one). */
  mediaChanged?: BuildUpdateMediaKind[];
}

/**
 * Решение по одной игре сборки. Ничего не пишет, только описывает.
 * The decision for one build game. Writes nothing, only describes.
 */
export function classifyBuildItem(f: BuildItemFacts): BuildUpdateEntry | null {
  const base = {
    id: `bu_item_${f.itemIndex}`,
    title: f.item.title,
    consoleShort: f.item.consoleShort.toUpperCase(),
    itemIndex: f.itemIndex,
    hasFile: f.hasFile,
  };
  if (!f.lib) {
    if (isDemoRow(f.item.gameId)) return null;
    return {
      ...base,
      group: 'gone',
      apply: 'none',
      reasons: [{ code: 'goneFromLibrary', path: f.item.targetPath }],
      selected: false,
    };
  }
  const libId = f.lib.id;
  const reasons: BuildUpdateReason[] = editionChanges(f.item, f.lib);
  const oldStem = stemOfPath(f.item.targetPath);
  const renamed =
    Boolean(f.newStem) &&
    (oldStem.toLowerCase() !== (f.newStem || '').toLowerCase() ||
      (f.newFolderPath !== undefined && f.newFolderPath !== f.item.folderPath));
  if (renamed) reasons.push({ code: 'rename', from: oldStem, to: f.newStem || '' });

  if (reasons.length > 0) {
    return { ...base, libraryId: libId, group: 'changed', apply: 'full', reasons, selected: f.hasFile };
  }
  if (!f.onCard) {
    return {
      ...base,
      libraryId: libId,
      group: 'missing',
      apply: 'full',
      reasons: [{ code: 'missingOnCard', path: f.item.targetPath }],
      selected: f.hasFile,
    };
  }
  const refresh: BuildUpdateReason[] = [];
  if (f.noEntry) refresh.push({ code: 'noEntry' });
  if (f.infoTags && f.infoTags.length > 0) refresh.push({ code: 'info', tags: f.infoTags });
  if (f.mediaKinds && f.mediaKinds.length > 0) refresh.push({ code: 'media', kinds: f.mediaKinds });
  if (refresh.length === 0) return null;
  return {
    ...base,
    libraryId: libId,
    group: 'refresh',
    apply: 'refresh',
    reasons: refresh,
    selected: true,
    forceMedia: f.mediaChanged && f.mediaChanged.length > 0 ? f.mediaChanged : undefined,
  };
}

/** Строка плана для игры, которой нет в сборке. / A plan entry for a game the build lacks. */
export function newRomEntry(row: BuildUpdateLibRow, fresh: boolean, hasFile: boolean): BuildUpdateEntry {
  const file = row.cleanFile || row.oldFile;
  return {
    id: `bu_new_${row.id}`,
    group: fresh ? 'new' : 'older',
    apply: 'full',
    title: row.title,
    consoleShort: row.consoleShort.toUpperCase(),
    libraryId: row.id,
    reasons: [fresh ? { code: 'newInLibrary', file } : { code: 'notInBuild', file }],
    hasFile,
    selected: fresh && hasFile,
  };
}

export interface BuildUpdateSummary {
  counts: Record<BuildUpdateGroup, number>;
  selectedFull: number;
  selectedRefresh: number;
}

export function summarizeBuildUpdate(entries: BuildUpdateEntry[]): BuildUpdateSummary {
  const counts = Object.fromEntries(BUILD_UPDATE_GROUPS.map((g) => [g, 0])) as Record<BuildUpdateGroup, number>;
  let selectedFull = 0;
  let selectedRefresh = 0;
  for (const e of entries) {
    counts[e.group]++;
    if (!e.selected) continue;
    if (e.apply === 'full' && e.hasFile) selectedFull++;
    else if (e.apply === 'refresh') selectedRefresh++;
  }
  return { counts, selectedFull, selectedRefresh };
}

/** Можно ли применить строку. / Whether an entry can be applied. */
export function canApply(e: BuildUpdateEntry): boolean {
  if (e.apply === 'none') return false;
  if (e.apply === 'full') return e.hasFile;
  return true;
}

// ---------------------------------------------------------------------------
// Запись сборки после обновления / The saved build after an update
// ---------------------------------------------------------------------------

/**
 * Список игр сборки после обновления: заменённые по номеру, новые в конец.
 * The build's games after an update: replaced ones by index, new ones appended.
 */
export function mergeBuildItems(
  items: SavedBuildItem[],
  replaced: Map<number, SavedBuildItem>,
  added: SavedBuildItem[]
): SavedBuildItem[] {
  const out = items.map((it, i) => replaced.get(i) || it);
  const seen = new Set(out.map((i) => i.targetPath.toLowerCase()));
  for (const a of added) {
    if (seen.has(a.targetPath.toLowerCase())) continue;
    seen.add(a.targetPath.toLowerCase());
    out.push(a);
  }
  return out;
}

/**
 * Список игр в aegisrom_build_manifest.json после обновления: старые пути убираются, новые
 * записи заменяют записи с тем же путём.
 * The game list in aegisrom_build_manifest.json after an update: old paths are dropped, new
 * entries replace entries with the same path.
 */
export function mergeManifestItems<T extends { targetPath?: string }>(
  existing: T[],
  updates: T[],
  removedPaths: string[]
): T[] {
  const drop = new Set(removedPaths.map((p) => p.toLowerCase()));
  const byPath = new Map<string, T>();
  for (const e of existing) {
    const k = (e.targetPath || '').toLowerCase();
    if (!k || drop.has(k)) continue;
    byPath.set(k, e);
  }
  for (const u of updates) {
    const k = (u.targetPath || '').toLowerCase();
    if (k) byPath.set(k, u);
  }
  return [...byPath.values()];
}

// ---------------------------------------------------------------------------
// Чтение флешки (только чтение) / Reading the card (read-only)
// ---------------------------------------------------------------------------

/**
 * Читает папку сборки на флешке: списки папок и gamelist.xml кэшируются, ничего не создаётся.
 * Reads the build folder on the card: folder listings and gamelist.xml are cached, nothing is created.
 */
export class CardFolderReader {
  private root: any;
  private dirs = new Map<string, Promise<Map<string, any> | null>>();
  private gamelists = new Map<string, Promise<{ byPath: Map<string, GamelistEntry>; byName: Map<string, GamelistEntry> } | null>>();

  constructor(root: any) {
    this.root = root;
  }

  private parts(rel: string): string[] {
    return rel.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
  }

  /** Содержимое папки: имя в нижнем регистре → handle. / Folder contents: lower-case name → handle. */
  list(rel: string): Promise<Map<string, any> | null> {
    const key = this.parts(rel).join('/').toLowerCase();
    let p = this.dirs.get(key);
    if (!p) {
      p = (async () => {
        try {
          let dir = this.root;
          for (const part of this.parts(rel)) dir = await dir.getDirectoryHandle(part);
          const out = new Map<string, any>();
          for await (const e of dir.values()) out.set(String(e.name).toLowerCase(), e);
          return out;
        } catch {
          return null;
        }
      })();
      this.dirs.set(key, p);
    }
    return p;
  }

  /** Размер файла или null, если его нет. / File size, or null when it is missing. */
  async fileSize(rel: string): Promise<number | null> {
    const parts = this.parts(rel);
    const name = parts.pop();
    if (!name) return null;
    const dir = await this.list(parts.join('/'));
    const h = dir?.get(name.toLowerCase());
    if (!h || h.kind !== 'file') return null;
    try {
      return (await h.getFile()).size;
    } catch {
      return null;
    }
  }

  /** Файл есть по списку папки (без чтения). / The file is listed in its folder (no read). */
  async has(rel: string): Promise<boolean> {
    const parts = this.parts(rel);
    const name = parts.pop();
    if (!name) return false;
    const dir = await this.list(parts.join('/'));
    return Boolean(dir?.get(name.toLowerCase()));
  }

  private gamelist(folder: string) {
    const key = this.parts(folder).join('/').toLowerCase();
    let p = this.gamelists.get(key);
    if (!p) {
      p = (async () => {
        const dir = await this.list(folder);
        const h = dir?.get('gamelist.xml');
        if (!h || h.kind !== 'file') return null;
        try {
          const entries = parseGamelistEntries(await (await h.getFile()).text());
          const byPath = new Map<string, GamelistEntry>();
          for (const e of entries) {
            const k = normalizeGamelistPath(e.path);
            if (!byPath.has(k)) byPath.set(k, e);
          }
          return { byPath, byName: indexGamelistEntries(entries) };
        } catch {
          return null;
        }
      })();
      this.gamelists.set(key, p);
    }
    return p;
  }

  /** Есть ли gamelist.xml в папке консоли. / Whether the console folder has a gamelist.xml. */
  async hasGamelist(folder: string): Promise<boolean> {
    return Boolean(await this.gamelist(folder));
  }

  /** Запись gamelist.xml для пути относительно папки консоли. / The gamelist.xml entry for a path relative to the console folder. */
  async gamelistEntry(folder: string, relInConsole: string): Promise<GamelistEntry | undefined> {
    const gl = await this.gamelist(folder);
    if (!gl) return undefined;
    return gl.byPath.get(normalizeGamelistPath(relInConsole)) || findGamelistEntry(gl.byName, relInConsole);
  }
}

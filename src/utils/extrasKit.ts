// Набор для флешки (Среда → Темы и тулзы): что выбрано, скачивание в кэш через Go
// (/api/extras/*) и раскладка по папкам прошивки по кнопке «Загрузить на флешку».
// Существующее на карте не перезаписываем: если папка или файл уже есть, пункт пропускается.
//
// The card kit (Environment → Themes & tools): what is chosen, downloading into the cache
// through Go (/api/extras/*) and laying it out into the firmware folders on "Copy to card".
// Nothing on the card is overwritten: if a folder or file is already there, the item is skipped.

import { forEachZipEntry, listZipNames } from './zipReader.ts';
import { safeZipPath } from './portMasterInstall.ts';
import { EXTRAS_CATALOG, extraDestFor, type ExtraItem } from './extrasCatalog.ts';
import { getSdFirmwareProfile, type SdRepairFirmwareId } from './sdLayout.ts';
import { installThemeBytes, ThemeExistsError, type ThemeEntry } from './themeCatalog.ts';

export type KitTheme = Pick<ThemeEntry, 'id' | 'catalog' | 'name' | 'author' | 'downloadUrl' | 'folderName' | 'previewUrl'>;

export type KitEntry =
  | { kind: 'tool'; key: string; firmware: SdRepairFirmwareId; itemId: string; platform?: string }
  | { kind: 'theme'; key: string; firmware: SdRepairFirmwareId; theme: KitTheme };

// Ключ кэша: из адреса (одинаковый файл — один ключ). Только символы, которые пропускает Go.
// Cache key: from the address (same file, same key). Only characters Go accepts.
export function kitKeyFor(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `x-${h.toString(16).padStart(8, '0')}-${url.length}`;
}

export function kitEntryUrl(e: KitEntry): string | null {
  if (e.kind === 'theme') return e.theme.downloadUrl;
  return EXTRAS_CATALOG.find((x) => x.id === e.itemId)?.download?.url || null;
}

export function kitToolEntry(item: ExtraItem, firmware: SdRepairFirmwareId, platform?: string): KitEntry | null {
  if (!item.download || extraDestFor(item, firmware, platform) === null) return null;
  return { kind: 'tool', key: kitKeyFor(item.download.url), firmware, itemId: item.id, platform: item.platforms ? platform : undefined };
}

export function kitThemeEntry(theme: ThemeEntry, firmware: SdRepairFirmwareId): KitEntry {
  const { id, catalog, name, author, downloadUrl, folderName, previewUrl } = theme;
  return { kind: 'theme', key: kitKeyFor(downloadUrl), firmware, theme: { id, catalog, name, author, downloadUrl, folderName, previewUrl } };
}

// Один и тот же пункт в наборе: для инструмента — прошивка+id+устройство, для темы — прошивка+id.
// The same kit item: firmware+id+device for a tool, firmware+id for a theme.
export function kitEntryId(e: KitEntry): string {
  return e.kind === 'tool' ? `tool|${e.firmware}|${e.itemId}|${e.platform || ''}` : `theme|${e.firmware}|${e.theme.id}`;
}

// ---------- хранение набора / keeping the kit ----------

const KIT_STORAGE = 'aegis.extrasKit.v1';

export function loadKit(): KitEntry[] {
  try {
    const raw = localStorage.getItem(KIT_STORAGE);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((e) => e && (e.kind === 'tool' || e.kind === 'theme') && typeof e.key === 'string') : [];
  } catch {
    return [];
  }
}

export function saveKit(list: KitEntry[]): void {
  try {
    localStorage.setItem(KIT_STORAGE, JSON.stringify(list));
  } catch {}
}

// ---------- кэш через Go / the Go cache ----------

export interface KitStatus {
  state: 'none' | 'download' | 'done' | 'error';
  done?: number;
  total?: number;
  error?: string;
}

const q = encodeURIComponent;

export async function kitStatus(key: string, fetchImpl: typeof fetch = fetch): Promise<KitStatus> {
  const r = await fetchImpl(`/api/extras/status?key=${q(key)}`, { cache: 'no-store' } as RequestInit);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as KitStatus;
}

export async function kitStartFetch(key: string, url: string, fetchImpl: typeof fetch = fetch): Promise<KitStatus> {
  const r = await fetchImpl(`/api/extras/fetch?key=${q(key)}&url=${q(url)}`, { method: 'POST' });
  let body: any = null;
  try {
    body = await r.json();
  } catch {}
  if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
  return body as KitStatus;
}

export async function kitFile(key: string, fetchImpl: typeof fetch = fetch): Promise<Uint8Array> {
  const r = await fetchImpl(`/api/extras/file?key=${q(key)}`, { cache: 'no-store' } as RequestInit);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

export async function kitForget(key: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await fetchImpl(`/api/extras/file?key=${q(key)}`, { method: 'DELETE' });
}

// ---------- раскладка / layout ----------

const splitPath = (p: string) => p.split('/').filter(Boolean);

export interface ExtraFileMap {
  // Какие пути появятся в папке назначения (для проверки «уже есть»).
  // Paths that will appear in the destination folder (for the "already there" check).
  targets: string[][];
  // Запись архива → путь в папке назначения (null — пропустить).
  // An archive entry → path in the destination folder (null: skip).
  map: (name: string) => string[] | null;
}

/** Куда класть записи архива. / Where archive entries go. */
export function planExtraFiles(item: ExtraItem, names: string[]): ExtraFileMap {
  const dl = item.download!;
  const all = names.map((n) => safeZipPath(n)).filter((s): s is string[] => Boolean(s));
  const tops = [...new Set(all.map((s) => s[0]))];
  // Архив репозитория GitHub всегда обёрнут в «repo-HEAD/». / A repo archive is wrapped in "repo-HEAD/".
  const strip = dl.archive === 'repo' && tops.length === 1 && all.some((s) => s.length > 1) ? 1 : 0;
  const cut = all.map((s) => s.slice(strip)).filter((s) => s.length > 0);
  const rules = dl.copy.map((c) => {
    const from = splitPath(c.from);
    const to = splitPath(c.to);
    const matched = cut.filter((s) => from.every((seg, i) => s[i] === seg)).map((s) => s.slice(from.length));
    const toBase = to[to.length - 1] || '';
    const unwrap =
      Boolean(c.unwrap) &&
      matched.length > 0 &&
      matched.every((r) => r.length > 0 && r[0].toLowerCase() === toBase.toLowerCase()) &&
      matched.some((r) => r.length > 1);
    return { from, to, unwrap };
  });
  return {
    targets: rules.map((r) => r.to),
    map: (name: string) => {
      const raw = safeZipPath(name);
      if (!raw) return null;
      const s = raw.slice(strip);
      if (s.length === 0) return null;
      for (const r of rules) {
        if (!r.from.every((seg, i) => s[i] === seg)) continue;
        let rest = s.slice(r.from.length);
        if (r.unwrap) rest = rest.slice(1);
        if (rest.length === 0 && r.from.length === 0) return null;
        return [...r.to, ...rest];
      }
      return null;
    },
  };
}

async function findChild(dir: any, name: string): Promise<any | null> {
  for await (const e of dir.values()) if (String(e.name).toLowerCase() === name.toLowerCase()) return e;
  return null;
}

/** Папка по пути от корня без учёта регистра, недостающие создаются. / Case-insensitive folder, created as needed. */
export async function ensureDirCI(root: any, segs: string[]): Promise<any> {
  let cur = root;
  for (const s of segs) {
    const found = await findChild(cur, s);
    if (found && found.kind === 'directory') cur = found;
    else if (found) throw new Error(`not a folder: ${s}`);
    else cur = await cur.getDirectoryHandle(s, { create: true });
  }
  return cur;
}

async function existsCI(root: any, segs: string[]): Promise<boolean> {
  let cur = root;
  for (let i = 0; i < segs.length; i++) {
    const found = await findChild(cur, segs[i]);
    if (!found) return false;
    if (i === segs.length - 1) return true;
    if (found.kind !== 'directory') return false;
    cur = found;
  }
  return true;
}

async function writeFile(dir: any, name: string, data: Uint8Array) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data as unknown as BufferSource);
  await w.close();
}

export interface KitInstallResult {
  status: 'installed' | 'exists';
  // Путь на карте для журнала. / Card path for the log.
  where: string;
  files: number;
}

/** Раскладывает скачанный инструмент на карте. / Lays out a downloaded tool on the card. */
export async function installExtraBytes(
  root: any,
  item: ExtraItem,
  firmware: SdRepairFirmwareId,
  platform: string | undefined,
  bytes: Uint8Array,
): Promise<KitInstallResult> {
  const dl = item.download;
  const dest = extraDestFor(item, firmware, platform);
  if (!dl || dest === null) throw new Error(`not downloadable for ${firmware}: ${item.id}`);
  const base = splitPath(dest);
  const where = dest || '/';
  if (dl.archive === 'file') {
    const to = splitPath(dl.copy[0].to);
    if (await existsCI(root, [...base, ...to])) return { status: 'exists', where, files: 0 };
    const dir = await ensureDirCI(root, [...base, ...to.slice(0, -1)]);
    await writeFile(dir, to[to.length - 1], bytes);
    for (const m of dl.mkdirs || []) await ensureDirCI(root, splitPath(m));
    return { status: 'installed', where, files: 1 };
  }
  const plan = planExtraFiles(item, listZipNames(bytes));
  for (const tgt of plan.targets) if (await existsCI(root, [...base, ...tgt])) return { status: 'exists', where, files: 0 };
  const baseDir = await ensureDirCI(root, base);
  const cache = new Map<string, any>([['', baseDir]]);
  const ensure = async (segs: string[]) => {
    let key = '';
    let cur = baseDir;
    for (const s of segs) {
      key = key ? `${key}/${s}` : s;
      let next = cache.get(key);
      if (!next) {
        next = await cur.getDirectoryHandle(s, { create: true });
        cache.set(key, next);
      }
      cur = next;
    }
    return cur;
  };
  let files = 0;
  await forEachZipEntry(bytes, async (e) => {
    const segs = plan.map(e.name);
    if (!segs) return;
    if (e.isDirectory) {
      await ensure(segs);
      return;
    }
    const dir = await ensure(segs.slice(0, -1));
    await writeFile(dir, segs[segs.length - 1], e.data);
    files++;
  });
  if (files === 0) throw new Error(`nothing to copy from the archive: ${item.id}`);
  for (const m of dl.mkdirs || []) await ensureDirCI(root, splitPath(m));
  return { status: 'installed', where, files };
}

/** Ставит тему из набора в папку тем прошивки. / Installs a kit theme into the firmware themes folder. */
export async function installKitTheme(root: any, firmware: SdRepairFirmwareId, theme: KitTheme, bytes: Uint8Array): Promise<KitInstallResult> {
  const dir = getSdFirmwareProfile(firmware).themes?.dir;
  if (!dir) throw new Error(`no themes folder for ${firmware}`);
  const themesDir = await ensureDirCI(root, splitPath(dir));
  try {
    const r = await installThemeBytes(themesDir, bytes, theme);
    return { status: 'installed', where: `${dir}/${r.folder}`, files: r.files };
  } catch (e) {
    if (e instanceof ThemeExistsError) return { status: 'exists', where: `${dir}/${e.folder}`, files: 0 };
    throw e;
  }
}

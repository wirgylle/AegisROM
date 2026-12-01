// Мастер первоначальной настройки: что переносится вместе с ромами из своей папки.
//   • медиа рома (images/, marquees/, videos/, Skraper media/*, gamelist.xml) → папка медиа назначения
//     (в «Единой папке» это media/<путь консоли>), имена как у скраппера: <имя>-image.png и т. д.;
//   • папки BIOS и известные BIOS-файлы → bios/, папки тем → themes/, эмуляторов → emuls/;
//   • то же самое (размер и содержимое) не копируется, отличающееся — по выбору: заменить, не трогать, копия;
//   • повторный запуск: файл с тем же именем и размером уже на месте — не копируем заново.
// Setup wizard: what travels with the ROMs from the user's own folder (see above). A re-run skips
// files already in place with the same name and size.

import { isBiosDirName, isKnownBiosFile } from './biosFilter.ts';
import { lookupLocalMedia, readLocalMedia, type LocalConsoleIndex } from './localMediaIndex.ts';
import type { MediaSlot } from './scrapePlan';
import { uniqueSiblingName } from './bufferConflicts.ts';

// Папки, где служебное не ищем: медиа и карантин. / Folders not searched: media and quarantine.
const SKIP_DIRS = /^(images|videos|marquees|media|downloaded_media|_duplicates_1g1r|_baddumps_junk)$/i;

const extOf = (name: string) => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i).toLowerCase();
};

/** Куда кладётся файл слота: папка и имя, как пишет скраппер. / Where a slot file goes, as the scraper names it. */
export function mediaTargetFor(slot: MediaSlot, stem: string, srcName: string): { folder: string; name: string } {
  const ext = extOf(srcName) || (slot === 'video' ? '.mp4' : '.png');
  switch (slot) {
    case 'image':
      return { folder: 'images', name: `${stem}-image${ext}` };
    case 'thumb':
      return { folder: 'images', name: `${stem}-thumb${ext}` };
    case 'marquee':
      return { folder: 'marquees', name: `${stem}-marquee${ext}` };
    default:
      return { folder: 'videos', name: `${stem}-video${ext}` };
  }
}

/** Файл с таким именем и размером уже есть. / A file with this name and size is already there. */
export async function fileAlreadyPlaced(dir: any, name: string, size: number): Promise<boolean> {
  if (!dir || !name || !(size > 0)) return false;
  try {
    const f = await (await dir.getFileHandle(name)).getFile();
    return f.size === size;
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
  policy: ExistingFilePolicy = 'keep_old'
): Promise<CarryMediaResult> {
  const out: CarryMediaResult = { copied: 0, skipped: 0 };
  if (!idx || !destHome || !newStem) return out;
  const slots = lookupLocalMedia(idx, romStem, title, norm);
  if (!slots) return out;
  for (const slot of ['image', 'thumb', 'marquee', 'video'] as MediaSlot[]) {
    const entry = slots[slot];
    if (!entry) continue;
    try {
      const target = mediaTargetFor(slot, newStem, entry.handle.name);
      const dir = await destHome.getDirectoryHandle(target.folder, { create: true });
      const src = await entry.handle.getFile();
      // Уже скопировано в прошлый запуск. / Already copied by an earlier run.
      if (typeof src.size === 'number' && (await fileAlreadyPlaced(dir, target.name, src.size))) {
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
const MAX_COMPARE_BYTES = 32 * 1024 * 1024;

async function subDir(root: any, segs: string[], create: boolean): Promise<any | null> {
  let d = root;
  try {
    for (const s of segs) d = await d.getDirectoryHandle(s, create ? { create: true } : undefined);
    return d;
  } catch {
    return null;
  }
}

async function sameBytes(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  if (a.size > MAX_COMPARE_BYTES) return true;
  const [x, y] = [new Uint8Array(await a.arrayBuffer()), new Uint8Array(await b.arrayBuffer())];
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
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
      const f = await fileHandle.getFile();
      let state: ServicePlanItem['state'] = 'new';
      const dir = await subDir(dest, segs, false);
      if (dir) {
        try {
          const existing = await (await dir.getFileHandle(fileHandle.name)).getFile();
          state = (await sameBytes(f, existing)) ? 'same' : 'differ';
        } catch {}
      }
      plan.push({ kind, file: fileHandle, segs, name: fileHandle.name, size: f.size, state });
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
        try {
          const f = await e.getFile();
          if (isKnownBiosFile(e.name, f.size)) await add('bios', e, []);
        } catch {}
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
      await writeBytes(dir, name, await it.file.getFile());
      if (it.state === 'new') r.copied++;
      else if (policy === 'replace') r.replaced++;
      else r.keptBoth++;
    } catch {}
  }
  return out;
}

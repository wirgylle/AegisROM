// ЯДРО ПУТЕЙ: медиа едет за ромом при переименовании и переносе (переименование, сортировка,
// 1G1R, хаки в hackroms/, перенос рома, XML-переименование).
// Откуда: все места, где медиа рома может лежать (mediaSearchDirsFor: зеркало в media/ и старое место
// рядом с ромом, включая media/<вид> Skraper). Куда: только mediaWriteDirFor папки назначения,
// то есть по схеме базы. Раньше переезжали лишь images/marquees/videos с фиксированными суффиксами и
// только из одного места: карты, мануалы, box2dfront Skraper и медиа рядом с ромом оставались со
// старым именем.
//
// PATH CORE: media follows a ROM on rename and move. From: every place a ROM's media may sit
// (mediaSearchDirsFor). To: only mediaWriteDirFor of the destination, i.e. the library layout.

import { mediaSearchDirsFor, mediaWriteDirFor } from './storage.ts';
import { copyFileHandle } from '../utils/diskFile.ts';
import { GAME_MEDIA_DIR_KIND, LAYOUT_MEDIA_DIRS, GAME_MEDIA_CONTAINERS } from '../utils/gameMediaKinds.ts';

const isKindDir = (name: string) => {
  const low = name.toLowerCase();
  return LAYOUT_MEDIA_DIRS.has(low) || Boolean(GAME_MEDIA_DIR_KIND[low]);
};
// Суффиксы медиа после имени рома (раскладка проекта, ES, Skraper). Только они: «Contra-II.png» —
// не медиа рома «Contra». / Media suffixes after the ROM name; nothing else counts.
const SUFFIX = '(?:[-_](?:image|thumb|marquee|screenmarquee|video|snapvideo|title|titlescreen|mix|fanart|map\\d*|cartridge|support|supporttexture|steamgrid|box3d|boxback|box2d|boxart|cover|bezel|tips|manual|wheel|logo|snap|screenshot))?';
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Новое имя файла медиа рома или null (чужой файл). / The renamed media file name, or null. */
export function carriedMediaName(fileName: string, oldStem: string, newStem: string): string | null {
  if (!oldStem || !newStem) return null;
  const m = fileName.match(new RegExp(`^${escRe(oldStem)}(${SUFFIX}\\.[A-Za-z0-9]+)$`, 'i'));
  return m ? `${newStem}${m[1]}` : null;
}

const isContainer = (name: string) => GAME_MEDIA_CONTAINERS.includes(name.toLowerCase());

async function same(a: any, b: any): Promise<boolean> {
  if (a === b) return true;
  try {
    return typeof a?.isSameEntry === 'function' ? Boolean(await a.isSameEntry(b)) : false;
  } catch {
    return false;
  }
}

/** Папки видов в dir: прямо в нём и в media/* внутри. / Kind folders in dir: direct and under media/*. */
async function kindDirs(dir: any): Promise<Array<{ handle: any; rel: string[] }>> {
  const out: Array<{ handle: any; rel: string[] }> = [];
  try {
    for await (const e of dir.values()) {
      if (e.kind !== 'directory') continue;
      if (isKindDir(e.name)) out.push({ handle: e, rel: [e.name] });
      else if (isContainer(e.name)) {
        for await (const s of e.values()) {
          if (s.kind === 'directory' && isKindDir(s.name)) out.push({ handle: s, rel: [e.name, s.name] });
        }
      }
    }
  } catch {}
  return out;
}

async function moveFile(src: any, name: string, dest: any, newName: string): Promise<boolean> {
  try {
    const fh = await src.getFileHandle(name);
    if (typeof fh?.move === 'function') {
      try {
        if (await same(src, dest)) await fh.move(newName);
        else await fh.move(dest, newName);
        return true;
      } catch {}
    }
    await copyFileHandle(fh, dest, newName);
    if (!(await same(src, dest)) || name.toLowerCase() !== newName.toLowerCase()) {
      try {
        await src.removeEntry(name);
      } catch {}
    }
    return true;
  } catch {
    return false;
  }
}

export interface CarryResult {
  moved: number;
  /** Медиа осталось на месте: папке назначения некуда писать (вне базы). / Left: nowhere to write. */
  left: number;
}

/**
 * Переносит и переименовывает медиа рома oldStem из srcRomDir к destRomDir/newStem.
 * Moves and renames a ROM's media from srcRomDir/oldStem to destRomDir/newStem.
 */
export async function carryMediaWithRom(
  srcRomDir: any,
  destRomDir: any,
  oldStems: string | readonly string[],
  newStem: string
): Promise<CarryResult> {
  const res: CarryResult = { moved: 0, left: 0 };
  if (!srcRomDir || !destRomDir || !newStem) return res;
  const stems = (Array.isArray(oldStems) ? oldStems : [oldStems]).filter(Boolean) as string[];
  if (!stems.length) return res;
  const destHome = await mediaWriteDirFor(destRomDir);
  const sources = await mediaSearchDirsFor(srcRomDir);
  for (const src of sources) {
    // Старое место рядом с ромом при отдельной папке медиа: media/<вид> Skraper → <вид> в цели.
    // The old place next to the ROM when media has its own folder: Skraper media/<kind> → <kind>.
    const legacy = (await same(src, srcRomDir)) && destHome && !(await same(destHome, destRomDir));
    for (const kd of await kindDirs(src)) {
      const pairs: Array<[string, string]> = [];
      try {
        for await (const f of kd.handle.values()) {
          if (f.kind !== 'file') continue;
          for (const st of stems) {
            const next = carriedMediaName(f.name, st, newStem);
            if (next) {
              pairs.push([f.name, next]);
              break;
            }
          }
        }
      } catch {
        continue;
      }
      if (!pairs.length) continue;
      if (!destHome) {
        res.left += pairs.length;
        continue;
      }
      let dest = destHome;
      try {
        const rel = legacy && isContainer(kd.rel[0]) ? kd.rel.slice(1) : kd.rel;
        for (const seg of rel) dest = await dest.getDirectoryHandle(seg, { create: true });
      } catch {
        res.left += pairs.length;
        continue;
      }
      if ((await same(dest, kd.handle)) && pairs.every(([a, b]) => a === b)) continue;
      for (const [from, to] of pairs) {
        if ((await same(dest, kd.handle)) && from === to) continue;
        let exists = false;
        if (!(await same(dest, kd.handle)) || from.toLowerCase() !== to.toLowerCase()) {
          try {
            await dest.getFileHandle(to);
            exists = true;
          } catch {}
        }
        // В цели уже есть файл с этим именем: не затираем, оставляем исходный. / Never overwrite.
        if (exists) {
          res.left++;
          continue;
        }
        if (await moveFile(kd.handle, from, dest, to)) res.moved++;
      }
    }
  }
  return res;
}

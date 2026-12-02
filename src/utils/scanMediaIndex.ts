// Индекс медиа скана с учётом иерархии папок.
// Раньше скан складывал все картинки в одну общую карту «имя → файл», и первая найденная
// картинка с таким именем побеждала, из какой бы консоли она ни была. Теперь у каждой картинки
// запоминается «область» — папки её пути без служебных (media, images, box2dfront…). Ром берёт
// картинку из той области, которая больше всего совпадает с папками его пути:
//   nes/Metroid.nes            → nes/images/Metroid-image.png, а не gba/images/Metroid-image.png
//   roms/16bit/snes/x.sfc      → media/16bit/snes/images/x-image.png (единая папка)
//   ROMs/snes/x.sfc            → downloaded_media/snes/covers/x.png (ES-DE)
//   snes/A-M/x.sfc             → snes/A-M/images/x-image.png или snes/media/box2dfront/x.png
// Плоская папка (всё в одной папке) даёт пустую область у всех, тогда решает только имя.
//
// Scan media index that respects the folder hierarchy.
// The scan used to put every image into one shared "name → file" map, so the first image with
// that name won, whatever console it came from. Now each image keeps a "scope": the folders of
// its path minus service folders (media, images, box2dfront…). A ROM takes the image from the
// scope that best matches its own folders. A flat folder gives every file an empty scope, so
// only the name decides.
//
// Модуль без импортов из App, чтобы тесты шли через `node --test`.
// No App imports, so tests run with `node --test`.

import { MediaKindIndex, type MediaKind } from './mediaKinds.ts';
import { MEDIA_CONTAINER_DIRS, NON_COVER_DIRS, MANUAL_DIRS } from './skraperMedia.ts';

// Папки, которые описывают вид медиа или контейнер, а не консоль и не подпапку игр.
// Folders that name a media kind or a container rather than a console or a games subfolder.
const SERVICE_DIRS = new Set<string>([
  ...MEDIA_CONTAINER_DIRS,
  ...NON_COVER_DIRS,
  ...MANUAL_DIRS,
  'roms',
  // Обёртка «Organized» схемы каталогов. / The "Organized" catalog wrapper.
  'organized',
  'images',
  'image',
  'videos',
  'video',
  'snapvideos',
  'video-snaps',
  'marquees',
  'marquee',
  'wheel',
  'wheels',
  'wheelhd',
  'wheel-hd',
  'wheelcarbon',
  'wheel-carbon',
  'wheelsteel',
  'wheel-steel',
  'logos',
  'named_logos',
  'banners',
  'snap',
  'snaps',
  'named_snaps',
  'screenshot',
  'screenshots',
  'screenshottitle',
  'screenshot-title',
  'ss',
  'sstitle',
  'titles',
  'titlescreen',
  'titlescreens',
  'titleshots',
  'named_titles',
  'snapshots',
  'boxart',
  'boxarts',
  'named_boxarts',
  'covers',
  'cover',
  'box',
  'boxes',
  'box2d',
  'box2dfront',
  'box-2d',
  'box_2d',
  'box2d-front',
  'boxfront',
  'box3d',
  'box-3d',
  'mix',
  'miximage',
  'miximages',
  'thumbnails',
  'thumbs',
  'downloaded_images',
  'download_images',
  '3dboxes',
  'backcovers',
  'physicalmedia',
  'fanart',
]);

/** Служебная ли папка (вид медиа, контейнер, roms). / Is a folder a service one (kind, container, roms). */
export function isMediaServiceDir(name: string): boolean {
  return SERVICE_DIRS.has(String(name || '').toLowerCase());
}

/**
 * Область файла: папки пути в нижнем регистре без служебных. Путь — от папки скана (или от media/
 * единой папки), с именем файла в конце.
 * A file's scope: lower-case path folders without service ones. The path is from the scan folder
 * (or from the single-folder media/), file name last.
 */
export function mediaScopeOf(relPath: string): string[] {
  const parts = String(relPath || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean);
  parts.pop();
  return parts.map((p) => p.toLowerCase()).filter((p) => !SERVICE_DIRS.has(p));
}

/**
 * Насколько область картинки подходит рому. Совпавшие папки дают +2, лишние папки картинки
 * (чужая консоль или подпапка) −1. Ничего общего при непустых областях — нет совпадения (null).
 * How well an image scope fits a ROM. Matching folders add 2, extra image folders (another console
 * or subfolder) subtract 1. Nothing in common while both scopes are non-empty: no match (null).
 */
export function scopeScore(romScope: string[], mediaScope: string[]): number | null {
  if (mediaScope.length === 0) return 0;
  const rom = new Set(romScope);
  let hit = 0;
  let extra = 0;
  for (const s of mediaScope) {
    if (rom.has(s)) hit++;
    else extra++;
  }
  if (hit === 0 && romScope.length > 0) return null;
  return hit * 2 - extra;
}

interface Entry<F> {
  file: F;
  fileName: string;
  dirName?: string;
  scope: string[];
  scopeKey: string;
  isVideo: boolean;
}

export interface ScanMediaMatch<F> {
  /** Картинки по видам. / Images by kind. */
  kinds: Partial<Record<MediaKind, F>>;
  /** Первая подходящая картинка (старое поведение, если видов нет). / The first fitting image. */
  image?: F;
  video?: F;
}

export class ScanMediaIndex<F> {
  private byKey = new Map<string, Entry<F>[]>();
  private images = 0;
  private videos = 0;

  /**
   * Регистрирует файл под ключами имени. relPath — путь файла от папки скана или от media/.
   * Registers a file under its name keys. relPath is the file path from the scan folder or media/.
   */
  add(keys: Iterable<string>, fileName: string, dirName: string | undefined, relPath: string, file: F, isVideo: boolean): void {
    const scope = mediaScopeOf(relPath);
    const entry: Entry<F> = { file, fileName, dirName, scope, scopeKey: scope.join('/'), isVideo };
    let added = false;
    for (const raw of keys) {
      const k = String(raw || '').toLowerCase();
      if (!k) continue;
      let list = this.byKey.get(k);
      if (!list) this.byKey.set(k, (list = []));
      if (!list.includes(entry)) {
        list.push(entry);
        added = true;
      }
    }
    if (added) {
      if (isVideo) this.videos++;
      else this.images++;
    }
  }

  get imageCount(): number {
    return this.images;
  }

  get videoCount(): number {
    return this.videos;
  }

  get size(): number {
    return this.byKey.size;
  }

  /**
   * Медиа рома: ключи по порядку важности, romRelPath — путь рома от папки скана.
   * Берутся только файлы из лучшей по совпадению области.
   * A ROM's media: keys in priority order, romRelPath is the ROM path from the scan folder.
   * Only files from the best-matching scope are used.
   */
  async lookup(
    keys: Iterable<string>,
    romRelPath: string,
    readSize?: (file: F) => Promise<{ w: number; h: number } | null>
  ): Promise<ScanMediaMatch<F>> {
    const romScope = mediaScopeOf(romRelPath);
    const keyList = Array.from(keys, (k) => String(k || '').toLowerCase()).filter(Boolean);
    // Лучшая область: по наибольшему баллу среди всех кандидатов. / The best scope by top score.
    let best = -Infinity;
    const scored: Array<{ key: string; e: Entry<F>; score: number }> = [];
    for (const key of keyList) {
      for (const e of this.byKey.get(key) || []) {
        const s = scopeScore(romScope, e.scope);
        if (s === null) continue;
        scored.push({ key, e, score: s });
        if (s > best) best = s;
      }
    }
    const out: ScanMediaMatch<F> = { kinds: {} };
    if (!scored.length) return out;
    const picked = scored.filter((x) => x.score === best);
    const kindIdx = new MediaKindIndex<F>();
    for (const { key, e } of picked) {
      if (e.isVideo) {
        if (!out.video) out.video = e.file;
        continue;
      }
      if (!out.image) out.image = e.file;
      kindIdx.addFile([key], e.fileName, e.dirName, e.file);
    }
    if (kindIdx.size > 0) out.kinds = await kindIdx.lookup(keyList, readSize);
    return out;
  }
}

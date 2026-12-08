// ЯДРО ПУТЕЙ: куда класть медиа и доп. файлы, которые взяты из папки-источника.
// Правило (Valentin, 2026-12-08): файлы ищутся только там, куда указал пользователь, а кладутся
// по выбранной схеме в месте базы. Единая папка: <корень>/media/<путь консоли от roms/>/<вид>/…
// (H:\AegisROM\media\3_Portable (…)\gba\images). Отдельные папки: <консоль>/media библиотеки
// (D:\Roms\psx\media). Схемы прошивок — только в выгрузке сборки. Источник вне базы в базу не превращается: медиа из
// старой папки F:\BDRoms\psx уезжает в базу, а не раскладывается на месте.
//
// PATH CORE: where media and extra files taken from a source folder go. Rule: files are looked up
// only where the user pointed, and placed by the chosen layout at the library location. Single
// folder: <root>/media/<console path under roms/>/<kind>/… Separate folders: <console>/media of the
// library. Firmware layouts live only in the build export. A source outside the library is never tidied in place.
//
// Модуль без React и без App: App регистрирует, где корень ромов и как найти папку консоли.
// No React and no App here: App registers the ROM root and how to find a console folder.

import { mediaWriteDirFor } from './storage.ts';

export interface LibraryResolvers {
  /** Корень ромов базы (roms/ единой папки или папка библиотеки), null — базы нет. / The library ROM root. */
  romsRoot: () => any | null;
  /** Папка консоли в базе по схеме catalogMode. / The library console folder by the catalogMode layout. */
  consoleDir: (code: string, create: boolean) => Promise<any | null>;
  /** Консоль по имени папки (без регистра), null — не консоль. / Console by folder name. */
  consoleOfDirName: (name: string) => string | null;
}

let resolvers: LibraryResolvers | null = null;

/** App вызывает при запуске и при смене папок. / App calls this on start and when folders change. */
export function setLibraryResolvers(r: LibraryResolvers | null): void {
  resolvers = r;
}

export function getLibraryResolvers(): LibraryResolvers | null {
  return resolvers;
}

async function under(parent: any, child: any): Promise<string[] | null> {
  if (!parent || !child) return null;
  try {
    if (typeof parent.isSameEntry === 'function' && (await parent.isSameEntry(child))) return [];
  } catch {}
  try {
    return typeof parent.resolve === 'function' ? await parent.resolve(child) : null;
  } catch {
    return null;
  }
}

// Подпапки внутри папки консоли, которые сохраняются в цели. / Subfolders kept under the console.
const KEEP_SUB_RE = /^hackroms$/i;

/**
 * Консоль по пути (с конца): «F:/BDRoms/psx/media» → psx. / Console from a path, last part first.
 */
export function consoleFromPathParts(parts: readonly string[], consoleOfDirName: (name: string) => string | null): string | null {
  for (let i = parts.length - 1; i >= 0; i--) {
    const low = String(parts[i] || '').trim().toLowerCase();
    if (!low) continue;
    const hit = consoleOfDirName(low);
    if (hit) return hit;
  }
  return null;
}

export interface SourceTarget {
  /** Куда писать раскладку (папка с images/, videos/…). / Where the layout is written. */
  targetDir: any;
  /** Папка ромов базы для сверки имён. / The library ROM folder used to match names. */
  romDir: any;
}

export type SourceMiss = 'outside' | 'no-console' | 'no-library';

/**
 * Цель для медиа из папки-источника. srcRomDir — папка ромов в источнике (может не быть, если
 * в источнике только media/), pathParts — путь источника (полный путь корня + путь внутри).
 * Result: { targetDir, romDir } или причина, почему писать некуда.
 * The target for media taken from a source folder, or why there is nowhere to write.
 */
export async function mediaTargetForSource(
  srcRomDir: any | null,
  pathParts: readonly string[]
): Promise<SourceTarget | { miss: SourceMiss }> {
  const r = resolvers;
  const root = r?.romsRoot() || null;
  // Папка источника внутри базы: пишем по схеме для неё самой. / A source inside the library.
  if (srcRomDir && (!root || (await under(root, srcRomDir)) !== null)) {
    const t = await mediaWriteDirFor(srcRomDir);
    return t ? { targetDir: t, romDir: srcRomDir } : { miss: 'outside' };
  }
  if (!r || !root) return { miss: 'no-library' };
  const code = consoleFromPathParts(pathParts, r.consoleOfDirName);
  if (!code) return { miss: 'no-console' };
  let consoleDir = await r.consoleDir(code, true).catch(() => null);
  if (!consoleDir) return { miss: 'no-library' };
  const last = String(pathParts[pathParts.length - 1] || '');
  if (KEEP_SUB_RE.test(last)) {
    try {
      consoleDir = await consoleDir.getDirectoryHandle(last.toLowerCase(), { create: true });
    } catch {}
  }
  const t = await mediaWriteDirFor(consoleDir);
  return t ? { targetDir: t, romDir: consoleDir } : { miss: 'outside' };
}

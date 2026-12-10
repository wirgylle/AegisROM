// Корень раздела устройства при выгрузке сборки.
//
// RU: Профиль R36S (ArkOS/dArkOS) пишет ромы в EASYROMS/<консоль>: папка EASYROMS — это сам раздел
// флешки. Если пользователь выбирает корень этого раздела (диск E:, на нём уже psx, bios, tools),
// раньше получалось E:\EASYROMS\psx, которую консоль не видит, а старые ромы лежали в E:\psx.
// Здесь: если выбранная папка и есть раздел, путь «EASYROMS/…» ведёт в неё саму (обёртка над
// папкой), а если это обычная папка на ПК, EASYROMS создаётся внутри, как раньше. BIOS и порты
// идут в тот же раздел, что и ромы.
//
// EN: The R36S (ArkOS/dArkOS) profile writes ROMs into EASYROMS/<console>: the EASYROMS folder is
// the card partition itself. When the user picks that partition's root (drive E: that already has
// psx, bios, tools), the export used to create E:\EASYROMS\psx, which the console does not see, while
// the old ROMs stayed in E:\psx. Here: when the picked folder is the partition, an "EASYROMS/…" path
// leads into the folder itself (a wrapper around it); for a plain PC folder EASYROMS is created
// inside as before. BIOS and ports go to the same partition as the ROMs.

import { SD_FIRMWARE_PROFILES } from './sdLayout.ts';

/** Первый сегмент путей сборки, который означает сам раздел устройства. / The first build path segment that stands for the device partition. */
export function deviceRootSegment(profileId: string | undefined): string {
  return profileId === 'r36s_arkos' ? 'EASYROMS' : '';
}

// Папки верхнего уровня раздела EASYROMS (ArkOS и dArkOS). / Top-level folders of the EASYROMS partition (ArkOS and dArkOS).
let knownDirs: Set<string> | null = null;
export function easyRomsKnownDirs(): Set<string> {
  if (knownDirs) return knownDirs;
  const out = new Set<string>();
  for (const id of ['r36s_arkos', 'r36s_darkos', 'r36s_arkos4clone'] as const) {
    for (const it of SD_FIRMWARE_PROFILES[id].items) {
      if (it.isFile) continue;
      const top = it.path.split('/').filter(Boolean)[0];
      if (top) out.add(top.toLowerCase());
    }
  }
  knownDirs = out;
  return out;
}

const ALIAS_MARK = '__aegisDeviceRootSegment';

/** Обёртка уже применена. / The wrapper is already applied. */
export function isDeviceRootAlias(dir: any): boolean {
  return Boolean(dir && typeof dir === 'object' && dir[ALIAS_MARK]);
}

/**
 * Папка, в которой getDirectoryHandle(segment) возвращает её саму; остальное как у исходной.
 * A folder whose getDirectoryHandle(segment) returns itself; everything else as the original.
 */
export function aliasDeviceRoot<T extends object>(root: T, segment: string): T {
  const want = segment.toLowerCase();
  const proxy: T = new Proxy(root, {
    get(target: any, prop) {
      if (prop === ALIAS_MARK) return segment;
      if (prop === 'getDirectoryHandle') {
        return (name: string, opts?: any) =>
          String(name).toLowerCase() === want ? Promise.resolve(proxy) : target.getDirectoryHandle(name, opts);
      }
      const v = Reflect.get(target, prop, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  return proxy;
}

export interface DeviceRootProbe {
  /** Выбранная папка — сам раздел устройства. / The picked folder is the device partition. */
  isPartition: boolean;
  /** Имя вложенной папки раздела, если она есть (след прошлых выгрузок). / Name of a nested partition folder if present. */
  nestedName: string | null;
  /** Сколько известных папок раздела найдено. / How many known partition folders were found. */
  knownCount: number;
}

/**
 * Смотрит верхний уровень выбранной папки: раздел ли это устройства.
 * Looks at the top level of the picked folder: is it the device partition.
 */
export async function probeDeviceRoot(root: any, segment: string): Promise<DeviceRootProbe> {
  const res: DeviceRootProbe = { isPartition: false, nestedName: null, knownCount: 0 };
  if (!root || !segment) return res;
  const want = segment.toLowerCase();
  const known = easyRomsKnownDirs();
  try {
    for await (const e of root.values()) {
      if (e.kind !== 'directory') continue;
      const n = String(e.name).toLowerCase();
      if (n === want) res.nestedName = String(e.name);
      else if (known.has(n)) res.knownCount++;
    }
  } catch {}
  const nameMatches = String(root.name || '').toLowerCase() === want;
  // Две известные папки (psx, bios, tools…) — это уже раздел, а не пустая папка на ПК.
  // Two known folders (psx, bios, tools…) mean the partition itself, not an empty PC folder.
  res.isPartition = nameMatches || res.knownCount >= 2;
  return res;
}

export interface BuildRoot {
  /** Папка для путей сборки (с обёрткой, если выбран сам раздел). / Folder for build paths (wrapped when the partition itself was picked). */
  root: any;
  /** Выбран сам раздел устройства. / The device partition itself was picked. */
  isPartition: boolean;
  /** Сегмент раздела в путях сборки ('' — нет). / The partition segment in build paths ('' when none). */
  segment: string;
  /** Вложенная папка раздела, которую новая выгрузка не трогает. / A nested partition folder the new export leaves alone. */
  strayNested: string | null;
}

/**
 * Готовит выбранную папку к выгрузке сборки.
 * keepNested: обновление уже записанной сборки, чьи ромы лежат во вложенной папке раздела.
 * Prepares the picked folder for a build export.
 * keepNested: updating a written build whose ROMs sit in a nested partition folder.
 */
export async function openBuildRoot(root: any, profileId: string, opts: { keepNested?: boolean } = {}): Promise<BuildRoot> {
  const segment = deviceRootSegment(profileId);
  if (!segment || !root || isDeviceRootAlias(root)) {
    return { root, isPartition: isDeviceRootAlias(root), segment, strayNested: null };
  }
  const probe = await probeDeviceRoot(root, segment);
  if (!probe.isPartition || (opts.keepNested && probe.nestedName)) {
    return { root, isPartition: false, segment, strayNested: null };
  }
  return { root: aliasDeviceRoot(root, segment), isPartition: true, segment, strayNested: probe.nestedName };
}

/**
 * Папка раздела устройства внутри корня сборки (для BIOS и портов): сам корень, если выбран раздел.
 * The device partition folder inside the build root (for BIOS and ports): the root itself when the partition was picked.
 */
export async function devicePartitionDir(buildRoot: BuildRoot): Promise<any> {
  if (!buildRoot.segment) return buildRoot.root;
  return buildRoot.root.getDirectoryHandle(buildRoot.segment, { create: true });
}

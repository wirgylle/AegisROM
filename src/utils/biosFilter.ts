// Файлы BIOS — не игры: сканер пропускает папки BIOS и узнаёт BIOS-файлы по базе libretro.
// BIOS files are not games: the scanner skips BIOS folders and recognises BIOS files via the libretro database.
import { LIBRETRO_BIOS_ROWS, LIBRETRO_BIOS_SYSTEMS } from '../data/bios/libretroSystemDat.ts';

/**
 * Папка BIOS: «bios», «BIOS», «_bios», «bioses», «PSX BIOS», «bios (ps1)», «bios-psx».
 * Слово bios должно стоять отдельно, поэтому «Biosphere» или «Symbiosis» не попадут.
 * A BIOS folder: "bios" as a separate word ("PSX BIOS", "bios (ps1)", "_bios"), not "Biosphere".
 */
const BIOS_DIR_RE = /(^|[\s_\-.()[\]])bios(es)?($|[\s_\-.()[\]])/i;

export function isBiosDirName(name: string): boolean {
  return BIOS_DIR_RE.test(String(name || '').trim());
}

/** Есть ли в пути (кроме имени файла) папка BIOS. / Whether a folder of the path (not the file name) is a BIOS folder. */
export function isInBiosDir(relPath: string): boolean {
  const parts = String(relPath || '').replace(/\\/g, '/').split('/').filter(Boolean);
  parts.pop();
  return parts.some(isBiosDirName);
}

// В System.dat есть и данные игр (Doom, Wolfenstein 3D, ScummVM, Dinothawr): их не трогаем.
// System.dat also lists game data (Doom, Wolfenstein 3D, ScummVM, Dinothawr): those are left alone.
const NOT_BIOS_SYSTEMS = new Set(['Dinothawr', 'Id Software - Doom', 'Wolfenstein 3D', 'ScummVM']);

let byCrcSize: Set<string> | null = null;
let byNameSize: Set<string> | null = null;

function indexes() {
  if (!byCrcSize || !byNameSize) {
    byCrcSize = new Set();
    byNameSize = new Set();
    for (const [sys, path, size, crc32] of LIBRETRO_BIOS_ROWS) {
      if (NOT_BIOS_SYSTEMS.has(LIBRETRO_BIOS_SYSTEMS[sys])) continue;
      if (!size) continue;
      if (crc32) byCrcSize.add(`${crc32.toLowerCase()}:${size}`);
      const base = (path.split('/').pop() || path).toLowerCase();
      byNameSize.add(`${base}:${size}`);
    }
  }
  return { byCrcSize, byNameSize };
}

/**
 * Известный BIOS: совпали CRC32 и размер или имя файла и размер.
 * crc32 — CRC всего файла (сканер считает его по первым 16 МБ, BIOS меньше).
 * Known BIOS: CRC32 + size or file name + size match. crc32 is the whole-file CRC.
 */
export function isKnownBiosFile(fileName: string, size: number, crc32?: string): boolean {
  if (!Number.isFinite(size) || size <= 0) return false;
  const { byCrcSize: crc, byNameSize: names } = indexes();
  if (crc32 && crc.has(`${crc32.toLowerCase()}:${size}`)) return true;
  const base = (String(fileName || '').replace(/\\/g, '/').split('/').pop() || '').toLowerCase();
  return Boolean(base) && names.has(`${base}:${size}`);
}

/** Поля записи библиотеки, которых хватает для проверки. / The library row fields the check needs. */
export interface BiosCheckRow {
  oldFile?: string;
  relativePath?: string;
  totalBytes?: number;
  crc32?: string;
  serial?: string;
  portMasterSlug?: string;
  isMultiDisc?: boolean;
}

/**
 * Запись базы, которая на деле файл BIOS: лежит в папке BIOS или узнана по базе хешей.
 * В записи crc32 — CRC без заголовка, serial — CRC всего файла; проверяем оба.
 * A database row that is really a BIOS file: in a BIOS folder or recognised by hash.
 */
export function isBiosRow(row: BiosCheckRow): boolean {
  if (!row || row.portMasterSlug || row.isMultiDisc) return false;
  if (row.relativePath && isInBiosDir(row.relativePath)) return true;
  const size = Number(row.totalBytes);
  if (!Number.isFinite(size) || size <= 0) return false;
  const name = row.relativePath || row.oldFile || '';
  const crcs = [row.serial, row.crc32].filter((c): c is string => typeof c === 'string' && /^[0-9a-f]{8}$/i.test(c));
  if (crcs.some((c) => isKnownBiosFile(name, size, c))) return true;
  return isKnownBiosFile(name, size);
}

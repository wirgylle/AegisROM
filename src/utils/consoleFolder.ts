// Консоль рома по имени папки (скан). Раньше список папок знал не все консоли: ps2, gc, wii, xbox,
// ps3, switch, dreamcast, atari, lynx не распознавались, и образ .iso из папки ps2 записывался как
// PlayStation 1 (запасной вариант по расширению). Теперь папка любой консоли каталога распознаётся
// по коду и по обычным псевдонимам (ps2, PS2, playstation2, «Sony - PlayStation 2»).
//
// Console of a ROM from its folder name (scan). The folder list used to miss ps2, gc, wii, xbox,
// ps3, switch, dreamcast, atari and lynx, so an .iso in a ps2 folder was stored as PlayStation 1
// (the extension fallback). Now every catalog console folder is recognised by its code and the
// usual aliases (ps2, PS2, playstation2, "Sony - PlayStation 2").

/** Имя папки без регистра, пробелов и знаков. / Folder name without case, spaces and punctuation. */
export function normalizeFolderName(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

// Ключ — нормализованное имя папки. / Key: the normalized folder name.
const FOLDER_ALIASES: Record<string, string> = {};
const add = (code: string, ...names: string[]) => {
  for (const n of [code, ...names]) FOLDER_ALIASES[normalizeFolderName(n)] = code;
};
add('fds', 'famicomdisksystem', 'Nintendo - Family Computer Disk System');
add('snes', 'sfc', 'superfamicom', 'supernintendo', 'Nintendo - Super Nintendo Entertainment System');
add('gba', 'game boy advance', 'gameboy advance', 'Nintendo - Game Boy Advance');
add('gbc', 'game boy color', 'gameboy color', 'Nintendo - Game Boy Color');
add('gb', 'game boy', 'gameboy', 'Nintendo - Game Boy');
add('genesis', 'megadrive', 'md', 'Sega - Mega Drive - Genesis');
add('mastersystem', 'sms', 'Sega - Master System - Mark III');
add('gamegear', 'gg', 'Sega - Game Gear');
add('sega32x', '32x', 'Sega - 32X');
add('pcengine', 'pce', 'turbografx', 'turbografx16', 'tg16', 'NEC - PC Engine - TurboGrafx 16');
add('psx', 'ps1', 'playstation', 'playstation1', 'ps', 'Sony - PlayStation');
add('ps2', 'playstation2', 'Sony - PlayStation 2');
add('ps3', 'playstation3', 'Sony - PlayStation 3');
add('psp', 'playstationportable', 'Sony - PlayStation Portable');
add('nds', 'ds', 'nintendods', 'Nintendo - Nintendo DS');
add('n64', 'nintendo64', 'Nintendo - Nintendo 64');
add('dreamcast', 'dc', 'segadreamcast', 'Sega - Dreamcast');
add('gc', 'gamecube', 'ngc', 'nintendogamecube', 'Nintendo - GameCube');
add('wii', 'nintendowii', 'Nintendo - Wii');
add('xbox', 'microsoftxbox', 'Microsoft - Xbox');
add('switch', 'nintendoswitch', 'Nintendo - Switch');
add('atari2600', 'a2600', 'Atari - 2600');
add('atari7800', 'a7800', 'Atari - 7800');
add('lynx', 'atarilynx', 'Atari - Lynx');
add('arcade', 'mame', 'fbneo', 'neogeo', 'cps');
add('ports', 'portmaster');

// Папки NES и Famicom узнаются только для картриджей NES (в них часто лежит что попало).
// NES and Famicom folders count only for NES cartridges.
const NES_EXTS = new Set(['.nes', '.unf', '.zip']);
const NES_FOLDERS: Record<string, string> = { famicom: 'famicom', fc: 'famicom', nes: 'nes', dendy: 'nes' };

/** Консоль по одной папке или null. / Console for one folder name, or null. */
export function consoleOfFolderName(name: string, ext = ''): string | null {
  const key = normalizeFolderName(name);
  if (!key) return null;
  const nes = NES_FOLDERS[key];
  if (nes) return NES_EXTS.has(ext.toLowerCase()) ? nes : null;
  return FOLDER_ALIASES[key] || null;
}

/**
 * Консоль по ближайшей распознанной папке пути (от рома вверх) или null.
 * Console from the nearest recognised folder of the path (from the ROM upwards), or null.
 */
export function consoleFromRomPath(relPath: string, ext: string): string | null {
  const parts = String(relPath || '').replace(/\\/g, '/').split('/');
  for (let i = parts.length - 2; i >= 0; i--) {
    const code = consoleOfFolderName(parts[i], ext);
    if (code) return code;
  }
  return null;
}

// Расширения, по которым консоль не понять: образ диска может быть от PS1, PS2, PSP, GameCube…
// Extensions that do not tell the console: a disc image may be PS1, PS2, PSP, GameCube…
export const AMBIGUOUS_DISC_EXTS = new Set(['.iso', '.bin', '.cue', '.img', '.chd', '.m3u', '.ccd', '.mdf', '.mds', '.toc']);

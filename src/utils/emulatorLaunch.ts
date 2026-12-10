// Нужен ли BIOS выбранному эмулятору для консоли (по справочнику BIOS).
// Whether the chosen emulator needs a BIOS for the console (from the BIOS guide).
import { BIOS_GUIDE, normalizeBiosConsoleKey, type BiosNeed } from '../data/bios/biosGuide.ts';

/** Первое слово имени эмулятора из справочника: «PCSX2», «DuckStation», «LRPS2». / The first word. */
function guideToken(name: string): string {
  return (name.split(/[\s(/]+/)[0] || '').toLowerCase();
}

/**
 * Нужда в BIOS для пары «консоль + эмулятор». Сначала ищем эмулятор в справочнике по имени
 * (DuckStation для PS1 — required, хотя система в целом recommended), иначе — нужда системы.
 * The BIOS need of a console + emulator pair: the guide's emulator entry by name first,
 * otherwise the system's need.
 */
export function biosNeedForLaunch(consoleShort: string, emulatorName: string): BiosNeed {
  const key = normalizeBiosConsoleKey(consoleShort);
  const sys = BIOS_GUIDE.find((s) => s.consoleKeys.includes(key));
  if (!sys) return 'none';
  const emu = (emulatorName || '').toLowerCase();
  const isRa = emu.includes('retroarch');
  for (const e of sys.emulators) {
    const tok = guideToken(e.name);
    if (!tok || tok.length < 3) continue;
    const eIsRa = /retroarch/i.test(e.name);
    if (emu.includes(tok) && eIsRa === isRa) return e.need;
  }
  return sys.need;
}

export type LaunchIssueCode = 'emu_missing' | 'rom_missing' | 'bios_missing' | 'start_failed';

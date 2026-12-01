// Форматы копий рома под устройства (по профилям сборки) и встроенная правка картриджа.
// Device copy formats for a ROM (from the build profiles) and the built-in cartridge fix.

import {
  TARGET_SYSTEM_PROFILES,
  convertCartridgeBinaryBuffer,
  describeFormatConversion,
  type FormatConversionRule,
} from './buildsAndConverterEngine';
import { COPIES_DIR, extOf, stemOf, writeBytes } from './romActions';

export interface CopyTarget {
  /** Расширение копии (.chd, .sfc…). / The copy's extension. */
  ext: string;
  /** Профили сборки, которым нужен этот формат. / Build profiles that want this format. */
  profileIds: string[];
  rule: FormatConversionRule;
  /** Можно сделать отсюда (chdman или встроенная правка картриджа). / Can be made here. */
  makeHere: boolean;
}

/**
 * Форматы, в которые ром переводят профили сборки (по умолчанию для консоли), без совпадающих с исходным.
 * Formats the build profiles convert this ROM to (the console default), except the source's own.
 */
export function copyTargetsFor(consoleShort: string, sourceExt: string): CopyTarget[] {
  const c = String(consoleShort || '').toUpperCase();
  const byExt = new Map<string, CopyTarget>();
  for (const p of TARGET_SYSTEM_PROFILES) {
    const ext = String(p.defaultFormats[c] || '').toLowerCase();
    if (!ext || ext === '.bin+.cue') continue;
    const rule = describeFormatConversion(c, sourceExt, ext);
    if (rule.conversionKind === 'copy') continue;
    const prev = byExt.get(ext);
    if (prev) {
      prev.profileIds.push(p.id);
      continue;
    }
    const makeHere =
      (rule.conversionKind === 'chdman_required' && ext === '.chd') ||
      (rule.conversionKind === 'builtin_binary' && rule.actionType === 'cart_header_fix');
    byExt.set(ext, { ext, profileIds: [p.id], rule, makeHere });
  }
  return [...byExt.values()];
}

/** Встроенная правка картриджа в копию. / Built-in cartridge conversion into a copy. */
export async function makeCartridgeCopy(romDir: any, file: File, targetExt: string): Promise<number> {
  const buf = await file.arrayBuffer();
  const out = convertCartridgeBinaryBuffer(buf, extOf(file.name), targetExt);
  const dir = await romDir.getDirectoryHandle(COPIES_DIR, { create: true });
  await writeBytes(dir, `${stemOf(file.name)}${targetExt}`, out);
  return out.byteLength;
}


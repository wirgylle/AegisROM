// RetroAchievements и Hasheous (роудмап 0.7.0): хеш рома по правилам RA и вызовы Go API
// (aegisapi/achievements.go). Хеш в браузере считается, когда у игры есть файл сеанса; в десктопе
// его считает Go по пути к рому.
//
// RetroAchievements and Hasheous (roadmap 0.7.0): the RA ROM hash and the Go API calls
// (aegisapi/achievements.go). The browser hashes when the game has a session file; on desktop
// Go hashes the ROM by its path.

import { md5Hex } from './md5.ts';
import type { NativeRomRef } from './romSaves.ts';

export type AchStatus =
  | 'supported'
  | 'incompatible'
  | 'untested'
  | 'patch-required'
  | 'other-version'
  | 'game-has-set'
  | 'none'
  | 'unknown';

export interface AchCheckResult {
  status: AchStatus;
  gameId?: number;
  title?: string;
  hash?: string;
  method?: 'ra-hash' | 'hasheous-crc' | 'hasheous-md5';
  error?: string;
  checked?: string;
}

export interface Achievement {
  id: number;
  title: string;
  description: string;
  points: number;
  badgeUrl: string;
  type: string;
  order: number;
  earned: boolean;
  earnedHardcore: boolean;
  dateEarned: string;
  numAwarded: number;
}

export interface AchGame {
  id: number;
  title: string;
  console: string;
  icon: string;
  count: number;
  earned: number;
  earnedHardcore: number;
  completion: string;
  points: number;
  earnedPoints: number;
  url: string;
  achievements: Achievement[];
}

/** Как RA хеширует ромы консоли (коды aegiscore/catalog.go). '' — только поиск по CRC. */
export type RaHashKind = 'nes' | 'snes' | 'pce' | '7800' | 'lynx' | 'n64' | 'arcade' | 'plain' | '';

export function raHashKind(consoleCode: string): RaHashKind {
  switch ((consoleCode || '').toLowerCase()) {
    case 'nes':
    case 'famicom':
    case 'fds':
      return 'nes';
    case 'snes':
      return 'snes';
    case 'pcengine':
      return 'pce';
    case 'atari7800':
      return '7800';
    case 'lynx':
      return 'lynx';
    case 'n64':
      return 'n64';
    case 'arcade':
      return 'arcade';
    case 'gb':
    case 'gbc':
    case 'gba':
    case 'genesis':
    case 'mastersystem':
    case 'gamegear':
    case 'sega32x':
    case 'atari2600':
      return 'plain';
    default:
      return '';
  }
}

/** rcheevos хеширует не больше 64 МБ. / rcheevos hashes at most 64 MB. */
export const RA_MAX_HASH_BYTES = 64 * 1024 * 1024;

const ascii = (b: Uint8Array, from: number, s: string) => {
  for (let i = 0; i < s.length; i++) if (b[from + i] !== s.charCodeAt(i)) return false;
  return true;
};

/**
 * Хеш RetroAchievements по содержимому рома (как rcheevos rc_hash_rom.c). '' — не считается.
 * The RetroAchievements hash of ROM contents (as rcheevos rc_hash_rom.c). '' means not hashable.
 */
export function raHashBytes(kind: RaHashKind, input: Uint8Array): string {
  let data = input;
  switch (kind) {
    case 'nes':
      if (data.length > 16 && (ascii(data, 0, 'NES\x1a') || ascii(data, 0, 'FDS\x1a'))) data = data.subarray(16);
      break;
    case 'snes':
      if (data.length % 0x2000 === 512) data = data.subarray(512);
      break;
    case 'pce':
      if (data.length & 512) data = data.subarray(512);
      break;
    case '7800':
      if (data.length > 128 && ascii(data, 1, 'ATARI7800')) data = data.subarray(128);
      break;
    case 'lynx':
      if (data.length > 64 && ascii(data, 0, 'LYNX\x00')) data = data.subarray(64);
      break;
    case 'n64': {
      if (!data.length) return '';
      const b0 = data[0];
      if (b0 === 0x37 || b0 === 0x40) {
        const out = new Uint8Array(Math.min(data.length, RA_MAX_HASH_BYTES));
        out.set(data.subarray(0, out.length));
        if (b0 === 0x37) {
          for (let i = 0; i + 1 < out.length; i += 2) [out[i], out[i + 1]] = [out[i + 1], out[i]];
        } else {
          for (let i = 0; i + 3 < out.length; i += 4) {
            [out[i], out[i + 1], out[i + 2], out[i + 3]] = [out[i + 3], out[i + 2], out[i + 1], out[i]];
          }
        }
        data = out;
      } else if (b0 !== 0x80 && b0 !== 0xe8 && b0 !== 0x22) {
        return '';
      }
      break;
    }
    case 'plain':
      break;
    default:
      return '';
  }
  if (data.length > RA_MAX_HASH_BYTES) data = data.subarray(0, RA_MAX_HASH_BYTES);
  return md5Hex(data);
}

/** Аркады: MD5 имени набора без расширения (sf2.zip → "sf2"). / Arcade: MD5 of the set name. */
export function raHashArcade(fileName: string): string {
  const base = (fileName || '').split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  const name = dot > 0 ? base.slice(0, dot) : base;
  if (!name) return '';
  return md5Hex(new TextEncoder().encode(name));
}

/**
 * Хеш файла сеанса в браузере. Архивы не разбираем: их хеширует Go в десктопе.
 * Hashes a session file in the browser. Archives are left to Go on desktop.
 */
export async function raHashFile(file: File, consoleCode: string): Promise<string> {
  const kind = raHashKind(consoleCode);
  if (!kind) return '';
  if (kind === 'arcade') return raHashArcade(file.name);
  if (/\.(zip|7z|rar)$/i.test(file.name)) return '';
  if (file.size > RA_MAX_HASH_BYTES + 512) {
    // Больше лимита: заголовка у таких ромов не бывает, хешируем первые 64 МБ.
    // Over the limit: such ROMs have no header, hash the first 64 MB.
    const buf = new Uint8Array(await file.slice(0, RA_MAX_HASH_BYTES).arrayBuffer());
    return kind === 'n64' ? raHashBytes('n64', buf) : md5Hex(buf);
  }
  return raHashBytes(kind, new Uint8Array(await file.arrayBuffer()));
}

export interface AchCheckInput {
  consoleCode: string;
  crc?: string;
  md5?: string;
  romRef?: NativeRomRef | null;
}

/** Нет Go API (чистый браузер) — бросает 'no-api'. / Throws 'no-api' without the Go API. */
export async function checkAchievements(items: AchCheckInput[]): Promise<AchCheckResult[]> {
  const body = {
    items: items.map((it) => ({
      consoleCode: (it.consoleCode || '').toLowerCase(),
      crc: it.crc || '',
      md5: it.md5 || '',
      romFileName: it.romRef?.romFileName || '',
      relativePath: it.romRef?.relativePath || '',
      libraryPath: it.romRef?.libraryPath || '',
      sdCardPath: it.romRef?.sdCardPath || '',
    })),
  };
  let res: Response;
  try {
    res = await fetch('/api/achievements/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('no-api');
  }
  if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error('no-api');
  const out = await res.json();
  return Array.isArray(out?.results) ? out.results : [];
}

export async function getAchievementConfig(): Promise<{ configured: boolean; user: string } | null> {
  try {
    const r = await fetch('/api/achievements/config', { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return null;
    const j = await r.json();
    return { configured: Boolean(j?.configured), user: String(j?.user || '') };
  } catch {
    return null;
  }
}

export async function saveAchievementConfig(user: string, apiKey: string): Promise<{ ok: boolean; error?: string }> {
  const r = await fetch('/api/achievements/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, apiKey }),
  });
  return r.json();
}

export async function clearAchievementConfig(): Promise<void> {
  await fetch('/api/achievements/config', { method: 'DELETE' });
}

export async function loadAchievementGame(id: number): Promise<{ ok: boolean; game?: AchGame; error?: string }> {
  const r = await fetch(`/api/achievements/game?id=${encodeURIComponent(String(id))}`, { cache: 'no-store' });
  return r.json();
}

/** Есть ли у игры набор достижений, хотя бы для другой версии. / Does the game have a set at all. */
export function hasAchievementSet(r: AchCheckResult | null | undefined): boolean {
  return Boolean(r && r.gameId && r.status !== 'none' && r.status !== 'unknown');
}

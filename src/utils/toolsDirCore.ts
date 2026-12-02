// Чистые функции папки утилит (без зависимостей, для тестов). / Pure tools-folder helpers (no deps, testable).

import type { ActiveStorageLayout } from './storageLayout';

export type ToolSource = 'rootTools' | 'manualTools' | 'picked' | 'appTools' | 'exeDir' | 'known' | 'path' | '';

export interface ToolsStatus {
  ok: boolean;
  chdmanAvailable: boolean;
  chdmanPath: string;
  chdmanSource: ToolSource;
  /** chdman.exe на Windows, chdman на macOS/Linux. / chdman.exe on Windows, chdman elsewhere. */
  chdmanExe: string;
  /** Куда класть утилиты: tools/ корня, ручная папка или папка приложения. / Where to put tools. */
  toolsDir: string;
  appToolsDir: string;
  rootToolsDir: string;
  manualToolsDir: string;
  error?: string;
}

/** Событие после смены папки утилит. / Fired after the tools folder changes. */
export const TOOLS_CHANGED_EVENT = 'aegis-tools-changed';

/** Абсолютный путь папки, если это папка Go VFS. / Absolute path of a Go VFS folder handle. */
export function nativeDirPath(handle: any): string {
  return handle && handle.__aegisNativeFs === true && typeof handle.path === 'string' ? handle.path : '';
}

/** Путь tools/ активной единой папки или ''. / Path of the active single folder's tools/, or ''. */
export function rootToolsPathOf(layout: ActiveStorageLayout | null): string {
  if (!layout) return '';
  const direct = nativeDirPath(layout.dirs.tools);
  if (direct) return direct;
  const root = nativeDirPath(layout.root);
  if (!root) return '';
  const sep = root.includes('\\') ? '\\' : '/';
  return root.replace(/[\\/]+$/, '') + sep + 'tools';
}

export function normalizeToolsStatus(d: any): ToolsStatus | null {
  if (!d || typeof d !== 'object' || typeof d.chdmanAvailable !== 'boolean') return null;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    ok: d.ok !== false,
    chdmanAvailable: d.chdmanAvailable,
    chdmanPath: s(d.chdmanPath),
    chdmanSource: s(d.chdmanSource) as ToolSource,
    chdmanExe: s(d.chdmanExe) || 'chdman',
    toolsDir: s(d.toolsDir),
    appToolsDir: s(d.appToolsDir),
    rootToolsDir: s(d.rootToolsDir),
    manualToolsDir: s(d.manualToolsDir),
    error: s(d.error) || undefined,
  };
}

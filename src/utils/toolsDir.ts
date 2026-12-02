// Папка внешних утилит (chdman и т.п.).
// В режиме «Единая папка» это tools/ в корне: путь сообщаем Go-серверу, и поиск chdman
// смотрит туда первым. В режиме «Отдельные папки» папку можно указать вручную.
// Пути знает только Go-сервер (настольное приложение); в браузере функции возвращают null.
//
// External tools folder (chdman etc.).
// In "Single folder" mode it is tools/ in the root: its path goes to the Go server and the
// chdman lookup checks it first. In "Separate folders" mode the folder can be set by hand.
// Only the Go server (desktop app) knows paths; in a plain browser these return null.

import { loadAppSettings } from './appSettings';
import { getActiveStorageLayout, subscribeStorageLayout } from './storageLayout';
import { TOOLS_CHANGED_EVENT, normalizeToolsStatus, rootToolsPathOf, type ToolsStatus } from './toolsDirCore';

export * from './toolsDirCore';

/** Статус chdman и папок утилит. / chdman and tools-folder status. */
export async function fetchToolsStatus(): Promise<ToolsStatus | null> {
  try {
    const r = await fetch('/api/native/converter/status', { cache: 'no-store' });
    if (!r.ok) return null;
    return normalizeToolsStatus(await r.json());
  } catch {
    return null;
  }
}

/**
 * Сообщает серверу папку утилит. Пустой путь сбрасывает её.
 * Tells the server a tools folder. An empty path clears it.
 */
export async function setToolsDir(kind: 'root' | 'manual', path: string): Promise<ToolsStatus> {
  const r = await fetch('/api/native/tools/dir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, path }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error((data && data.error) || `HTTP ${r.status}`);
  const st = normalizeToolsStatus(data);
  if (!st) throw new Error('bad answer');
  try {
    window.dispatchEvent(new CustomEvent(TOOLS_CHANGED_EVENT));
  } catch {}
  return st;
}

let lastSentRoot: string | null = null;

async function syncRoot(onStart = false): Promise<void> {
  const path = rootToolsPathOf(getActiveStorageLayout());
  // При запуске единая папка ещё восстанавливается: пустой путь не шлём, чтобы не стереть
  // сохранённый. / On start the single folder is still being restored: don't wipe the saved path.
  if (onStart && !path && loadAppSettings().storageMode === 'unified') return;
  if (path === lastSentRoot) return;
  lastSentRoot = path;
  try {
    await setToolsDir('root', path);
  } catch {
    // Нет Go-сервера (браузер) или папки нет на диске. / No Go server (browser) or no folder on disk.
    lastSentRoot = null;
  }
}

/**
 * Держит tools/ единой папки в курсе у сервера: при каждой смене раскладки
 * (включение, смена корня, переход на «Отдельные папки») и один раз при запуске.
 * Keeps the server in sync with the single folder's tools/: on every layout change
 * (switch on, new root, back to separate folders) and once on start.
 */
export function startToolsDirSync(): () => void {
  void syncRoot(true);
  return subscribeStorageLayout(() => void syncRoot());
}

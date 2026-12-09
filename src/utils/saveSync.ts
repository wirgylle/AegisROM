// Синхронизация сохранений с флешкой или папкой устройства без выгрузки сборки (Go:
// aegistransfer/savesync_local.go, /api/native/saves/sync/*). Сначала план, потом применение.
// Save sync with a flash card or device folder without a build export. Plan first, then apply.

export type SaveSyncAction = 'toDevice' | 'fromDevice' | 'conflict';
export type SaveSyncChoice = 'newer' | 'library' | 'device' | 'skip';

export interface SaveSyncItem {
  id: string;
  rom: string;
  suffix: string;
  action: SaveSyncAction;
  newer?: 'library' | 'device';
  libPath: string;
  devPath: string;
  devInSavesDir?: boolean;
  libTime?: number;
  devTime?: number;
  libSize: number;
  devSize: number;
  clockSuspect?: boolean;
}

export interface SaveSyncPlan {
  root: string;
  mapDir: string;
  savesDir?: string;
  links: number;
  roms: number;
  missing: number;
  same: number;
  items: SaveSyncItem[];
}

export interface SaveSyncResult {
  toDevice: number;
  fromDevice: number;
  skipped: number;
  changed: number;
  failed: number;
  errors?: { path: string; code: string; message: string }[];
}

export class SaveSyncError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message || code);
    this.code = code;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const resp = await fetch(`/api/native/saves/sync/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data: any = null;
  try {
    data = await resp.json();
  } catch {}
  if (!data || data.ok !== true) {
    throw new SaveSyncError(data?.code || `http_${resp.status}`, data?.message || '');
  }
  return data as T;
}

export function planSaveSync(root: string, savesDir = '') {
  return post<{ planId: string; plan: SaveSyncPlan }>('plan', { root, savesDir });
}

export function applySaveSync(planId: string, choices: Record<string, SaveSyncChoice>) {
  return post<{ result: SaveSyncResult }>('apply', { planId, choices }).then((d) => d.result);
}

/**
 * Куда в итоге поедет файл при выборе: 'library' — с библиотеки на устройство, 'device' — с
 * устройства в библиотеку, null — пропуск.
 * Which way the file goes for a choice: 'library' = library → device, 'device' = device →
 * library, null = skipped.
 */
export function effectiveSide(item: SaveSyncItem, choice: SaveSyncChoice | undefined): 'library' | 'device' | null {
  const c = choice || 'newer';
  if (c === 'skip') return null;
  if (item.action === 'toDevice') return c === 'device' ? null : 'library';
  if (item.action === 'fromDevice') return c === 'library' ? null : 'device';
  if (c === 'library' || c === 'device') return c;
  return item.newer === 'device' ? 'device' : 'library';
}

/** Сводка выбора для кнопки «Применить». / Choice summary for the Apply button. */
export function summarizeChoices(items: SaveSyncItem[], choices: Record<string, SaveSyncChoice>) {
  let toDevice = 0;
  let fromDevice = 0;
  let skipped = 0;
  for (const it of items) {
    const side = effectiveSide(it, choices[it.id]);
    if (side === 'library') toDevice++;
    else if (side === 'device') fromDevice++;
    else skipped++;
  }
  return { toDevice, fromDevice, skipped };
}

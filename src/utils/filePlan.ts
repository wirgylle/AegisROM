// План файловых операций до их запуска: «Раскладка по папкам» и «1G1R: дубли».
// Окно показывает, что будет перенесено, переименовано, убрано в резервную папку или удалено;
// на диске ничего не меняется, пока пользователь не подтвердит.
// File operation plan before the run: "Sort into folders" and "1G1R duplicates".
// The window shows what will be moved, renamed, put into the backup folder or deleted;
// nothing changes on disk until the user confirms.

// transfer: «Переместить» (пакетно и у рома), split: «Разделить по папкам».
export type FilePlanOp = 'sort' | 'g1r' | 'transfer' | 'split';

// move: в другую папку; rename: то же место, новое имя; moveRename: и то и другое;
// multiDisc: многодисковая игра уходит в свою папку с .m3u; dup: дубль; junk: плохой дамп.
// move: another folder; rename: same place, new name; moveRename: both;
// multiDisc: a multi-disc game goes into its own folder with .m3u; dup: duplicate; junk: bad dump.
export type FilePlanKind = 'move' | 'rename' | 'moveRename' | 'multiDisc' | 'dup' | 'junk';

// Что ещё запустится после основной операции. / What else runs after the main operation.
export type FilePlanFollowUp = 'orphanMedia' | 'scrape' | 'videos';

export interface FilePlanItem {
  kind: FilePlanKind;
  // Путь сейчас (от корня папки). / Current path (from the folder root).
  from: string;
  // Куда ляжет файл (move/rename/multiDisc). / Where the file goes (move/rename/multiDisc).
  to?: string;
  // Куда уйдёт копия дубля, если резервная папка включена. / Backup path of a duplicate when backup is on.
  backupTo?: string;
  // Какой файл остаётся вместо дубля. / Which file stays instead of the duplicate.
  kept?: string;
  bytes: number;
  // В папке назначения уже есть файл с таким именем (решение №21: заменить / оставить оба / пропустить).
  // A file with this name already exists at the destination.
  conflict?: boolean;
}

export interface FilePlan {
  op: FilePlanOp;
  // Имя папки, в которой идёт работа. / Name of the folder being worked on.
  root: string;
  items: FilePlanItem[];
  // Сколько файлов уже на своём месте с нужным именем. / Files already in place with the right name.
  inPlace: number;
  followUps: FilePlanFollowUp[];
  // Значение настройки «Сохранять копию удалённых файлов» на момент открытия.
  // The "Keep a backup of removed files" setting when the window opened.
  keepBackup: boolean;
  // Спросить «переместить или скопировать» (решение №21). / Ask "move or copy".
  askTransfer?: boolean;
}

/** Как поступить с файлом, если такой уже есть. / What to do when the target name exists. */
export type ConflictPolicy = 'replace' | 'keepBoth' | 'skip';
export type TransferMode = 'move' | 'copy';

/**
 * Свободное имя для «оставить оба»: «Игра (2).ext», «Игра (3).ext»…
 * A free name for "keep both": "Game (2).ext", "Game (3).ext"…
 */
export async function freeName(name: string, exists: (n: string) => Promise<boolean>): Promise<string> {
  if (!(await exists(name))) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; i < 1000; i++) {
    const n = `${stem} (${i})${ext}`;
    if (!(await exists(n))) return n;
  }
  return `${stem} (${Date.now()})${ext}`;
}

/** Сколько пунктов плана упираются в существующий файл. / Plan items that hit an existing file. */
export function conflictCount(plan: Pick<FilePlan, 'items'>): number {
  return plan.items.filter((i) => i.conflict).length;
}

export interface FilePlanSummary {
  moves: number;
  renames: number;
  multiDisc: number;
  dups: number;
  junk: number;
  // Объём дублей и плохих дампов. / Size of duplicates and bad dumps.
  removeBytes: number;
}

export const DUP_BACKUP_DIR = '_Duplicates_1G1R';
export const JUNK_BACKUP_DIR = '_BadDumps_Junk';

/** Вид переноса по сравнению папки и имени; null, если файл уже на месте. / Move kind; null when already in place. */
export function moveKind(sameDir: boolean, sameName: boolean): FilePlanKind | null {
  if (sameDir && sameName) return null;
  if (sameDir) return 'rename';
  if (sameName) return 'move';
  return 'moveRename';
}

export function isRemoval(kind: FilePlanKind): boolean {
  return kind === 'dup' || kind === 'junk';
}

export function summarizeFilePlan(plan: Pick<FilePlan, 'items'>): FilePlanSummary {
  const s: FilePlanSummary = { moves: 0, renames: 0, multiDisc: 0, dups: 0, junk: 0, removeBytes: 0 };
  for (const it of plan.items) {
    if (it.kind === 'move') s.moves++;
    else if (it.kind === 'rename') s.renames++;
    else if (it.kind === 'moveRename') {
      s.moves++;
      s.renames++;
    } else if (it.kind === 'multiDisc') s.multiDisc++;
    else if (it.kind === 'dup') s.dups++;
    else if (it.kind === 'junk') s.junk++;
    if (isRemoval(it.kind)) s.removeBytes += it.bytes || 0;
  }
  return s;
}

/** Нужно ли подтверждение вообще: есть изменения или последующие шаги. / Whether there is anything to confirm. */
export function planHasWork(plan: Pick<FilePlan, 'items' | 'followUps'>): boolean {
  return plan.items.length > 0 || plan.followUps.length > 0;
}

/**
 * Какой файл остаётся вместо дубля: идём по цепочке keptId до непомеченного рома
 * (при пересчёте по CRC первый «победитель» мог сам стать дублем).
 * Which file stays instead of a duplicate: follow the keptId chain to an unmarked ROM
 * (during CRC matching the first "winner" may itself become a duplicate).
 */
export function resolveKeptPath(
  item: { keptId?: string },
  byId: ReadonlyMap<string, { keptId?: string; status: string; relativePath: string }>
): string | undefined {
  let id = item.keptId;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const r = byId.get(id);
    if (!r) return undefined;
    if (r.status === 'verified') return r.relativePath;
    id = r.keptId;
  }
  return undefined;
}

/** Порядок в списке: сначала удаление/резерв, потом переносы. / List order: removals first, then moves. */
export function sortPlanItems(items: FilePlanItem[]): FilePlanItem[] {
  const rank: Record<FilePlanKind, number> = { dup: 0, junk: 1, multiDisc: 2, moveRename: 3, move: 4, rename: 5 };
  return [...items].sort((a, b) => rank[a.kind] - rank[b.kind] || a.from.localeCompare(b.from));
}

/**
 * Разбор буфера: что делать, если ром из буфера уже есть в библиотеке.
 * Buffer sorting: what to do when a ROM from the buffer is already in the library.
 *
 * - keep_old  — оставить старый, новый не трогать (в режиме «переместить» он остаётся в буфере).
 *               Keep the old one; the new file is left alone (stays in the buffer in move mode).
 * - replace   — записать новый, затем удалить старый файл. Старый удаляется только после
 *               успешной записи нового. / Write the new one, then delete the old file, only after
 *               the new one is written.
 * - keep_both — положить новый рядом под свободным именем «Имя (2).ext».
 *               Put the new one next to the old under a free name "Name (2).ext".
 */
export type BufferExistingPolicy = 'keep_old' | 'replace' | 'keep_both';

export const BUFFER_EXISTING_POLICIES: readonly BufferExistingPolicy[] = ['keep_old', 'replace', 'keep_both'];

/** Вид действия над ромом буфера, для подписи и итогов. / Kind of action for a buffer ROM, for labels and totals. */
export type BufferActionKind =
  | 'sort'
  | 'junk_delete'
  | 'junk_move'
  | 'quarantine'
  | 'copy_rename'
  | 'keep_old'
  | 'replace'
  | 'keep_both';

export interface LibraryMatchCandidate {
  id: string;
  consoleCode: string;
  comparisonKey: string;
  status: string;
}

export const libraryMatchKey = (r: { consoleCode: string; comparisonKey: string }) =>
  `${r.consoleCode}::${r.comparisonKey}`;

/** Индекс проверенных ромов библиотеки по консоли и ключу сравнения. / Index of verified library ROMs. */
export function indexLibraryMatches<T extends LibraryMatchCandidate>(library: readonly T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of library) {
    if (r.status !== 'verified') continue;
    const k = libraryMatchKey(r);
    if (!out.has(k)) out.set(k, r);
  }
  return out;
}

/** Решение по одному рому: своё у строки или общее. / Per-ROM choice: the row's own, else the global one. */
export function resolveExistingPolicy(
  id: string,
  overrides: Readonly<Record<string, BufferExistingPolicy | undefined>>,
  fallback: BufferExistingPolicy
): BufferExistingPolicy {
  const own = overrides[id];
  return own && BUFFER_EXISTING_POLICIES.includes(own) ? own : fallback;
}

/**
 * Вид действия для рома буфера. / Action kind for a buffer ROM.
 * Порядок совпадает с handleRunBufferAutoProcess: мусор и клоны 1G1R идут первыми.
 * Same order as the run: junk and 1G1R clones come first.
 */
export function bufferActionKind(opts: {
  status: string;
  dedup1G1R: boolean;
  deleteJunkPermanently: boolean;
  matchesLibrary: boolean;
  policy: BufferExistingPolicy;
}): BufferActionKind {
  if (opts.status !== 'verified' && opts.dedup1G1R) {
    if (opts.deleteJunkPermanently) return 'junk_delete';
    return opts.status === 'junk_bad_dump' ? 'junk_move' : 'quarantine';
  }
  if (opts.matchesLibrary) return opts.policy;
  if (opts.status === 'duplicate_clone') return 'copy_rename';
  return 'sort';
}

/** Итоги по видам действий. / Totals per action kind. */
export function summarizeBufferActions(items: readonly { actionKind: BufferActionKind }[]) {
  const out: Partial<Record<BufferActionKind, number>> = {};
  for (const it of items) out[it.actionKind] = (out[it.actionKind] || 0) + 1;
  return out;
}

/**
 * Свободное имя рядом: «Имя (2).ext», «Имя (3).ext»… / A free sibling name.
 * taken — имена в папке (сравнение без учёта регистра). / Names in the folder (case-insensitive).
 */
export function uniqueSiblingName(name: string, taken: (lowerName: string) => boolean): string {
  if (!taken(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; n < 1000; n++) {
    const candidate = `${stem} (${n})${ext}`;
    if (!taken(candidate.toLowerCase())) return candidate;
  }
  return `${stem} (${Date.now()})${ext}`;
}

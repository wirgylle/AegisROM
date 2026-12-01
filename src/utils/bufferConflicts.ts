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

export interface RomIdentity {
  headerlessCrc32?: string;
  crc32?: string;
  fileSize?: number;
  isMultiDisc?: boolean;
  discs?: readonly RomIdentity[];
}

const crcOf = (r: RomIdentity) => String(r.headerlessCrc32 || r.crc32 || '').toLowerCase();

/**
 * Тот же ли это файл: совпали CRC (без заголовка) и размер; у многодисковой — все диски.
 * Такой ром уже лежит в хранилище, копировать его не нужно.
 * Whether it is the same file: CRC (headerless) and size match; for multi-disc, every disc.
 * Such a ROM is already in the storage and needs no copy.
 */
export function isSameRomContent(a: RomIdentity, b: RomIdentity): boolean {
  const discsA = a.isMultiDisc && a.discs && a.discs.length > 0 ? a.discs : null;
  const discsB = b.isMultiDisc && b.discs && b.discs.length > 0 ? b.discs : null;
  if (discsA || discsB) {
    const la = discsA || [a];
    const lb = discsB || [b];
    if (la.length !== lb.length) return false;
    const keys = (l: readonly RomIdentity[]) => l.map((d) => `${crcOf(d)}:${d.fileSize || 0}`).sort();
    const ka = keys(la);
    const kb = keys(lb);
    return ka.every((k, i) => k === kb[i] && !k.startsWith(':'));
  }
  const ca = crcOf(a);
  return Boolean(ca) && ca === crcOf(b) && (a.fileSize || 0) === (b.fileSize || 0);
}

/** Сколько ромов уже лежит как есть и сколько отличаются от того, что в хранилище. / Same vs differing matches. */
export function countLibraryMatches<T extends LibraryMatchCandidate & RomIdentity>(
  incoming: readonly (LibraryMatchCandidate & RomIdentity & { fileName?: string })[],
  library: readonly T[]
): { same: number; differ: number; examples: string[] } {
  const idx = indexLibraryMatches(library);
  let same = 0;
  let differ = 0;
  const examples: string[] = [];
  for (const r of incoming) {
    if (r.status !== 'verified') continue;
    const m = idx.get(libraryMatchKey(r));
    if (!m) continue;
    if (isSameRomContent(r, m)) same++;
    else {
      differ++;
      if (examples.length < 3 && r.fileName) examples.push(r.fileName);
    }
  }
  return { same, differ, examples };
}

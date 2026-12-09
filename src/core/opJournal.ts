// Журнал файловых действий для «Отменить» (решение Valentin №17, 2026-12-08): каждая операция, которая
// переносит или переименовывает ромы, записывает «откуда → куда» в файл рядом с базой
// (base/aegisrom_undo.json в единой папке, рядом с aegisrom_db.json в отдельных). Пути — от корня ромов,
// поэтому журнал переживает перезапуск. Отмена возвращает ром на старое место и имя, медиа и сохранения
// едут за ним через ядро.
// Undo journal: each operation that moves or renames ROMs writes "from → to" into a file next to the
// library; paths are relative to the ROM root, so it survives a restart.

export const UNDO_JOURNAL_FILE = 'aegisrom_undo.json';
const MAX_ENTRIES = 20;

export interface JournalMove {
  /** Где ром был (путь от корня ромов). / Where the ROM was. */
  from: string;
  /** Где он сейчас. / Where it is now. */
  to: string;
}

export interface JournalEntry {
  id: string;
  op: string;
  at: string;
  moves: JournalMove[];
  undone?: boolean;
}

export interface JournalFile {
  app: 'AegisROM';
  entries: JournalEntry[];
}

export function parseJournal(text: string | null): JournalFile {
  try {
    const raw = text ? JSON.parse(text) : null;
    if (raw && Array.isArray(raw.entries)) {
      const entries = raw.entries.filter(
        (e: any) => e && typeof e.id === 'string' && Array.isArray(e.moves)
      ) as JournalEntry[];
      return { app: 'AegisROM', entries };
    }
  } catch {}
  return { app: 'AegisROM', entries: [] };
}

/** Добавить запись (старые обрезаются). / Append an entry; old ones are trimmed. */
export function appendEntry(j: JournalFile, e: JournalEntry): JournalFile {
  return { app: 'AegisROM', entries: [...j.entries, e].slice(-MAX_ENTRIES) };
}

/** Последняя неотменённая запись. / The latest entry not undone yet. */
export function lastUndoable(j: JournalFile): JournalEntry | null {
  for (let i = j.entries.length - 1; i >= 0; i--) if (!j.entries[i].undone && j.entries[i].moves.length) return j.entries[i];
  return null;
}

export function markUndone(j: JournalFile, id: string): JournalFile {
  return { app: 'AegisROM', entries: j.entries.map((e) => (e.id === id ? { ...e, undone: true } : e)) };
}

/** Путь папки dir от root или null, если она не внутри. / dir's path under root, or null. */
export async function segsUnder(root: any, dir: any): Promise<string[] | null> {
  if (!root || !dir) return null;
  try {
    if (typeof root.isSameEntry === 'function' && (await root.isSameEntry(dir))) return [];
  } catch {}
  try {
    if (typeof root.resolve === 'function') return await root.resolve(dir);
  } catch {}
  return null;
}

export function joinRel(segs: string[], name: string): string {
  return [...segs, name].filter(Boolean).join('/');
}

export function splitRel(rel: string): { segs: string[]; name: string } {
  const parts = rel.split('/').filter(Boolean);
  const name = parts.pop() || '';
  return { segs: parts, name };
}

export async function readJournal(dir: any): Promise<JournalFile> {
  try {
    const fh = await dir.getFileHandle(UNDO_JOURNAL_FILE);
    return parseJournal(await (await fh.getFile()).text());
  } catch {
    return parseJournal(null);
  }
}

export async function writeJournal(dir: any, j: JournalFile): Promise<void> {
  const fh = await dir.getFileHandle(UNDO_JOURNAL_FILE, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(j, null, 2));
  await w.close();
}

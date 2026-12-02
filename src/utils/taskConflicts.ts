// Какие длительные операции могут идти одновременно.
//
// Раньше почти каждая операция начиналась с `if (isAnyProcessRunning) return;`: пока шла любая
// задача (например, скан ромов), остальные молча ничего не делали. Теперь операция проверяет только
// конфликтующие с ней задачи, а при конфликте пользователь видит «Занято: идёт X».
//
// Почти все операции в App.tsx работают с одним списком ромов сеанса (roms) и пишут его целиком,
// поэтому большинство из них конфликтует со всеми. Параллельно разрешены только пары, которые
// не пишут одно и то же: см. COMPATIBLE.
//
// Which long operations may run at the same time.
//
// Almost every operation used to start with `if (isAnyProcessRunning) return;`: while any task ran
// (a ROM scan, say), the others silently did nothing. Now an operation checks only the tasks that
// conflict with it, and on a conflict the user sees "Busy: X is running".
//
// Almost all operations in App.tsx work on the one session ROM list (roms) and write it whole, so most
// of them conflict with everything. Only pairs that do not write the same thing may run together:
// see COMPATIBLE.

/** Задача, которая сейчас может идти (по флагу в App.tsx). / A task that may be running (an App.tsx flag). */
export type RunningTask =
  | 'scan' // скан ромов / ROM scan
  | 'organize' // перенос, удаление, переименование файлов ромов / moving, deleting, renaming ROM files
  | 'rename' // переименование по номерам и онлайн / numbered and online renaming
  | 'applyXml' // применение XML-сопоставлений / applying XML mappings
  | 'scrape' // скраппер медиа / media scraper
  | 'cleanMedia' // очистка лишних медиа / orphaned media cleanup
  | 'checkRoms' // проверка ромов / ROM check
  | 'sdRepair' // починка флешки / SD card repair
  | 'buffer'; // разбор буфера / buffer processing

/** Операция, которую хотят запустить. / An operation about to start. */
export type TaskKind =
  | RunningTask
  | 'libraryPick' // выбор папки библиотеки / picking the library folder
  | 'bufferPick'; // выбор и разбор папки-буфера (только чтение) / picking and reading a buffer folder

export const RUNNING_TASKS: RunningTask[] = [
  'scan',
  'organize',
  'rename',
  'applyXml',
  'scrape',
  'cleanMedia',
  'checkRoms',
  'sdRepair',
  'buffer',
];

/**
 * Пары, которые могут идти одновременно (симметрично). Всё, чего здесь нет, конфликтует.
 * Pairs that may run at the same time (symmetric). Anything not listed conflicts.
 *
 * - checkRoms только читает файлы ромов и пишет свой отчёт: совместима со скраппером (пишет медиа),
 *   очисткой медиа и починкой флешки.
 *   checkRoms only reads ROM files and writes its own report: compatible with the scraper (writes
 *   media), media cleanup and SD repair.
 * - sdRepair пишет системные папки прошивки на флешке: совместима со всем, кроме скана и операций
 *   с файлами ромов (они могут идти на той же флешке).
 *   sdRepair writes firmware system folders on the SD card: compatible with everything except the scan
 *   and ROM file operations (they may run on the same card).
 * - bufferPick читает папку-буфер в отдельный список: конфликтует только с разбором буфера.
 *   bufferPick reads the buffer folder into its own list: conflicts only with buffer processing.
 * - libraryPick меняет папку библиотеки: совместима только с починкой флешки.
 *   libraryPick changes the library folder: compatible only with SD repair.
 */
const COMPATIBLE: Array<[TaskKind, TaskKind]> = [
  ['checkRoms', 'scrape'],
  ['checkRoms', 'cleanMedia'],
  ['checkRoms', 'sdRepair'],
  ['sdRepair', 'scrape'],
  ['sdRepair', 'cleanMedia'],
  ['sdRepair', 'rename'],
  ['sdRepair', 'applyXml'],
  ['sdRepair', 'buffer'],
  ['sdRepair', 'libraryPick'],
  ['sdRepair', 'bufferPick'],
  ...RUNNING_TASKS.filter((t) => t !== 'buffer').map((t): [TaskKind, TaskKind] => ['bufferPick', t]),
];

const compatKey = (a: TaskKind, b: TaskKind) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const COMPATIBLE_SET = new Set(COMPATIBLE.map(([a, b]) => compatKey(a, b)));

export function canRunTogether(a: TaskKind, b: TaskKind): boolean {
  if (a === b) return false;
  return COMPATIBLE_SET.has(compatKey(a, b));
}

/**
 * Первая идущая задача, которая не даёт запустить kind, или null.
 * The first running task that blocks kind, or null.
 */
export function findBlockingTask(
  kind: TaskKind,
  running: Partial<Record<RunningTask, boolean>>
): RunningTask | null {
  for (const t of RUNNING_TASKS) {
    if (running[t] && !canRunTogether(kind, t)) return t;
  }
  return null;
}

/** Ключ строки с названием задачи. / String key for a task's name. */
export const taskLabelKey = (t: TaskKind) => `task.name.${t}`;

// Уровень строки журнала: ошибки подсвечиваются и фильтруются в окне «Журнал».
// Журнал хранит готовые строки, поэтому уровень определяется по тексту (RU и EN).
// Log line level: errors are highlighted and filterable in the Journal window.
// The log keeps plain lines, so the level is read from the text (RU and EN).

export type LogLevel = 'error' | 'warn' | 'info';

const ERROR_RE =
  /❌|✖|⛔|ошибк|\berror\b|\bfailed\b|\bfail\b|не удалось|не записано|not written|сбой|исключени|exception|недоступ|unavailable|не прочитан|could not|cannot\b|can't\b/i;
const WARN_RE = /⚠|внимание|warning|занято:|busy:|остановлен|stopped/i;

// Счётчики с нулём («ошибка сети: 0», «network error: 0») ошибкой не считаются.
// Zero counters ("network error: 0") are not errors.
const ZERO_COUNTER_RE = /(ошибк[а-яё]*|errors?|failed|fail|не записано|not written)[^.;:]{0,20}:\s*0(?!\d|[.,]\d)/gi;

export function logLevelOf(line: string): LogLevel {
  if (ERROR_RE.test(line.replace(ZERO_COUNTER_RE, ''))) return 'error';
  if (WARN_RE.test(line)) return 'warn';
  return 'info';
}

export function countErrorLines(lines: readonly string[]): number {
  let n = 0;
  for (const l of lines) if (logLevelOf(l) === 'error') n++;
  return n;
}

// Текст ошибки окна (window.onerror, необработанный Promise) в одну строку.
// A window error (window.onerror, unhandled promise) as one line.
export function describeAppError(reason: unknown): string {
  if (reason instanceof Error) return reason.message || reason.name;
  if (typeof reason === 'string') return reason;
  try {
    return JSON.stringify(reason)?.slice(0, 300) || String(reason);
  } catch {
    return String(reason);
  }
}

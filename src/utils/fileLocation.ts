/**
 * Где лежит папка или файл — для журнала и строки статуса.
 * RU: С доступом к папкам через Go (своё окно, Edge, macOS) у папки есть полный путь на диске,
 * его и показываем. Иначе (обычный браузер) есть только имя папки.
 * EN: Where a folder or file is, for the log and the status line. With folder access through Go
 * (native window, Edge, macOS) a folder has its full disk path, which is shown. Otherwise (plain
 * browser) only the folder name is known.
 */

function sepOf(path: string): string {
  return path.includes('\\') && !path.includes('/') ? '\\' : '/';
}

/** Полный путь папки или её имя. / A folder's full path, or its name. */
export function dirLocation(dir: any): string {
  if (!dir) return '';
  if (dir.__aegisNativeFs && typeof dir.path === 'string' && dir.path) return dir.path;
  return typeof dir.name === 'string' ? dir.name : '';
}

/** Полный путь файла в папке (или «папка/имя»). / A file's full path in a folder (or "folder/name"). */
export function fileLocation(dir: any, name: string): string {
  const base = dirLocation(dir);
  if (!base) return name;
  const sep = sepOf(base);
  return base.endsWith('/') || base.endsWith('\\') ? base + name : base + sep + name;
}

/** Путь из сегментов от папки. / A path from segments under a folder. */
export function segLocation(dir: any, segs: string[]): string {
  const base = dirLocation(dir);
  if (segs.length === 0) return base;
  const sep = sepOf(base || '/');
  return [base.replace(/[\\/]+$/, ''), ...segs].filter(Boolean).join(sep);
}

// Файлы без Blob в окне. / Files without Blobs in the window.
//
// RU: В своём окне и в Edge папки открываются через Go (nativeFs). Обычный getFile() там читает
// файл до 32 МБ целиком в Blob. Когда так читаются десятки тысяч медиа (индекс медиа, перенос,
// «Разбор доп. файлов»), хранилище Blob окна (WebView2\EBWebView\Default\blob_storage) растёт до
// сотен ГБ, а окно падает с Out of Memory. Здесь: файл «по запросу» (байты читаются, только если
// нужны), копирование и сравнение на диске через Go. Модуль без зависимостей от nativeFs, чтобы его
// можно было импортировать в файлы с node-тестами.
// EN: In the native window and Edge, folders go through Go (nativeFs), where getFile() reads files up
// to 32 MB whole into a Blob. Tens of thousands of media files read that way grow the window's Blob
// storage to hundreds of GB and crash it with Out of Memory. Here: on-demand files, plus copy and
// compare on disk through Go. No nativeFs import, so files with node tests can use it.

const VFS = '/api/native/vfs';

/** Handle из нативной прослойки (путь на диске). / A native-layer handle (has a disk path). */
export function isDiskHandle(h: any): boolean {
  return Boolean(h && h.__aegisNativeFs === true && typeof h.path === 'string' && h.path);
}

/**
 * Файл без чтения байтов, если это возможно (нативная прослойка), иначе обычный getFile().
 * name/size/lastModified/slice/arrayBuffer/text/stream работают; URL.createObjectURL отдаёт ссылку на Go.
 * A file without reading its bytes when possible, else plain getFile().
 */
export function openLazyFile(handle: any): Promise<File> {
  return typeof handle?.getLazyFile === 'function' ? handle.getLazyFile() : handle.getFile();
}

async function vfsCall(path: string, init?: RequestInit): Promise<any> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(`${VFS}/${path}`, { cache: 'no-store', ...init });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        const err = new Error(data?.error || `HTTP ${resp.status}`);
        (err as any).name = resp.status === 404 ? 'NotFoundError' : 'NotReadableError';
        throw err;
      }
      return data;
    } catch (e: any) {
      lastErr = e;
      // Повторяем только обрыв связи, а не ответ сервера. / Retry only network drops, not server answers.
      if (e?.name === 'NotFoundError' || e?.name === 'NotReadableError') throw e;
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
    }
  }
  throw lastErr;
}

const qp = (s: string) => encodeURIComponent(s);

/**
 * Байт в байт на диске (Go). null — не нативные файлы, сравнить обычным способом.
 * Byte for byte on disk (Go). null: not native files, compare the usual way.
 */
export async function diskSameFile(a: any, b: any): Promise<boolean | null> {
  if (!isDiskHandle(a) || !isDiskHandle(b)) return null;
  const data = await vfsCall(`same?a=${qp(a.path)}&b=${qp(b.path)}`);
  return Boolean(data?.same);
}

/**
 * Копирует файл на диске (Go) в dir/name, заменяя существующий. false — не нативные, копировать обычно.
 * Copies a file on disk (Go) into dir/name, replacing an existing one. false: not native.
 */
export async function diskCopyFile(src: any, dir: any, name: string): Promise<boolean> {
  if (!isDiskHandle(src) || !isDiskHandle(dir)) return false;
  const sep = dir.path.includes('\\') && !dir.path.includes('/') ? '\\' : '/';
  const to = dir.path.endsWith(sep) ? dir.path + name : dir.path + sep + name;
  await vfsCall(`copy?from=${qp(src.path)}&to=${qp(to)}`, { method: 'POST' });
  return true;
}

/**
 * Копирует файл в dir/name: на диске через Go, иначе через поток (без целого файла в памяти, где возможно).
 * Copies a file into dir/name: on disk through Go, otherwise via a writable stream.
 */
export async function copyFileHandle(src: any, dir: any, name: string): Promise<void> {
  if (await diskCopyFile(src, dir, name)) return;
  const file = await openLazyFile(src);
  const out = await dir.getFileHandle(name, { create: true });
  const w = await out.createWritable();
  try {
    await w.write(file);
    await w.close();
  } catch (e) {
    try {
      await w.abort();
    } catch {}
    throw e;
  }
}

const normDiskPath = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/**
 * Один ли это файл или папка на диске (Go, os.SameFile). null — не нативные handle'ы.
 * Пути сравниваются без регистра: на Windows так и есть, а ошибка в сторону «тот же» лишь оставляет файл.
 * Is this the same file or folder on disk (Go, os.SameFile). null: not native handles.
 * Paths compare case-insensitively: true on Windows, and erring towards "same" only keeps a file.
 */
export async function diskIdentical(a: any, b: any): Promise<boolean | null> {
  if (!isDiskHandle(a) || !isDiskHandle(b)) return null;
  if (normDiskPath(a.path) === normDiskPath(b.path)) return true;
  try {
    const data = await vfsCall(`identical?a=${qp(a.path)}&b=${qp(b.path)}`);
    return Boolean(data?.identical);
  } catch {
    // Не удалось спросить — считаем «тем же»: ничего не удалим. / Could not ask: treat as the same, nothing gets deleted.
    return true;
  }
}

/**
 * В корзину через Go. true — файл в корзине; false — не нативный handle (корзины нет).
 * Ошибка корзины бросается: насовсем вместо корзины ничего не удаляется.
 * To the Recycle Bin through Go. true: trashed; false: not a native handle (no Recycle Bin).
 * A Recycle Bin error is thrown: nothing is deleted for good instead.
 */
export async function diskTrashFile(h: any): Promise<boolean> {
  if (!isDiskHandle(h)) return false;
  const resp = await fetch('/api/native/romcheck/trash', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths: [h.path] }),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) throw new Error(data?.error || `trash: HTTP ${resp.status}`);
  return true;
}

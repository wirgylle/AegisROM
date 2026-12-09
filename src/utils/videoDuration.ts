// Длительность видео из заголовка файла, без декодирования и без чтения файла целиком.
// Читаются только маленькие куски (заголовки боксов MP4/MOV, заголовок AVI) через slice:
// в своём окне это HTTP Range к Go, байты всего файла в окно не идут (см. PR #141).
// Поддержка: MP4, M4V, MOV (бокс moov/mvhd), AVI (avih). WebM/MKV — нет (null): у них длительность
// лежит в EBML с переменными длинами полей, без разбора которого цифру не получить честно.
//
// Video duration from the file header, without decoding or reading the whole file. Only small
// slices are read (MP4/MOV box headers, the AVI header): in the native window that is an HTTP Range
// to Go, the file bytes never reach the window. Supported: MP4, M4V, MOV (moov/mvhd), AVI (avih).
// WebM/MKV: not supported (null).
//
// Модуль без React и App: тесты идут через `node --test`. / No React or App: `node --test` runs it.

/** Минимум, что нужно от файла: размер и чтение куска. / What the parser needs from a file. */
export interface SliceSource {
  size: number;
  slice(start: number, end: number): Blob;
}

const MAX_BOXES = 4096;

async function read(f: SliceSource, start: number, len: number): Promise<DataView | null> {
  if (start < 0 || start >= f.size) return null;
  const end = Math.min(f.size, start + len);
  const buf = await f.slice(start, end).arrayBuffer();
  return new DataView(buf);
}

const fourcc = (v: DataView, at: number) =>
  String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

/** Ищет бокс type в [from, to). / Finds box `type` within [from, to). */
async function findBox(f: SliceSource, from: number, to: number, type: string): Promise<{ start: number; header: number; size: number } | null> {
  let pos = from;
  for (let n = 0; n < MAX_BOXES && pos + 8 <= to; n++) {
    const h = await read(f, pos, 16);
    if (!h || h.byteLength < 8) return null;
    let size = h.getUint32(0);
    const t = fourcc(h, 4);
    let header = 8;
    if (size === 1) {
      if (h.byteLength < 16) return null;
      const big = h.getUint32(8) * 2 ** 32 + h.getUint32(12);
      size = big;
      header = 16;
    } else if (size === 0) {
      size = to - pos;
    }
    if (size < header) return null;
    if (t === type) return { start: pos, header, size };
    pos += size;
  }
  return null;
}

async function mp4Duration(f: SliceSource): Promise<number | null> {
  const moov = await findBox(f, 0, f.size, 'moov');
  if (!moov) return null;
  const mvhd = await findBox(f, moov.start + moov.header, Math.min(f.size, moov.start + moov.size), 'mvhd');
  if (!mvhd) return null;
  const v = await read(f, mvhd.start + mvhd.header, 32);
  if (!v || v.byteLength < 20) return null;
  const version = v.getUint8(0);
  let timescale: number;
  let duration: number;
  if (version === 1) {
    if (v.byteLength < 32) return null;
    timescale = v.getUint32(20);
    duration = v.getUint32(24) * 2 ** 32 + v.getUint32(28);
  } else {
    timescale = v.getUint32(12);
    duration = v.getUint32(16);
  }
  if (!timescale || duration === 0xffffffff) return null;
  return duration / timescale;
}

async function aviDuration(f: SliceSource): Promise<number | null> {
  // RIFF....AVI LIST....hdrl avih.... <dwMicroSecPerFrame> <dwMaxBytesPerSec> <dwPaddingGranularity> <dwFlags> <dwTotalFrames>
  const v = await read(f, 0, 64);
  if (!v || v.byteLength < 56) return null;
  if (fourcc(v, 0) !== 'RIFF' || fourcc(v, 8) !== 'AVI ' || fourcc(v, 12) !== 'LIST' || fourcc(v, 20) !== 'hdrl' || fourcc(v, 24) !== 'avih') return null;
  const usPerFrame = v.getUint32(32, true);
  const frames = v.getUint32(48, true);
  if (!usPerFrame || !frames) return null;
  return (usPerFrame * frames) / 1e6;
}

/**
 * Длительность в секундах или null (формат не поддержан, файл битый).
 * Duration in seconds, or null (unsupported format, broken file).
 */
export async function videoDurationSeconds(f: SliceSource, name: string): Promise<number | null> {
  const ext = (name.match(/\.[^./\\]+$/)?.[0] || '').toLowerCase();
  try {
    if (ext === '.mp4' || ext === '.m4v' || ext === '.mov') return await mp4Duration(f);
    if (ext === '.avi') return await aviDuration(f);
  } catch {
    return null;
  }
  return null;
}

/** Форматы, у которых длительность читается. / Formats whose duration is read. */
export const DURATION_EXTS: ReadonlySet<string> = new Set(['.mp4', '.m4v', '.mov', '.avi']);

/** «1:05» для показа. / "1:05" for display. */
export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return '?';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Перенос нативных файлов не читает байты в окно (утечка blob_storage / Out of Memory).
// Carrying native files reads no bytes into the window (blob_storage leak / Out of Memory).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carryOneFile, emptyLooseResult } from './setupCarry.ts';
import { copyFileHandle, openLazyFile } from './diskFile.ts';

class DiskFile {
  readonly __aegisNativeFs = true;
  readonly kind = 'file' as const;
  path: string;
  name: string;
  size: number;
  constructor(path: string, name: string, size: number) {
    this.path = path;
    this.name = name;
    this.size = size;
  }
  get known() {
    return { size: this.size };
  }
  async getFile(): Promise<File> {
    throw new Error('getFile must not be called for disk files');
  }
  async getLazyFile() {
    return { name: this.name, size: this.size };
  }
}

class DiskDir {
  readonly __aegisNativeFs = true;
  readonly kind = 'directory' as const;
  files = new Map<string, DiskFile>();
  path: string;
  constructor(path: string) {
    this.path = path;
  }
  async getFileHandle(name: string) {
    const f = this.files.get(name);
    if (!f) throw Object.assign(new Error('nf'), { name: 'NotFoundError' });
    return f;
  }
  async *values() {
    yield* this.files.values();
  }
}

function mockFetch(sameAnswer: boolean) {
  const calls: string[] = [];
  (globalThis as any).fetch = async (url: string) => {
    calls.push(decodeURIComponent(url));
    const body = url.includes('/same?') ? { ok: true, same: sameAnswer } : { ok: true };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return calls;
}

test('carryOneFile: new disk file is copied by Go', async () => {
  const calls = mockFetch(false);
  const dir = new DiskDir('C:\\lib\\media\\psx\\manuals');
  const res = emptyLooseResult();
  await carryOneFile(new DiskFile('D:\\old\\x.pdf', 'x.pdf', 10), dir, 'FF7.pdf', 'keep_old', res);
  assert.equal(res.copied, 1);
  assert.deepEqual(calls, ['/api/native/vfs/copy?from=D:\\old\\x.pdf&to=C:\\lib\\media\\psx\\manuals\\FF7.pdf']);
});

test('carryOneFile: identical file compared on disk, not copied', async () => {
  const calls = mockFetch(true);
  const dir = new DiskDir('/lib/maps');
  dir.files.set('a.png', new DiskFile('/lib/maps/a.png', 'a.png', 5));
  const res = emptyLooseResult();
  await carryOneFile(new DiskFile('/old/a.png', 'a.png', 5), dir, 'a.png', 'replace', res);
  assert.equal(res.same, 1);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith('/api/native/vfs/same?a=/old/a.png&b=/lib/maps/a.png'));
});

test('carryOneFile: different file, keep_both copies under a new name', async () => {
  const calls = mockFetch(false);
  const dir = new DiskDir('/lib/maps');
  dir.files.set('a.png', new DiskFile('/lib/maps/a.png', 'a.png', 5));
  const res = emptyLooseResult();
  await carryOneFile(new DiskFile('/old/a.png', 'a.png', 6), dir, 'a.png', 'keep_both', res);
  assert.equal(res.keptBoth, 1);
  assert.ok(calls[1].startsWith('/api/native/vfs/copy?from=/old/a.png&to=/lib/maps/a'), calls[1]);
  assert.ok(!calls[1].endsWith('/lib/maps/a.png'), calls[1]);
});

test('openLazyFile and copyFileHandle fall back for browser handles', async () => {
  const written: any[] = [];
  const src = { kind: 'file', name: 'b.png', getFile: async () => new File([new Uint8Array([1, 2])], 'b.png') };
  const dir = {
    getFileHandle: async () => ({
      createWritable: async () => ({ write: async (d: any) => written.push(d), close: async () => {}, abort: async () => {} }),
    }),
  };
  assert.equal((await openLazyFile(src)).size, 2);
  await copyFileHandle(src, dir, 'c.png');
  assert.equal(written.length, 1);
});

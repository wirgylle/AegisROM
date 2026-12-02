// Папка в памяти с API как у FileSystemDirectoryHandle — только для тестов ядра.
// In-memory FileSystemDirectoryHandle look-alike, for core tests only.
export class MemFile {
  kind = 'file' as const;
  data = new Uint8Array();
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getFile() {
    return new File([this.data as BlobPart], this.name);
  }
  async createWritable() {
    const chunks: Uint8Array[] = [];
    return {
      write: async (d: ArrayBuffer | Uint8Array | Blob | string) => {
        if (typeof d === 'string') chunks.push(new TextEncoder().encode(d));
        else if (d instanceof Blob) chunks.push(new Uint8Array(await d.arrayBuffer()));
        else chunks.push(d instanceof Uint8Array ? d : new Uint8Array(d));
      },
      close: async () => {
        const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
        let o = 0;
        for (const c of chunks) {
          out.set(c, o);
          o += c.length;
        }
        this.data = out;
      },
    };
  }
}

export class MemDir {
  kind = 'directory' as const;
  entries = new Map<string, MemDir | MemFile>();
  parent: MemDir | null = null;
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new Error('NotFoundError');
      const d = new MemDir(name);
      d.parent = this;
      this.entries.set(name, (e = d));
    }
    if (!(e instanceof MemDir)) throw new Error('TypeMismatchError');
    return e;
  }
  async getFileHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new Error('NotFoundError');
      this.entries.set(name, (e = new MemFile(name)));
    }
    if (!(e instanceof MemFile)) throw new Error('TypeMismatchError');
    return e;
  }
  async removeEntry(name: string) {
    if (!this.entries.delete(name)) throw new Error('NotFoundError');
  }
  async *values() {
    yield* this.entries.values();
  }
  async isSameEntry(other: unknown) {
    return other === this;
  }
  async resolve(other: MemDir): Promise<string[] | null> {
    const path: string[] = [];
    for (let cur: MemDir | null = other; cur; cur = cur.parent) {
      if (cur === this) return path.reverse();
      path.push(cur.name);
    }
    return null;
  }
}


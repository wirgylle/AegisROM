// Группировка ромов по папке на диске. Объекты папок (FileSystemDirectoryHandle) для одной и той же
// папки бывают разными: getDirectoryHandle на каждый ром даёт новый объект. Map по объекту тогда
// делит одну папку на тысячи групп, и gamelist.xml переписывается по разу на каждый ром.
// Groups ROMs by folder on disk. Two handle objects can point at the same folder (getDirectoryHandle
// per ROM returns a fresh object), so a Map keyed by the object splits one folder into thousands of
// groups and gamelist.xml gets rewritten once per ROM.

async function sameDir(a: any, b: any): Promise<boolean> {
  if (!a || !b) return false;
  if (a === b) return true;
  try {
    if (typeof a.isSameEntry === 'function') return Boolean(await a.isSameEntry(b));
  } catch {}
  return false;
}

export async function groupByDirHandle<T>(
  items: T[],
  dirOf: (item: T) => any
): Promise<Array<[any, T[]]>> {
  const groups: Array<[any, T[]]> = [];
  const byObject = new Map<any, T[]>();
  for (const item of items) {
    const h = dirOf(item);
    if (!h) continue;
    let list = byObject.get(h);
    if (!list) {
      for (const [other, l] of groups) {
        if (await sameDir(other, h)) {
          list = l;
          break;
        }
      }
      if (!list) {
        list = [];
        groups.push([h, list]);
      }
      byObject.set(h, list);
    }
    list.push(item);
  }
  return groups;
}

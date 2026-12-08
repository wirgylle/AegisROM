/**
 * Обрабатывает элементы по n одновременно, сохраняя порядок результатов.
 * shouldStop проверяется перед каждым новым элементом: начатые доделываются, новые не берутся.
 * Возвращает результаты (undefined для невзятых) и сколько элементов обработано.
 *
 * Processes items n at a time, keeping result order. shouldStop is checked before each new item:
 * started ones finish, no new ones are taken. Returns the results (undefined for items not taken)
 * and how many items were processed.
 */
export async function runPool<T, R>(
  items: readonly T[],
  n: number,
  fn: (item: T, index: number) => Promise<R>,
  opts: { shouldStop?: () => boolean; onDone?: (done: number, index: number) => void } = {}
): Promise<{ results: Array<R | undefined>; done: number; stopped: boolean }> {
  const results: Array<R | undefined> = new Array(items.length);
  let next = 0;
  let done = 0;
  let stopped = false;
  const worker = async () => {
    for (;;) {
      if (opts.shouldStop?.()) {
        stopped = true;
        return;
      }
      const i = next++;
      if (i >= items.length) return;
      try {
        results[i] = await fn(items[i], i);
      } finally {
        done++;
        opts.onDone?.(done, i);
      }
    }
  };
  const width = Math.max(1, Math.min(Math.floor(n) || 1, items.length));
  await Promise.all(Array.from({ length: width }, worker));
  return { results, done, stopped };
}

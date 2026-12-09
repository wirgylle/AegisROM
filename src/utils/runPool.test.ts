import test from 'node:test';
import assert from 'node:assert/strict';
import { runPool } from './runPool.ts';

test('runPool keeps order and limits parallelism', async () => {
  let active = 0;
  let peak = 0;
  const items = Array.from({ length: 20 }, (_, i) => i);
  const { results, done, stopped } = await runPool(items, 4, async (x) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, (x * 7) % 5));
    active--;
    return x * 2;
  });
  assert.deepEqual(results, items.map((x) => x * 2));
  assert.equal(done, 20);
  assert.equal(stopped, false);
  assert.ok(peak <= 4 && peak > 1);
});

test('runPool stops taking new items', async () => {
  let stop = false;
  const { results, done, stopped } = await runPool(
    Array.from({ length: 50 }, (_, i) => i),
    3,
    async (x) => {
      if (x === 10) stop = true;
      await new Promise((r) => setTimeout(r, 1));
      return x;
    },
    { shouldStop: () => stop }
  );
  assert.equal(stopped, true);
  assert.ok(done < 50 && done >= 11);
  assert.equal(results.filter((r) => r !== undefined).length, done);
});

test('runPool with no items', async () => {
  const r = await runPool([], 4, async () => 1);
  assert.equal(r.done, 0);
});

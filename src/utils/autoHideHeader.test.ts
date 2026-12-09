import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextHeaderHidden } from './autoHideHeader.ts';

const base = { headerBottom: 300, hidden: false, pinned: false };

test('шапка видна, пока не прокрутили ниже неё / shown above its own bottom', () => {
  assert.equal(nextHeaderHidden({ ...base, y: 250, lastY: 100 }), false);
  assert.equal(nextHeaderHidden({ ...base, hidden: true, y: 200, lastY: 260 }), false);
});

test('вниз прячет, вверх показывает / down hides, up shows', () => {
  assert.equal(nextHeaderHidden({ ...base, y: 800, lastY: 700 }), true);
  assert.equal(nextHeaderHidden({ ...base, hidden: true, y: 760, lastY: 800 }), false);
});

test('дрожание не меняет состояние / jitter keeps the state', () => {
  assert.equal(nextHeaderHidden({ ...base, hidden: true, y: 803, lastY: 800 }), true);
  assert.equal(nextHeaderHidden({ ...base, hidden: false, y: 797, lastY: 800 }), false);
});

test('фокус в шапке не даёт спрятать / focus pins it', () => {
  assert.equal(nextHeaderHidden({ ...base, pinned: true, y: 900, lastY: 700 }), false);
});

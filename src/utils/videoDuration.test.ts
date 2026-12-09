import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, videoDurationSeconds } from './videoDuration.ts';
import { fakeMp4 } from './videoDuration.fixture.ts';

test('videoDurationSeconds: MP4 v0 и v1, moov после mdat', async () => {
  assert.equal(await videoDurationSeconds(new Blob([fakeMp4(30, 5000) as BlobPart]), 'a.mp4'), 30);
  assert.equal(await videoDurationSeconds(new Blob([fakeMp4(12.5, 10, 1) as BlobPart]), 'a.MOV'), 12.5);
});

test('videoDurationSeconds: AVI по avih', async () => {
  const b = new Uint8Array(64);
  const v = new DataView(b.buffer);
  const tag = (at: number, s: string) => b.set(new TextEncoder().encode(s), at);
  tag(0, 'RIFF');
  tag(8, 'AVI ');
  tag(12, 'LIST');
  tag(20, 'hdrl');
  tag(24, 'avih');
  v.setUint32(32, 40000, true); // 25 fps
  v.setUint32(48, 250, true);
  assert.equal(await videoDurationSeconds(new Blob([b as BlobPart]), 'x.avi'), 10);
});

test('videoDurationSeconds: мусор и webm — null', async () => {
  assert.equal(await videoDurationSeconds(new Blob([new Uint8Array(40) as BlobPart]), 'a.mp4'), null);
  assert.equal(await videoDurationSeconds(new Blob([fakeMp4(5) as BlobPart]), 'a.webm'), null);
  assert.equal(formatDuration(65.4), '1:05');
  assert.equal(formatDuration(null), '?');
});

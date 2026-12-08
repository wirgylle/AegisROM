// Фоновая операция «Дубли медиа»: план и удаление идут вне окна (как «Упорядочить медиа»),
// окно можно закрыть. / Background "Media duplicates" run: plan and delete live outside the window.

import { useSyncExternalStore } from 'react';
import {
  applyMediaDedup,
  planMediaDedup,
  type DedupApplyResult,
  type DedupFile,
  type DedupItem,
  type DedupOptions,
  type DedupPlan,
} from './mediaDedup';

export type DedupPhase = 'idle' | 'planning' | 'planned' | 'applying' | 'done' | 'stopped' | 'error';

export interface DedupRunState {
  phase: DedupPhase;
  stage: 'walk' | 'compare' | '';
  done: number;
  total: number;
  current: string;
  plan: DedupPlan | null;
  result: DedupApplyResult | null;
  error: string;
}

const INITIAL: DedupRunState = { phase: 'idle', stage: '', done: 0, total: 0, current: '', plan: null, result: null, error: '' };

let state: DedupRunState = INITIAL;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();
let lastEmit = 0;
function set(patch: Partial<DedupRunState>, force = true) {
  state = { ...state, ...patch };
  const now = Date.now();
  if (!force && now - lastEmit < 150) return;
  lastEmit = now;
  listeners.forEach((l) => l());
}

export const getDedupRun = () => state;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useDedupRun(): DedupRunState {
  return useSyncExternalStore(subscribe, getDedupRun, getDedupRun);
}
export const isDedupBusy = (s: DedupRunState = state) => s.phase === 'planning' || s.phase === 'applying';
const isAbort = (e: unknown) => (e as any)?.name === 'AbortError';

export async function startDedupPlan(opts: Omit<DedupOptions, 'signal' | 'onProgress'>): Promise<void> {
  if (isDedupBusy()) return;
  controller = new AbortController();
  set({ ...INITIAL, phase: 'planning', stage: 'walk' });
  try {
    const plan = await planMediaDedup({
      ...opts,
      signal: controller.signal,
      onProgress: (p) => set({ stage: p.stage, done: p.done, total: p.total, current: p.current || '' }, false),
    });
    set({ phase: 'planned', plan, current: '' });
  } catch (e) {
    if (isAbort(e)) set({ phase: 'stopped', current: '' });
    else set({ phase: 'error', error: String((e as any)?.message || e), current: '' });
  } finally {
    controller = null;
  }
}

export async function startDedupApply(
  items: DedupItem[],
  opts: { trash?: (paths: string[]) => Promise<{ ok: boolean }>; pathOf?: (f: DedupFile) => string | null }
): Promise<void> {
  if (isDedupBusy() || items.length === 0) return;
  controller = new AbortController();
  set({ phase: 'applying', done: 0, total: items.length, current: '', result: null });
  try {
    const result = await applyMediaDedup(items, {
      ...opts,
      signal: controller.signal,
      onProgress: (done, total) => set({ done, total }, false),
    });
    set({ phase: controller.signal.aborted ? 'stopped' : 'done', result, plan: null });
  } catch (e) {
    set({ phase: 'error', error: String((e as any)?.message || e) });
  } finally {
    controller = null;
  }
}

export const stopDedupRun = () => controller?.abort();
export function resetDedupRun(): void {
  if (!isDedupBusy()) set({ ...INITIAL });
}

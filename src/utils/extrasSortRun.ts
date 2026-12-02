// Фоновая операция «Разбор доп. файлов»: план и применение идут вне окна инструмента,
// окно можно закрыть и открыть снова — состояние и прогресс остаются.
// Background "Extras sort" run: the plan and apply live outside the tool window, so it can be
// closed and reopened without losing state or progress.

import { useSyncExternalStore } from 'react';
import {
  applyExtrasSort,
  markExistingState,
  planExtrasSort,
  type ExtrasApplyOptions,
  type ExtrasApplyResult,
  type ExtrasDest,
  type ExtrasPlan,
  type ExtrasPlanOptions,
} from './extrasSort';

export type ExtrasPhase = 'idle' | 'planning' | 'planned' | 'applying' | 'done' | 'stopped' | 'error';

export interface ExtrasRunState {
  phase: ExtrasPhase;
  sourceName: string;
  done: number;
  total: number;
  current: string;
  plan: ExtrasPlan | null;
  result: ExtrasApplyResult | null;
  error: string;
}

const INITIAL: ExtrasRunState = {
  phase: 'idle',
  sourceName: '',
  done: 0,
  total: 0,
  current: '',
  plan: null,
  result: null,
  error: '',
};

let state: ExtrasRunState = INITIAL;
let stopFlag = false;
let lastDest: ExtrasDest | null = null;
const listeners = new Set<() => void>();
let lastEmit = 0;

function set(patch: Partial<ExtrasRunState>, force = true) {
  state = { ...state, ...patch };
  const now = Date.now();
  if (!force && now - lastEmit < 150) return;
  lastEmit = now;
  listeners.forEach((l) => l());
}

export const getExtrasRun = () => state;
export function useExtrasRun(): ExtrasRunState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getExtrasRun,
    getExtrasRun
  );
}
export const isExtrasBusy = (s: ExtrasRunState = state) => s.phase === 'planning' || s.phase === 'applying';
export const stopExtrasRun = () => {
  stopFlag = true;
};
export const resetExtrasRun = () => {
  if (!isExtrasBusy()) set({ ...INITIAL });
};

/** Обходит источник и строит план с отметкой «уже на месте». / Walks the source and builds the plan. */
export async function startExtrasPlan(
  source: any,
  opts: Omit<ExtrasPlanOptions, 'shouldStop' | 'onProgress'>,
  dest: ExtrasDest
): Promise<void> {
  if (isExtrasBusy()) return;
  stopFlag = false;
  lastDest = dest;
  set({ ...INITIAL, phase: 'planning', sourceName: source?.name || '' });
  try {
    let plan = await planExtrasSort(source, {
      ...opts,
      shouldStop: () => stopFlag,
      onProgress: (files, current) => set({ done: files, current }, false),
    });
    if (stopFlag) {
      set({ phase: 'stopped', current: '' });
      return;
    }
    set({ current: '', done: 0, total: plan.items.filter((i) => i.target).length });
    plan = await markExistingState(plan, dest, () => stopFlag, (done, total) => set({ done, total }, false));
    set({ phase: stopFlag ? 'stopped' : 'planned', plan, current: '' });
  } catch (e) {
    set({ phase: 'error', error: String((e as any)?.message || e), current: '' });
  }
}

/** Применяет план. / Applies the plan. */
export async function startExtrasApply(opts: Omit<ExtrasApplyOptions, 'shouldStop' | 'onItem'>): Promise<ExtrasApplyResult | null> {
  const plan = state.plan;
  if (!plan || !lastDest || isExtrasBusy()) return null;
  stopFlag = false;
  set({ phase: 'applying', done: 0, total: 0, current: '', result: null });
  try {
    const result = await applyExtrasSort(plan, lastDest, {
      ...opts,
      shouldStop: () => stopFlag,
      onItem: (done, total, rel) => set({ done, total, current: rel }, false),
    });
    set({ phase: stopFlag ? 'stopped' : 'done', result, current: '' });
    return result;
  } catch (e) {
    set({ phase: 'error', error: String((e as any)?.message || e), current: '' });
    return null;
  }
}

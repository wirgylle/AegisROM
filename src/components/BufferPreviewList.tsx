import React, { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { BufferRomPreviewItem } from '../types/aegis';
import {
  BUFFER_EXISTING_POLICIES,
  type BufferActionKind,
  type BufferExistingPolicy,
} from '../utils/bufferConflicts';

// Предпросмотр разбора буфера: итоги по действиям, выбор для совпадений с библиотекой,
// полный список (без обрезки) и подтверждение замены перед запуском.
// Buffer sorting preview: totals per action, the choice for library matches,
// the full list (no cut-off) and a replace confirmation before the run.

const KIND_ORDER: BufferActionKind[] = [
  'sort',
  'replace',
  'keep_both',
  'keep_old',
  'copy_rename',
  'quarantine',
  'junk_move',
  'junk_delete',
];

const KIND_TONE: Record<BufferActionKind, string> = {
  sort: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  replace: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  keep_both: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  keep_old: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  copy_rename: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  quarantine: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  junk_move: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  junk_delete: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
};

const selectCls =
  'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 font-semibold text-[11px]';

export interface BufferPreviewListProps {
  items: BufferRomPreviewItem[];
  totals: Partial<Record<BufferActionKind, number>>;
  folderLabel: string;
  policy: BufferExistingPolicy;
  onChangePolicy?: (p: BufferExistingPolicy) => void;
  onChangeItemPolicy?: (id: string, p: BufferExistingPolicy) => void;
}

export function BufferPreviewList({
  items,
  totals,
  folderLabel,
  policy,
  onChangePolicy,
  onChangeItemPolicy,
}: BufferPreviewListProps) {
  const { t, tf } = useI18n();
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [query, setQuery] = useState('');

  const conflictCount = useMemo(() => items.filter((i) => i.existingPath).length, [items]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!onlyConflicts || i.existingPath) &&
        (!q ||
          i.originalFileName.toLowerCase().includes(q) ||
          i.proposedFileName.toLowerCase().includes(q))
    );
  }, [items, onlyConflicts, query]);

  const tabCls = (on: boolean) =>
    `px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
      on
        ? 'bg-accent text-white'
        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
    }`;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
      <div className="bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {t('tools.comb.previewTitle')} ({items.length})
        </span>
        <span className="text-[11px] font-mono text-slate-500 truncate max-w-full">{folderLabel}</span>
      </div>

      {items.length > 0 && (
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          {/* Итоги: сколько ромов получит каждое действие. / Totals: how many ROMs get each action. */}
          <div className="flex flex-wrap gap-1.5" data-buf="totals">
            {KIND_ORDER.filter((k) => totals[k]).map((k) => (
              <span key={k} className={`text-[11px] font-bold px-2 py-0.5 rounded ${KIND_TONE[k]}`}>
                {t(`buf.kind.${k}`)}: {totals[k]}
              </span>
            ))}
          </div>

          {conflictCount > 0 && (
            <div className="flex flex-col gap-1">
              <label className="flex flex-wrap items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                <span>{t('buf.existingLabel')}</span>
                <select
                  data-buf="policy"
                  value={policy}
                  onChange={(e) => onChangePolicy?.(e.target.value as BufferExistingPolicy)}
                  className={selectCls}
                >
                  {BUFFER_EXISTING_POLICIES.map((p) => (
                    <option key={p} value={p}>
                      {t(`buf.policy.${p}`)}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{t('buf.existingHint')}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={tabCls(!onlyConflicts)} onClick={() => setOnlyConflicts(false)}>
              {tf('buf.filterAll', { count: items.length })}
            </button>
            {conflictCount > 0 && (
              <button
                type="button"
                data-buf="conflicts"
                className={tabCls(onlyConflicts)}
                onClick={() => setOnlyConflicts(true)}
              >
                {tf('buf.filterConflicts', { count: conflictCount })}
              </button>
            )}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('buf.search')}
              className="ml-auto min-w-[160px] flex-1 max-w-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1"
            />
          </div>
        </div>
      )}

      {/* Весь список, без обрезки: строки вне экрана браузер не рисует (content-visibility).
          The whole list, no cut-off: off-screen rows are skipped by the browser (content-visibility). */}
      <div className="max-h-[min(60vh,28rem)] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs" data-buf="list">
        {items.length === 0 ? (
          <div className="p-4 text-center text-slate-500">{t('tools.comb.previewEmpty')}</div>
        ) : shown.length === 0 ? (
          <div className="p-4 text-center text-slate-500">{t('buf.nothingFound')}</div>
        ) : (
          shown.map((item) => (
            <div
              key={item.id}
              className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 40px' } as React.CSSProperties}
            >
              <div className="min-w-0 flex-1 font-mono truncate text-rose-600 dark:text-rose-400" title={item.originalFileName}>
                {item.originalFileName}
              </div>
              <span className="text-slate-400 shrink-0">→</span>
              <div
                className={`min-w-0 flex-[1.4] font-mono font-bold truncate ${
                  item.isDuplicateOrJunk ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
                title={`${item.targetFolderRelPath}/${item.proposedFileName}`}
              >
                {item.targetFolderRelPath}/{item.proposedFileName}
              </div>
              {item.existingPath && item.existingPolicy ? (
                <select
                  value={item.existingPolicy}
                  onChange={(e) => onChangeItemPolicy?.(item.id, e.target.value as BufferExistingPolicy)}
                  className={`${selectCls} shrink-0`}
                  aria-label={t('buf.existingLabel')}
                >
                  {BUFFER_EXISTING_POLICIES.map((p) => (
                    <option key={p} value={p}>
                      {t(`buf.kind.${p}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${KIND_TONE[item.actionKind]}`}>
                  {item.actionLabel}
                </span>
              )}
              {item.existingPath && (
                <div className="basis-full text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate" title={item.existingPath}>
                  {tf('buf.inLibrary', { path: item.existingPath })}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** Кнопка запуска: при заменах сначала просит подтверждение. / Run button: asks to confirm when anything is replaced. */
export function BufferRunButton({
  replaceCount,
  disabled,
  onRun,
}: {
  replaceCount: number;
  disabled?: boolean;
  onRun?: () => void;
}) {
  const { t, tf } = useI18n();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="flex-1 min-w-[240px] rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs space-y-2" data-buf="confirm">
        <div className="text-rose-900 dark:text-rose-200 font-semibold">
          {tf('buf.confirmReplace', { count: replaceCount })}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              onRun?.();
            }}
            className="bg-rose-600 hover:bg-rose-700 text-white py-1.5 px-3 rounded-lg font-bold cursor-pointer"
          >
            {t('buf.confirmYes')}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 py-1.5 px-3 rounded-lg font-bold cursor-pointer"
          >
            {t('buf.confirmNo')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      data-tool="runBuffer"
      type="button"
      onClick={() => (replaceCount > 0 ? setConfirming(true) : onRun?.())}
      disabled={disabled}
      className="bg-accent hover:bg-accent-hover text-white flex-1 min-w-[240px] py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
    >
      <Play className="w-4 h-4 fill-white shrink-0" />
      <span>{t('tools.comb.runBuffer')}</span>
    </button>
  );
}

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, FolderOpen, GitCompare, RefreshCw, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { SavedBuildRecord } from '../types/aegis';
import { pickerStartIn } from '../utils/storageLayout';
import {
  BUILD_UPDATE_GROUPS,
  canApply,
  summarizeBuildUpdate,
  type BuildUpdateEntry,
  type BuildUpdateGroup,
  type BuildUpdateReason,
} from '../utils/buildUpdate';

// Окно «Обновить сборку из библиотеки»: папка сборки на флешке → проверка → план по группам →
// запись только отмеченного. Само окно ничего не пишет, запись делает onApply.
// "Update build from library" window: the build folder on the card → check → plan by groups →
// only ticked items are written. The window writes nothing; onApply does the writing.

export interface BuildUpdateScanResult {
  entries: BuildUpdateEntry[];
  /** Сколько игр сборки нашлось на флешке. / How many build games were found on the card. */
  onCard: number;
  total: number;
  wantMedia: boolean;
  wantGamelist: boolean;
  /** У сборки есть список игр библиотеки на момент записи. / The build has the library list from write time. */
  hasKnownIds: boolean;
}

interface BuildUpdateModalProps {
  build: SavedBuildRecord;
  profileName: string;
  onScan: (root: any, onProgress: (done: number, total: number) => void) => Promise<BuildUpdateScanResult>;
  onApply: (root: any, entries: BuildUpdateEntry[]) => void;
  onClose: () => void;
}

const PAGE = 100;

const GROUP_STYLE: Record<BuildUpdateGroup, string> = {
  new: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300',
  changed: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300',
  missing: 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300',
  refresh: 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300',
  older: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  gone: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
};

export const BuildUpdateModal: React.FC<BuildUpdateModalProps> = ({ build, profileName, onScan, onApply, onClose }) => {
  const { t, tf } = useI18n();
  const [root, setRoot] = useState<any>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<BuildUpdateScanResult | null>(null);
  const [entries, setEntries] = useState<BuildUpdateEntry[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ new: true, changed: true, missing: true, refresh: false });
  const [shown, setShown] = useState<Record<string, number>>({});

  const scanning = progress !== null && result === null;
  const summary = useMemo(() => summarizeBuildUpdate(entries), [entries]);
  const byGroup = useMemo(() => {
    const m = new Map<BuildUpdateGroup, BuildUpdateEntry[]>();
    for (const e of entries) {
      const list = m.get(e.group);
      if (list) list.push(e);
      else m.set(e.group, [e]);
    }
    return m;
  }, [entries]);

  const pickAndScan = async () => {
    const win = window as any;
    if (typeof win.showDirectoryPicker !== 'function') {
      setError(t('bu.noPicker'));
      return;
    }
    let handle: any;
    try {
      handle = await win.showDirectoryPicker(pickerStartIn('export', { mode: 'readwrite' }));
    } catch (err: any) {
      if (err?.name !== 'AbortError') setError(String(err?.message || err));
      return;
    }
    setError('');
    setRoot(handle);
    setResult(null);
    setEntries([]);
    setShown({});
    setProgress({ done: 0, total: build.items.length });
    try {
      const r = await onScan(handle, (done, total) => setProgress({ done, total }));
      setResult(r);
      setEntries(r.entries);
    } catch (err: any) {
      setError(String(err?.message || err));
      setProgress(null);
    }
  };

  const reasonText = (r: BuildUpdateReason): string => {
    switch (r.code) {
      case 'info':
        return tf('bu.reason.info', { tags: r.tags.map((x) => t(`bu.tag.${x}`, x)).join(', ') });
      case 'media':
        return tf('bu.reason.media', { kinds: r.kinds.map((k) => t(`bu.kind.${k}`, k)).join(', ') });
      case 'noEntry':
        return t('bu.reason.noEntry');
      default: {
        const { code, ...vars } = r as any;
        return tf(`bu.reason.${code}`, vars);
      }
    }
  };

  const setSelected = (ids: Set<string>, value: boolean) =>
    setEntries((prev) => prev.map((e) => (ids.has(e.id) && canApply(e) ? { ...e, selected: value } : e)));

  const folderName = root?.name || '';
  const expected = build.exportFolderName || '';
  const wrongFolder = Boolean(result && result.total > 0 && result.onCard === 0);
  const otherName = Boolean(result && !wrongFolder && expected && folderName && expected !== folderName);
  const nothing = Boolean(result && entries.every((e) => e.group === 'gone'));

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4" data-modal="build-update">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-xs">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitCompare className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                {tf('bu.title', { name: build.name })}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {tf('bu.subtitle', { profile: profileName, games: build.items.length })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('bu.close')}
            className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40 dark:bg-slate-950/40">
          {!result && !scanning && (
            <div className="py-6 sm:py-10 text-center space-y-3 max-w-lg mx-auto">
              <FolderOpen className="w-10 h-10 text-blue-500 mx-auto" />
              <p className="text-[12px] text-slate-700 dark:text-slate-300 leading-relaxed">{t('bu.pickHint')}</p>
              {expected && <p className="text-[11px] font-mono text-slate-500">{tf('bu.lastFolder', { folder: expected })}</p>}
              <button
                type="button"
                onClick={pickAndScan}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>{t('bu.pickBtn')}</span>
              </button>
            </div>
          )}

          {scanning && progress && (
            <div className="py-10 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-blue-500 mx-auto animate-spin" />
              <div className="font-bold text-slate-800 dark:text-slate-200">
                {tf('bu.checking', { done: progress.done, total: progress.total })}
              </div>
              <div className="h-1.5 max-w-sm mx-auto rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600"
                  style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300">
              {error}
            </div>
          )}

          {result && (
            <>
              {wrongFolder && (
                <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{tf('bu.wrongFolder', { folder: folderName, expected: expected || '—' })}</span>
                </div>
              )}
              {otherName && (
                <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400">
                  {tf('bu.otherFolderName', { folder: folderName, expected })}
                </div>
              )}
              {!result.hasKnownIds && (summary.counts.older > 0 || summary.counts.new > 0) && (
                <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400">
                  {t('bu.legacyNote')}
                </div>
              )}

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tf('bu.checks', {
                  media: result.wantMedia ? t('bu.checksMedia') : '',
                  gamelist: result.wantGamelist ? t('bu.checksGamelist') : '',
                })}{' '}
                {t('bu.checksNote')}
              </div>

              {nothing && (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">{t('bu.allGood')}</div>
                </div>
              )}

              {BUILD_UPDATE_GROUPS.map((group) => {
                const list = byGroup.get(group);
                if (!list || list.length === 0) return null;
                const isOpen = open[group] ?? false;
                const limit = shown[group] || PAGE;
                const applicable = list.filter(canApply);
                const selectedInGroup = applicable.filter((e) => e.selected).length;
                return (
                  <div key={group} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" data-group={group}>
                    <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setOpen((o) => ({ ...o, [group]: !isOpen }))}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        {isOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                        <span className="font-extrabold text-slate-900 dark:text-slate-100">{t(`bu.group.${group}`)}</span>
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${GROUP_STYLE[group]}`}>
                          {applicable.length > 0 ? `${selectedInGroup} / ${list.length}` : list.length}
                        </span>
                      </button>
                      {applicable.length > 0 && (
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelected(new Set(list.map((e) => e.id)), true)}
                            className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {t('bu.selectGroup')}
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setSelected(new Set(list.map((e) => e.id)), false)}
                            className="font-bold text-slate-500 hover:underline cursor-pointer"
                          >
                            {t('bu.unselectGroup')}
                          </button>
                        </div>
                      )}
                    </div>
                    {isOpen && (
                      <div className="border-t border-slate-100 dark:border-slate-800">
                        <p className="px-3 pt-2 text-[11px] text-slate-500 dark:text-slate-400">{t(`bu.group.${group}Hint`)}</p>
                        <ul className="p-2 space-y-1">
                          {list.slice(0, limit).map((e) => {
                            const ok = canApply(e);
                            return (
                              <li key={e.id} className="flex items-start gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                <input
                                  type="checkbox"
                                  checked={ok && e.selected}
                                  disabled={!ok}
                                  onChange={() => setSelected(new Set([e.id]), !e.selected)}
                                  className="w-4 h-4 mt-0.5 accent-blue-600 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white font-mono font-bold text-[10px]">
                                      {e.consoleShort}
                                    </span>
                                    <span className="font-bold text-slate-900 dark:text-slate-100 break-words">{e.title}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400 break-words">
                                    {e.reasons.map(reasonText).join(' · ')}
                                  </div>
                                  {e.apply === 'full' && !e.hasFile && (
                                    <div className="text-[11px] text-amber-700 dark:text-amber-400">{t('bu.noFile')}</div>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        {list.length > limit && (
                          <div className="px-3 pb-2.5">
                            <button
                              type="button"
                              onClick={() => setShown((s) => ({ ...s, [group]: limit + PAGE }))}
                              className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {tf('bu.more', { count: Math.min(PAGE, list.length - limit) })}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            {result ? tf('bu.footer', { full: summary.selectedFull, refresh: summary.selectedRefresh }) : ''}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {result && (
              <button
                type="button"
                onClick={pickAndScan}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
              >
                {t('bu.recheck')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
            >
              {t('bu.close')}
            </button>
            <button
              type="button"
              disabled={!result || summary.selectedFull + summary.selectedRefresh === 0}
              onClick={() => root && onApply(root, entries)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t('bu.apply')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

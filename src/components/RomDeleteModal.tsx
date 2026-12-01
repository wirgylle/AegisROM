import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Database, HardDrive, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { UnifiedGameRow } from './FigmaConceptStudio';
import {
  DELETE_CATEGORIES,
  categoryOf,
  formatBytes,
  summarizePlan,
  type DeleteCategory,
  type DeletePlan,
  type RomDeleteApi,
  type RomDeleteRunSummary,
} from '../utils/romDelete';

// Окно удаления игр: «Убрать только из базы» (по умолчанию) или «Удалить насовсем» с перечнем файлов.
// The game deletion window: "Remove from the library only" (default) or "Delete for good" with the file list.

interface RomDeleteModalProps {
  rows: UnifiedGameRow[];
  /** Все записи баз: что остаётся (для защиты общих файлов). / Every record: what stays (shared files guard). */
  allRows: UnifiedGameRow[];
  api: RomDeleteApi;
  /** Убрать записи из базы. / Remove the records from the database. */
  onRemoveRows: (ids: string[]) => void;
  onClose: () => void;
  onDone?: () => void;
}

type Phase = 'choose' | 'running' | 'done';

const OPTIONAL: DeleteCategory[] = ['media', 'manual', 'saves', 'copies', 'patches'];

export const RomDeleteModal: React.FC<RomDeleteModalProps> = ({ rows, allRows, api, onRemoveRows, onClose, onDone }) => {
  const { t, tf } = useI18n();
  const [mode, setMode] = useState<'db' | 'disk'>('db');
  const [plan, setPlan] = useState<DeletePlan | null>(null);
  const [planErr, setPlanErr] = useState('');
  const [planning, setPlanning] = useState(false);
  const [enabled, setEnabled] = useState<Set<DeleteCategory>>(() => new Set(OPTIONAL));
  const [confirmed, setConfirmed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<Phase>('choose');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ text: string; failed: string; ok: boolean } | null>(null);
  const planReq = useRef(0);

  const one = rows.length === 1;

  // План строится при первом выборе «насовсем». / The plan is built on the first "for good" pick.
  useEffect(() => {
    if (mode !== 'disk' || plan || planning) return;
    const req = ++planReq.current;
    setPlanning(true);
    setPlanErr('');
    api
      .plan(rows, allRows)
      .then((p) => {
        if (req === planReq.current) setPlan(p);
      })
      .catch((e) => {
        if (req === planReq.current) setPlanErr(String(e?.message || e));
      })
      .finally(() => {
        if (req === planReq.current) setPlanning(false);
      });
  }, [mode]);

  useEffect(() => setConfirmed(false), [mode, enabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'running') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onClose]);

  const sum = useMemo(() => (plan ? summarizePlan(plan, enabled) : null), [plan, enabled]);

  const trashNote = !plan
    ? ''
    : plan.trash
    ? t('del.trashOn')
    : plan.noTrashReason === 'os'
    ? t('del.trashOffOs')
    : plan.noTrashReason === 'paths'
    ? t('del.trashOffPaths')
    : t('del.trashOffBrowser');

  const ids = rows.map((r) => r.id);

  const runDb = () => {
    onRemoveRows(ids);
    api.forget(ids, 'db');
    setResult({ text: tf('del.doneDb', { count: ids.length }), failed: '', ok: true });
    setPhase('done');
    onDone?.();
  };

  const runDisk = async () => {
    if (!plan || !sum) return;
    setPhase('running');
    setProgress({ done: 0, total: sum.count });
    let res: RomDeleteRunSummary;
    try {
      res = await api.run(plan, enabled, (done, total) => setProgress({ done, total }));
    } catch (e: any) {
      setResult({ text: String(e?.message || e), failed: '', ok: false });
      setPhase('done');
      return;
    }
    onRemoveRows(res.removableRowIds);
    api.forget(res.removableRowIds, 'disk');
    const args = { files: res.done.length, size: formatBytes(res.bytes), count: res.removableRowIds.length };
    setResult({
      text: tf(res.mode === 'trash' ? 'del.doneTrash' : 'del.donePerm', args),
      failed: res.failed.length ? tf('del.failed', { count: res.failed.length }) : '',
      ok: res.failed.length === 0,
    });
    setPhase('done');
    onDone?.();
  };

  const toggle = (c: DeleteCategory) =>
    setEnabled((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  const filesOf = (c: DeleteCategory) =>
    plan ? plan.games.flatMap((g) => g.files.filter((f) => categoryOf(f.kind) === c).map((f) => ({ f, title: g.title }))) : [];

  const nothingOnDisk = Boolean(sum && sum.count === 0);
  const canGo =
    phase === 'choose' && (mode === 'db' || (Boolean(plan) && !planning && (nothingOnDisk || confirmed)));

  const radio = (value: 'db' | 'disk', icon: React.ReactNode, label: string, hint: string, danger = false) => (
    <label
      className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
        mode === value
          ? danger
            ? 'border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/40'
            : 'border-accent bg-accent-soft dark:bg-accent-soft-dark'
          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
      }`}
    >
      <input
        type="radio"
        name="aegis-del-mode"
        className="mt-1 accent-current"
        checked={mode === value}
        onChange={() => setMode(value)}
        disabled={phase !== 'choose'}
      />
      <span className="min-w-0">
        <span className={`flex items-center gap-1.5 text-sm font-semibold ${danger ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100'}`}>
          {icon}
          {label}
        </span>
        <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">{hint}</span>
      </span>
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      data-testid="rom-delete-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <Trash2 className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 break-words">
                {one ? tf('del.titleOne', { title: rows[0].title }) : tf('del.title', { count: rows.length })}
              </h3>
              {one && rows[0].relativePath && (
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate" title={rows[0].relativePath}>
                  {rows[0].relativePath}
                </p>
              )}
              {!one && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {rows
                    .slice(0, 4)
                    .map((r) => r.title)
                    .join(' · ')}
                  {rows.length > 4 ? ` · +${rows.length - 4}` : ''}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'running'}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
            aria-label={t('del.close')}
            title={t('del.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          {phase === 'done' && result ? (
            <div className="space-y-2">
              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
                  result.ok
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                }`}
              >
                {result.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                <div>
                  <div>{result.text}</div>
                  {result.failed && <div className="mt-1">{result.failed}</div>}
                </div>
              </div>
            </div>
          ) : (
            <>
              {radio('db', <Database className="w-4 h-4" />, t('del.modeDb'), t('del.modeDbHint'))}
              {radio('disk', <HardDrive className="w-4 h-4" />, t('del.modeDisk'), t('del.modeDiskHint'), true)}

              {mode === 'disk' && (
                <div className="space-y-3">
                  {planning && (
                    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('del.planning')}
                    </div>
                  )}
                  {planErr && <div className="text-sm text-rose-600 dark:text-rose-400">{tf('del.planErr', { err: planErr })}</div>}
                  {plan && sum && (
                    <>
                      <div
                        className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                          plan.trash
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                            : 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 font-semibold'
                        }`}
                      >
                        {plan.trash ? <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                        <span>{trashNote}</span>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                        {DELETE_CATEGORIES.map((c) => {
                          const tot = sum.byCategory[c];
                          if (c !== 'rom' && tot.count === 0) return null;
                          const on = c === 'rom' || enabled.has(c);
                          const list = filesOf(c);
                          return (
                            <div key={c} className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={on}
                                  disabled={c === 'rom'}
                                  onChange={() => toggle(c)}
                                  className="shrink-0"
                                  aria-label={t(`del.cat.${c}`)}
                                />
                                <button
                                  type="button"
                                  onClick={() => setOpen((o) => ({ ...o, [c]: !o[c] }))}
                                  className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                                  title={open[c] ? t('del.hideFiles') : t('del.showFiles')}
                                  disabled={list.length === 0}
                                >
                                  {list.length > 0 &&
                                    (open[c] ? <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />)}
                                  <span className={`text-sm truncate ${on ? 'text-slate-900 dark:text-slate-100 font-medium' : 'text-slate-400 line-through'}`}>
                                    {t(`del.cat.${c}`)}
                                  </span>
                                  {c === 'rom' && <span className="text-[10px] uppercase text-slate-400">{t('del.alwaysOn')}</span>}
                                </button>
                                <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                  {tf('del.files', { count: tot.count, size: formatBytes(tot.size) })}
                                </span>
                              </div>
                              {open[c] && list.length > 0 && (
                                <ul className="mt-1.5 ml-6 max-h-40 overflow-y-auto text-[11px] font-mono text-slate-600 dark:text-slate-300 space-y-0.5">
                                  {list.slice(0, 500).map(({ f }) => (
                                    <li key={f.key} className="flex gap-2">
                                      <span className="truncate flex-1" title={f.display}>
                                        {f.display}
                                      </span>
                                      <span className="shrink-0 text-slate-400">{formatBytes(f.size)}</span>
                                    </li>
                                  ))}
                                  {list.length > 500 && <li className="text-slate-400">… +{list.length - 500}</li>}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {sum.missing > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">{tf('del.missing', { count: sum.missing })}</p>}

                      {plan.kept.length > 0 && (
                        <details className="text-xs text-slate-600 dark:text-slate-300">
                          <summary className="cursor-pointer font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-emerald-600" />
                            {tf('del.kept', { count: plan.kept.length })}
                          </summary>
                          <ul className="mt-1 ml-5 max-h-32 overflow-y-auto font-mono text-[11px] space-y-0.5">
                            {plan.kept.slice(0, 300).map((k) => (
                              <li key={k.file.key} className="truncate" title={k.file.display}>
                                {k.file.display}{' '}
                                <span className="text-slate-400 font-sans">
                                  — {tf(k.reason === 'used' ? 'del.keptUsed' : 'del.keptName', { by: k.by })}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}

                      {!nothingOnDisk && (
                        <label className="flex items-start gap-2 text-sm font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={confirmed}
                            onChange={(e) => setConfirmed(e.target.checked)}
                            data-testid="rom-delete-confirm"
                          />
                          <span>
                            {tf(plan.trash ? 'del.confirmDisk' : 'del.confirmDiskForever', {
                              count: sum.count,
                              size: formatBytes(sum.size),
                            })}
                          </span>
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
          {phase === 'running' && (
            <span className="mr-auto flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <Loader2 className="w-4 h-4 animate-spin" />
              {tf('del.running', { done: progress.done, total: progress.total })}
            </span>
          )}
          {phase === 'done' ? (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-semibold cursor-pointer"
            >
              {t('del.close')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={phase === 'running'}
                className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold cursor-pointer disabled:opacity-40"
              >
                {t('del.cancel')}
              </button>
              <button
                type="button"
                disabled={!canGo}
                onClick={() => (mode === 'db' || nothingOnDisk ? runDb() : void runDisk())}
                data-testid="rom-delete-go"
                className={`h-9 px-4 rounded-lg text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  mode === 'disk' && !nothingOnDisk ? 'bg-rose-600 hover:bg-rose-700' : 'bg-accent hover:bg-accent-hover'
                }`}
              >
                {mode === 'disk' && !nothingOnDisk ? <Trash2 className="w-4 h-4" /> : <Database className="w-4 h-4" />}
                {mode === 'db' || nothingOnDisk ? t('del.goDb') : tf('del.goDisk', { count: sum?.count ?? 0 })}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

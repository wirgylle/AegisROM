import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Layers, FolderTree, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import {
  DUP_BACKUP_DIR,
  conflictCount,
  isRemoval,
  type ConflictPolicy,
  type TransferMode,
  planHasWork,
  sortPlanItems,
  summarizeFilePlan,
  type FilePlan,
} from '../utils/filePlan';
import { formatBytes } from '../utils/romDelete';

// Окно «Что изменится» перед раскладкой по папкам и 1G1R. Ничего не делает само:
// кнопка подтверждения возвращает выбор (оставлять ли резервную копию), отмена ничего не меняет.
// "What will change" window before sorting and 1G1R. Does nothing by itself: the confirm button
// returns the choice (whether to keep a backup), cancel changes nothing.

const LIST_LIMIT = 300;

export interface FileOpsPlanChoice {
  keepBackup: boolean;
  /** Переместить или скопировать (только если план спрашивает). / Move or copy (when the plan asks). */
  transfer?: TransferMode;
  /** Что делать с совпадающими именами. / What to do with name clashes. */
  onConflict?: ConflictPolicy;
}

interface FileOpsPlanModalProps {
  plan: FilePlan | null;
  onConfirm: (choice: FileOpsPlanChoice) => void;
  onCancel: () => void;
}

export const FileOpsPlanModal: React.FC<FileOpsPlanModalProps> = ({ plan, onConfirm, onCancel }) => {
  const { t, tf } = useI18n();
  const [keepBackup, setKeepBackup] = useState(true);
  const [transfer, setTransfer] = useState<TransferMode>('move');
  const [onConflict, setOnConflict] = useState<ConflictPolicy>('keepBoth');
  const items = useMemo(() => (plan ? sortPlanItems(plan.items) : []), [plan]);
  const summary = useMemo(() => (plan ? summarizeFilePlan(plan) : null), [plan]);

  useEffect(() => {
    if (plan) {
      setKeepBackup(plan.keepBackup);
      setTransfer('move');
      setOnConflict('keepBoth');
    }
  }, [plan]);

  useEffect(() => {
    if (!plan) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plan, onCancel]);

  if (!plan || !summary) return null;

  const removals = summary.dups + summary.junk;
  const deleting = removals > 0 && !keepBackup;
  const hasWork = planHasWork(plan);
  const isG1R = plan.op === 'g1r';
  const conflicts = conflictCount(plan);
  const size = formatBytes(summary.removeBytes);

  const confirmLabel = isG1R
    ? deleting
      ? tf('plan.confirm.g1rDelete', { count: removals })
      : tf('plan.confirm.g1rBackup', { count: removals, dir: DUP_BACKUP_DIR })
    : plan.askTransfer && plan.items.length > 0
    ? tf(transfer === 'copy' ? 'plan.confirm.copy' : 'plan.confirm.move', { count: plan.items.length })
    : plan.items.length > 0
    ? tf('plan.confirm.sort', { count: plan.items.length })
    : t('plan.confirm.sortSteps');
  const showConfirm = isG1R ? removals > 0 : hasWork;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      data-modal="file-plan"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            {isG1R ? (
              <Layers className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            ) : (
              <FolderTree className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 break-words">
                {tf(isG1R ? 'plan.title.g1r' : plan.op === 'transfer' ? 'plan.title.transfer' : plan.op === 'split' ? 'plan.title.split' : 'plan.title.sort', { root: plan.root })}
              </h3>
              {isG1R && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('plan.g1r.what')}</p>}
            </div>
          </div>
          <button onClick={onCancel} aria-label={t('plan.cancel')} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-3 space-y-3 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {t('plan.nothingYet')}
          </p>

          {isG1R ? (
            removals > 0 ? (
              <div className="space-y-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {summary.dups > 0 && <p>{tf('plan.found', { count: summary.dups, size })}</p>}
                {summary.junk > 0 && <p>{tf('plan.junkFound', { count: summary.junk })}</p>}
              </div>
            ) : (
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('plan.noDups')}</p>
            )
          ) : !hasWork ? (
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('plan.noChanges')}</p>
          ) : (
            <ul className="space-y-0.5 text-slate-800 dark:text-slate-200">
              {summary.moves > 0 && <li>• {tf('plan.sum.moves', { count: summary.moves })}</li>}
              {summary.renames > 0 && <li>• {tf('plan.sum.renames', { count: summary.renames })}</li>}
              {summary.multiDisc > 0 && <li>• {tf('plan.sum.multiDisc', { count: summary.multiDisc })}</li>}
              {removals > 0 && (
                <li className={deleting ? 'text-rose-700 dark:text-rose-400 font-bold' : ''}>
                  •{' '}
                  {deleting
                    ? tf('plan.sum.dupsDelete', { count: removals, size })
                    : tf('plan.sum.dupsBackup', { count: removals, size, dir: DUP_BACKUP_DIR })}
                </li>
              )}
              {plan.inPlace > 0 && (
                <li className="text-slate-500 dark:text-slate-400">• {tf('plan.sum.inPlace', { count: plan.inPlace })}</li>
              )}
            </ul>
          )}

          {plan.followUps.length > 0 && (
            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-bold">{t('plan.after')}</span>
              <ul className="mt-0.5 space-y-0.5">
                {plan.followUps.map((f) => (
                  <li key={f}>• {t(`plan.follow.${f}`)}</li>
                ))}
              </ul>
            </div>
          )}

          {plan.askTransfer && plan.items.length > 0 && (
            <fieldset className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1" data-plan="transfer">
              <legend className="px-1 font-bold text-slate-700 dark:text-slate-300">{t('plan.transfer.title')}</legend>
              {(['move', 'copy'] as TransferMode[]).map((m) => (
                <label key={m} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="plan-transfer" checked={transfer === m} onChange={() => setTransfer(m)} className="accent-blue-600" />
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{t(`plan.transfer.${m}`)}</span>
                </label>
              ))}
            </fieldset>
          )}

          {conflicts > 0 && (
            <fieldset className="p-2 rounded-lg border border-amber-300 dark:border-amber-700 space-y-1" data-plan="conflict">
              <legend className="px-1 font-bold text-amber-800 dark:text-amber-300">{tf('plan.conflict.title', { count: conflicts })}</legend>
              {(['keepBoth', 'replace', 'skip'] as ConflictPolicy[]).map((c) => (
                <label key={c} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="plan-conflict" checked={onConflict === c} onChange={() => setOnConflict(c)} className="accent-amber-600" />
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{t(`plan.conflict.${c}`)}</span>
                </label>
              ))}
            </fieldset>
          )}

          {removals > 0 && (
            <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg border border-slate-200 dark:border-slate-700">
              <input
                type="checkbox"
                checked={keepBackup}
                onChange={(e) => setKeepBackup(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 accent-emerald-600 shrink-0"
                data-plan="keep-backup"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {tf('plan.keepBackup', { dir: DUP_BACKUP_DIR })}
              </span>
            </label>
          )}

          {deleting && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 font-bold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{t('plan.deleteWarn')}</span>
            </div>
          )}

          {items.length > 0 && (
            <details open={isG1R} className="border-t border-slate-100 dark:border-slate-800 pt-2">
              <summary className="cursor-pointer font-bold text-slate-700 dark:text-slate-300">
                {tf('plan.list', { count: items.length })}
              </summary>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
                {items.slice(0, LIST_LIMIT).map((it, idx) => {
                  const removal = isRemoval(it.kind);
                  return (
                    <li key={`${idx}-${it.from}`} className="p-1.5 rounded-md bg-slate-50 dark:bg-slate-800/50 break-all">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`font-sans font-bold px-1.5 rounded ${
                            removal
                              ? deleting
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
                          }`}
                        >
                          {t(`plan.kind.${it.kind}`)}
                        </span>
                        <span className="text-slate-800 dark:text-slate-200">{it.from}</span>
                        {it.conflict && (
                          <span className="font-sans font-bold px-1.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                            {t('plan.conflict.badge')}
                          </span>
                        )}
                        {(removal ? !deleting && it.backupTo : it.to) && (
                          <>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="text-slate-600 dark:text-slate-300">{removal ? it.backupTo : it.to}</span>
                          </>
                        )}
                        {removal && deleting && (
                          <span className="inline-flex items-center gap-0.5 font-sans font-bold text-rose-700 dark:text-rose-400">
                            <Trash2 className="w-3 h-3" /> {t('plan.deleted')}
                          </span>
                        )}
                      </div>
                      {removal && it.kept && (
                        <div className="text-emerald-700 dark:text-emerald-400">{tf('plan.kept', { path: it.kept })}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {items.length > LIST_LIMIT && (
                <p className="mt-1 text-slate-500 dark:text-slate-400">{tf('plan.listMore', { count: items.length - LIST_LIMIT })}</p>
              )}
            </details>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {showConfirm ? t('plan.cancel') : t('plan.close')}
          </button>
          {showConfirm && (
            <button
              onClick={() => onConfirm({ keepBackup, ...(plan.askTransfer ? { transfer } : {}), ...(conflicts > 0 ? { onConflict } : {}) })}
              data-plan="confirm"
              className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white ${
                deleting ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

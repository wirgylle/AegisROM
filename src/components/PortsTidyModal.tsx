import React, { useEffect, useState } from 'react';
import { CheckCircle2, FolderInput, Loader2, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { PortsTidyPlan, PortsTidyResult } from '../utils/portsFolder';

// «Порядок в папке портов»: сначала план (что куда, какие заметки), потом перенос по «Перенести».
// Ничего не удаляется: файлы переезжают в roms/ports, заметки — в корзину (только с галочкой и корзиной).
// "Tidy the ports folder": the plan first (what goes where, which notes), then the move on "Move".
// Nothing is deleted: files move into roms/ports, notes go to the Recycle Bin (only when ticked and available).

export interface PortsTidyPlanInfo {
  plan: PortsTidyPlan;
  /** Куда: путь roms/ports для показа. / The roms/ports path for display. */
  target: string;
  /** Есть корзина и пути у заметок. / A Recycle Bin and paths for the notes. */
  trash: boolean;
}

export interface PortsTidyApi {
  plan: () => Promise<PortsTidyPlanInfo | { error: string }>;
  apply: (
    info: PortsTidyPlanInfo,
    opts: { onConflict: 'keepBoth' | 'leave'; trashNotes: boolean },
    onStatus: (text: string) => void
  ) => Promise<{ result: PortsTidyResult; notesTrashed: number }>;
}

export const PortsTidyModal: React.FC<{ api: PortsTidyApi; onClose: () => void }> = ({ api, onClose }) => {
  const { t, tf } = useI18n();
  const [info, setInfo] = useState<PortsTidyPlanInfo | null>(null);
  const [err, setErr] = useState('');
  const [onConflict, setOnConflict] = useState<'keepBoth' | 'leave'>('keepBoth');
  const [trashNotes, setTrashNotes] = useState(true);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [done, setDone] = useState<string>('');

  useEffect(() => {
    let alive = true;
    api
      .plan()
      .then((r) => {
        if (!alive) return;
        if ('error' in r) setErr(r.error);
        else setInfo(r);
      })
      .catch((e) => alive && setErr(String(e?.message || e)));
    return () => {
      alive = false;
    };
    // План строится один раз при открытии: api пересоздаётся на каждый рендер App.
    // The plan is built once on open: api is recreated on every App render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = async () => {
    if (!info) return;
    setRunning(true);
    try {
      const { result, notesTrashed } = await api.apply(info, { onConflict, trashNotes: trashNotes && info.trash }, setStatus);
      setDone(
        tf('pt.done', {
          moved: result.moved,
          dups: result.dupDropped,
          both: result.keptBoth,
          left: result.leftInPlace,
          errors: result.errors,
          notes: notesTrashed,
        })
      );
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setRunning(false);
      setStatus('');
    }
  };

  const nothing = info && info.plan.moves.length === 0 && info.plan.notes.length === 0;
  const btn =
    'px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50';
  const primary =
    'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" data-testid="ports-tidy">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-2">
            <FolderInput className="w-4 h-4 mt-0.5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('pt.title')}</h3>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">{t('pt.desc')}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={running} aria-label={t('pt.close')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!info && !err && (
            <p className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> {t('pt.scanning')}
            </p>
          )}
          {err && <p className="text-rose-600">{err}</p>}
          {info && <p className="font-mono text-[11px] text-slate-500">{tf('pt.target', { path: info.target })}</p>}
          {nothing && (
            <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> {t('pt.nothing')}
            </p>
          )}

          {info && info.plan.moves.length > 0 && (
            <section className="space-y-1.5">
              <h4 className="font-semibold text-slate-900 dark:text-slate-100">{tf('pt.movesHead', { count: info.plan.moves.length })}</h4>
              <ul className="space-y-1 font-mono text-[11px]">
                {info.plan.moves.map((m) => (
                  <li key={m.display} className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/60 break-all">
                    {tf('pt.moveRow', { path: m.display, files: m.files })}
                  </li>
                ))}
              </ul>
              <div className="pt-1 space-y-1">
                <p className="text-slate-500">{t('pt.conflictHead')}</p>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={onConflict === 'keepBoth'} onChange={() => setOnConflict('keepBoth')} disabled={running || !!done} />
                  {t('pt.conflict.keepBoth')}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={onConflict === 'leave'} onChange={() => setOnConflict('leave')} disabled={running || !!done} />
                  {t('pt.conflict.leave')}
                </label>
              </div>
            </section>
          )}

          {info && info.plan.notes.length > 0 && (
            <section className="space-y-1.5">
              <h4 className="font-semibold text-slate-900 dark:text-slate-100">{tf('pt.notesHead', { count: info.plan.notes.length })}</h4>
              <p className="text-slate-500 leading-relaxed">{t('pt.notesDesc')}</p>
              <ul className="max-h-40 overflow-y-auto space-y-0.5 font-mono text-[11px]">
                {info.plan.notes.map((n) => (
                  <li key={n.display} className="break-all">
                    {n.display}
                  </li>
                ))}
              </ul>
              {info.trash ? (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={trashNotes} onChange={(e) => setTrashNotes(e.target.checked)} disabled={running || !!done} />
                  {t('pt.notesCheck')}
                </label>
              ) : (
                <p className="text-amber-700 dark:text-amber-400">{t('pt.notesNoTrash')}</p>
              )}
            </section>
          )}

          {running && (
            <p className="flex items-center gap-2 break-all">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" /> {status}
            </p>
          )}
          {done && (
            <p className="flex items-start gap-2 text-emerald-700 dark:text-emerald-400" data-testid="ports-tidy-done">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {done}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-slate-200 dark:border-slate-800">
          {done || nothing || err ? (
            <button type="button" className={primary} onClick={onClose}>
              {t('pt.close')}
            </button>
          ) : (
            <>
              <button type="button" className={btn} onClick={onClose} disabled={running}>
                {t('pt.cancel')}
              </button>
              <button
                type="button"
                className={primary}
                onClick={apply}
                disabled={!info || running || (info.plan.moves.length === 0 && !(trashNotes && info.trash))}
              >
                {t('pt.apply')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

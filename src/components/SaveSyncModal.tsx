import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, FolderOpen, Loader2, RefreshCw, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { isTransferAvailable, pickLocalFolder } from '../utils/wifiTransfer';
import {
  SaveSyncError,
  type SaveSyncChoice,
  type SaveSyncItem,
  type SaveSyncPlan,
  type SaveSyncResult,
  applySaveSync,
  planSaveSync,
  summarizeChoices,
} from '../utils/saveSync';

// Окно «Синхронизация сохранений»: флешка или папка устройства ↔ библиотека в обе стороны без
// выгрузки сборки. План до применения, выбор по каждому конфликту. Работа — в Go.
// "Sync saves" window: card or device folder ↔ library both ways without a build export.
// Plan before apply, a choice per conflict. The work runs in Go.

interface SaveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Папка сборки, если известна (например, только что выгруженная). / Build folder, if known. */
  initialRoot?: string;
  onAddLog?: (msg: string) => void;
}

const ROOT_KEY = 'aegis.saveSync.root';
const SAVES_KEY = 'aegis.saveSync.savesDir';

function fmtTime(ms?: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return '';
  }
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  return `${Math.round(n / 1024)} KB`;
}

export const SaveSyncModal: React.FC<SaveSyncModalProps> = ({ isOpen, onClose, initialRoot, onAddLog }) => {
  const { t, tf } = useI18n();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [root, setRoot] = useState('');
  const [savesDir, setSavesDir] = useState('');
  const [busy, setBusy] = useState<'' | 'plan' | 'apply'>('');
  const [planId, setPlanId] = useState('');
  const [plan, setPlan] = useState<SaveSyncPlan | null>(null);
  const [choices, setChoices] = useState<Record<string, SaveSyncChoice>>({});
  const [result, setResult] = useState<SaveSyncResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setRoot(initialRoot || localStorage.getItem(ROOT_KEY) || '');
    setSavesDir(localStorage.getItem(SAVES_KEY) || '');
    isTransferAvailable().then((ok) => alive && setAvailable(ok));
    return () => {
      alive = false;
    };
  }, [isOpen, initialRoot]);

  const reset = () => {
    setPlan(null);
    setPlanId('');
    setChoices({});
    setResult(null);
    setError('');
  };

  const errText = (e: unknown) => {
    if (e instanceof SaveSyncError) {
      const key = `ssync.err.${e.code}`;
      const txt = t(key);
      return txt === key ? tf('ssync.err.error', { msg: e.message }) : txt;
    }
    return tf('ssync.err.error', { msg: String((e as any)?.message || e) });
  };

  const buildPlan = async () => {
    if (!root) return;
    reset();
    setBusy('plan');
    try {
      localStorage.setItem(ROOT_KEY, root);
      if (savesDir) localStorage.setItem(SAVES_KEY, savesDir);
      else localStorage.removeItem(SAVES_KEY);
      const d = await planSaveSync(root, savesDir);
      setPlanId(d.planId);
      setPlan(d.plan);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy('');
    }
  };

  const apply = async () => {
    if (!planId) return;
    setBusy('apply');
    setError('');
    try {
      const r = await applySaveSync(planId, choices);
      setResult(r);
      setPlanId('');
      onAddLog?.(`💾 ${tf('ssync.log', { root, to: r.toDevice, from: r.fromDevice, failed: r.failed })}`);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy('');
    }
  };

  const items = plan?.items || [];
  const sum = useMemo(() => summarizeChoices(items, choices), [items, choices]);

  const setAll = (c: SaveSyncChoice) => {
    const next: Record<string, SaveSyncChoice> = { ...choices };
    for (const it of items) if (it.action === 'conflict') next[it.id] = c;
    setChoices(next);
  };

  if (!isOpen) return null;

  const sideLabel = (s?: string) => t(s === 'device' ? 'ssync.side.device' : 'ssync.side.library');

  const choiceOptions = (it: SaveSyncItem): { value: SaveSyncChoice; label: string }[] =>
    it.action === 'conflict'
      ? [
          { value: 'newer', label: tf('ssync.c.newer', { side: sideLabel(it.newer) }) },
          { value: 'library', label: t('ssync.c.library') },
          { value: 'device', label: t('ssync.c.device') },
          { value: 'skip', label: t('ssync.c.skip') },
        ]
      : [
          { value: 'newer', label: t('ssync.c.copy') },
          { value: 'skip', label: t('ssync.c.skip') },
        ];

  const fileCell = (time?: number, size?: number, newer?: boolean, extra?: string) =>
    time ? (
      <div className={newer ? 'font-semibold text-emerald-700 dark:text-emerald-300' : ''}>
        <div>{fmtTime(time)}</div>
        <div className="text-[10px] text-slate-400">
          {fmtSize(size || 0)}
          {extra ? ` · ${extra}` : ''}
        </div>
      </div>
    ) : (
      <span className="text-slate-400">{t('ssync.missingFile')}</span>
    );

  const folderRow = (
    label: string,
    hint: string,
    value: string,
    set: (v: string) => void,
    optional: boolean
  ) => (
    <div className="space-y-1">
      <div className="font-semibold">{label}</div>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">
          {value || t('ssync.none')}
        </div>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={async () => {
            const p = await pickLocalFolder(label);
            if (p) {
              set(p);
              reset();
            }
          }}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          {t('ssync.pick')}
        </button>
        {optional && value && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => {
              set('');
              reset();
            }}
            className="px-2 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            {t('ssync.clear')}
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <ArrowLeftRight className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{t('ssync.title')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('ssync.subtitle')}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label={t('ssync.close')} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4 text-xs text-slate-700 dark:text-slate-200">
          {available === null && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
          {available === false && (
            <p className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t('ssync.noBackend')}
            </p>
          )}
          {available && (
            <>
              {folderRow(t('ssync.root'), t('ssync.rootHint'), root, setRoot, false)}
              {folderRow(t('ssync.savesDir'), t('ssync.savesDirHint'), savesDir, setSavesDir, true)}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!root || Boolean(busy)}
                  onClick={buildPlan}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busy === 'plan' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {busy === 'plan' ? t('ssync.planning') : t('ssync.plan')}
                </button>
              </div>

              {error && (
                <p className="flex items-start gap-2 text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {error}
                </p>
              )}

              {plan && (
                <div className="space-y-2">
                  <p className="text-slate-500 dark:text-slate-400">
                    {tf('ssync.summary', { links: plan.links, roms: plan.roms, missing: plan.missing, same: plan.same })}
                  </p>
                  {items.length === 0 && !result && (
                    <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      {t('ssync.empty')}
                    </p>
                  )}
                  {items.some((i) => i.action === 'conflict') && !result && (
                    <div className="flex flex-wrap gap-1.5">
                      {(['newer', 'library', 'device'] as SaveSyncChoice[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setAll(c)}
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {t(c === 'newer' ? 'ssync.allNewer' : c === 'library' ? 'ssync.allLibrary' : 'ssync.allDevice')}
                        </button>
                      ))}
                    </div>
                  )}
                  {items.length > 0 && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500">
                          <tr>
                            <th className="px-2.5 py-1.5">{t('ssync.col.game')}</th>
                            <th className="px-2.5 py-1.5">{t('ssync.col.library')}</th>
                            <th className="px-2.5 py-1.5">{t('ssync.col.device')}</th>
                            <th className="px-2.5 py-1.5">{t('ssync.col.choice')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((it) => (
                            <tr key={it.id} className="border-t border-slate-100 dark:border-slate-800 align-top">
                              <td className="px-2.5 py-1.5 max-w-[260px]">
                                <div className="truncate font-medium" title={it.rom}>
                                  {it.rom.split('/').pop()}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {it.suffix} · {t(`ssync.a.${it.action}`)}
                                </div>
                                {it.clockSuspect && (
                                  <div className="text-[10px] text-amber-700 dark:text-amber-400 flex items-start gap-1 mt-0.5">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    {t('ssync.clock')}
                                  </div>
                                )}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {fileCell(it.libTime, it.libSize, it.action === 'conflict' && it.newer === 'library')}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap" title={it.devPath}>
                                {fileCell(
                                  it.devTime,
                                  it.devSize,
                                  it.action === 'conflict' && it.newer === 'device',
                                  it.devInSavesDir ? t('ssync.inSavesDir') : ''
                                )}
                              </td>
                              <td className="px-2.5 py-1.5">
                                <select
                                  disabled={Boolean(result) || Boolean(busy)}
                                  value={choices[it.id] || 'newer'}
                                  onChange={(e) => setChoices({ ...choices, [it.id]: e.target.value as SaveSyncChoice })}
                                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                                >
                                  {choiceOptions(it).map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {items.length > 0 && <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('ssync.history')}</p>}
                </div>
              )}

              {result && (
                <div className="space-y-1">
                  <p className="flex items-start gap-2 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {tf('ssync.done', {
                      to: result.toDevice,
                      from: result.fromDevice,
                      skipped: result.skipped,
                      changed: result.changed,
                      failed: result.failed,
                    })}
                  </p>
                  {(result.errors || []).map((e, i) => (
                    <p key={i} className="text-rose-700 dark:text-rose-400 font-mono text-[11px]">
                      {e.path}: {e.message}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t('ssync.close')}
          </button>
          {plan && !result && items.length > 0 && (
            <button
              type="button"
              disabled={Boolean(busy) || !planId || sum.toDevice + sum.fromDevice === 0}
              onClick={apply}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busy === 'apply' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {busy === 'apply' ? t('ssync.applying') : tf('ssync.apply', { to: sum.toDevice, from: sum.fromDevice })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

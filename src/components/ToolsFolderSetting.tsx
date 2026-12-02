import React, { useCallback, useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, FolderOpen, Loader2, RefreshCw, Wrench } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { StorageModeSetting as StorageMode } from '../utils/appSettings';
import { getActiveStorageLayout, type ActiveStorageLayout } from '../utils/storageLayout';
import {
  TOOLS_CHANGED_EVENT,
  fetchToolsStatus,
  nativeDirPath,
  rootToolsPathOf,
  setToolsDir,
  type ToolsStatus,
} from '../utils/toolsDir';

// «Настройки → Хранение»: папка утилит (tools) и найден ли chdman.
// Settings → Storage: the tools folder and whether chdman was found.

interface Props {
  mode: StorageMode;
  /** Корень единой папки из черновика настроек. / Single-folder root from the settings draft. */
  layout: ActiveStorageLayout | null;
}

const btn =
  'h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-50';

export function ToolsFolderSetting({ mode, layout }: Props) {
  const { t, tf } = useI18n();
  const [status, setStatus] = useState<ToolsStatus | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true);
    const st = await fetchToolsStatus();
    setStatus(st);
    setChecked(true);
    setBusy(false);
  }, []);

  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    window.addEventListener(TOOLS_CHANGED_EVENT, on);
    return () => window.removeEventListener(TOOLS_CHANGED_EVENT, on);
  }, [refresh]);

  const pickManual = async () => {
    setError('');
    let dir: any;
    try {
      dir = await (window as any).showDirectoryPicker({ mode: 'read', id: 'aegis-tools' });
    } catch (err: any) {
      if (err?.name !== 'AbortError') setError(tf('extTools.error', { err: String(err?.message || err) }));
      return;
    }
    const path = nativeDirPath(dir);
    if (!path) {
      setError(t('extTools.nativeOnly'));
      return;
    }
    setBusy(true);
    try {
      setStatus(await setToolsDir('manual', path));
    } catch (err: any) {
      setError(tf('extTools.error', { err: String(err?.message || err) }));
    } finally {
      setBusy(false);
    }
  };

  const clearManual = async () => {
    setError('');
    setBusy(true);
    try {
      setStatus(await setToolsDir('manual', ''));
    } catch (err: any) {
      setError(tf('extTools.error', { err: String(err?.message || err) }));
    } finally {
      setBusy(false);
    }
  };

  const unified = mode === 'unified';
  const rootPath = unified ? rootToolsPathOf(layout) || (layout ? `${layout.root.name}/tools` : '') : '';
  const pendingRoot = unified && layout && getActiveStorageLayout()?.root !== layout.root;
  const folder = unified ? rootPath : status?.manualToolsDir || '';
  const native = Boolean(status);

  return (
    <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
      <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
        <Wrench className="w-4 h-4 text-accent dark:text-accent-dark" />
        {t('extTools.title')}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('extTools.desc')}</p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('extTools.folder')}:</span>
        <span className="min-w-0 max-w-full truncate text-xs font-mono text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-md px-2 py-1">
          {folder || t('extTools.folder.none')}
        </span>
        {!unified && native && (
          <>
            <button type="button" onClick={pickManual} disabled={busy} className={btn}>
              <FolderOpen className="w-3.5 h-3.5" />
              {folder ? t('extTools.folder.change') : t('extTools.folder.pick')}
            </button>
            {folder && (
              <button type="button" onClick={clearManual} disabled={busy} className={btn}>
                {t('extTools.folder.clear')}
              </button>
            )}
          </>
        )}
        {native && (
          <button type="button" onClick={() => void refresh()} disabled={busy} className={btn}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {t('extTools.recheck')}
          </button>
        )}
      </div>
      {!unified && <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('extTools.folder.separateHint')}</p>}
      {pendingRoot && <p className="text-[11px] text-amber-700 dark:text-amber-400">{t('extTools.folder.applyHint')}</p>}

      {checked && !native && <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('extTools.nativeOnly')}</p>}
      {status &&
        (status.chdmanAvailable ? (
          <div className="text-xs text-emerald-700 dark:text-emerald-400 flex gap-1.5">
            <CircleCheck className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-all">
              {tf('extTools.chdman.found', { path: status.chdmanPath })}
              {status.chdmanSource && (
                <span className="block text-slate-600 dark:text-slate-400">
                  {tf('extTools.chdman.source', { source: t(`extTools.src.${status.chdmanSource}`) })}
                </span>
              )}
            </span>
          </div>
        ) : (
          <div className="text-xs text-amber-700 dark:text-amber-400 flex gap-1.5">
            <CircleAlert className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-all">
              {tf('extTools.chdman.missing', { exe: status.chdmanExe, dir: folder || status.toolsDir })}
            </span>
          </div>
        ))}
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 flex gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

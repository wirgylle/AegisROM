import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import type { LaunchIssueCode } from '../utils/emulatorLaunch';

// Окно «Игра не запустилась»: что именно не так и куда идти. Показывается только при проблеме,
// удачный запуск идёт без окон. / "Could not start the game": what is wrong and where to go.
// Shown only on a problem; a good launch has no windows at all.

export interface GameLaunchIssue {
  code: LaunchIssueCode;
  title: string;
  console: string;
  emu: string;
  error?: string;
  biosDir?: string;
  tried?: string[];
}

interface Props {
  issue: GameLaunchIssue;
  onClose: () => void;
  onOpenEmulators: () => void;
  onOpenBios: () => void;
  onRunAnyway: () => void;
  onPickFile: () => void;
}

export const GameLaunchIssueDialog: React.FC<Props> = ({ issue, onClose, onOpenEmulators, onOpenBios, onRunAnyway, onPickFile }) => {
  const { t, tf } = useI18n();
  const btn =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer';
  const primary =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer';

  let body: React.ReactNode;
  let actions: React.ReactNode;
  if (issue.code === 'emu_missing') {
    body = <p>{tf('gl.emuMissing', { console: issue.console })}</p>;
    actions = (
      <button type="button" className={primary} onClick={onOpenEmulators} data-testid="gl-open-emus">
        {t('gl.openEmus')}
      </button>
    );
  } else if (issue.code === 'bios_missing') {
    body = (
      <div className="space-y-2">
        <p>{tf('gl.biosMissing', { emu: issue.emu, console: issue.console })}</p>
        {issue.biosDir && <p className="text-slate-500 dark:text-slate-400 break-all">{tf('gl.biosWhere', { dir: issue.biosDir })}</p>}
        <p>{t('gl.biosHint')}</p>
      </div>
    );
    actions = (
      <>
        <button type="button" className={btn} onClick={onRunAnyway} data-testid="gl-run-anyway">
          {t('gl.runAnyway')}
        </button>
        <button type="button" className={primary} onClick={onOpenBios} data-testid="gl-open-bios">
          {t('gl.openBios')}
        </button>
      </>
    );
  } else if (issue.code === 'rom_missing') {
    body = (
      <div className="space-y-2">
        <p>{t('gl.romMissing')}</p>
        {issue.tried && issue.tried.length > 0 && (
          <div>
            <p className="text-slate-500 dark:text-slate-400">{t('gl.romTried')}</p>
            <ul className="mt-1 max-h-32 overflow-auto font-mono text-[11px] break-all">
              {issue.tried.slice(0, 8).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
    actions = (
      <button type="button" className={btn} onClick={onPickFile} data-testid="gl-pick-file">
        {t('gl.pickFile')}
      </button>
    );
  } else {
    body = <p className="text-rose-600">{tf('gl.startFailed', { err: issue.error || '?' })}</p>;
    actions = (
      <button type="button" className={btn} onClick={onOpenEmulators}>
        {t('gl.openEmus')}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" data-testid="game-launch-issue">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('gl.title')}</h3>
              <p className="text-slate-500 dark:text-slate-400">
                {issue.title} · {issue.emu}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('gl.close')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 leading-relaxed">{body}</div>
        <div className="flex flex-wrap justify-end gap-2 p-4 border-t border-slate-200 dark:border-slate-800">
          <button type="button" className={btn} onClick={onClose}>
            {t('gl.close')}
          </button>
          {actions}
        </div>
      </div>
    </div>
  );
};

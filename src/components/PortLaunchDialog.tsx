import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FolderOpen, Loader2, MonitorPlay, X } from 'lucide-react';
import { useI18n } from '../i18n/translations';

// Запуск порта PortMaster на ПК (aegisapi/portlaunch.go). Окна выбора файла нет: порт на Godot/LÖVE
// открывается движком, остальные — объяснение, что порт только для приставки, и «Открыть папку порта».
// Running a PortMaster port on the PC. No file picker: Godot/LÖVE ports open in the engine, the rest get
// a plain explanation that the port runs only on a handheld, plus "Open the port folder".

export interface PortLaunchTarget {
  title: string;
  /** Путь скрипта от корня ромов: ports/<имя>.sh. / The script path from the ROM root. */
  relativePath: string;
  romFileName?: string;
  /** Абсолютные пути-кандидаты скрипта (portLaunchCandidates). / Absolute script candidates. */
  paths?: string[];
}

interface PortLaunchResponse {
  ok?: boolean;
  code?: 'not-found' | 'linux-only' | 'no-engine' | 'start-failed';
  engine?: 'godot' | 'love' | '';
  emulatorId?: string;
  scriptPath?: string;
  /** Где Go искал скрипт (not-found). / Where Go looked for the script. */
  checked?: string[];
  commandLine?: string;
  error?: string;
}

interface PortLaunchDialogProps {
  target: PortLaunchTarget;
  isNative: boolean;
  libraryPath: string;
  onClose: () => void;
  onAddLog?: (msg: string) => void;
  /** Новый путь к движку сохранён — обновить настройки эмуляторов. / An engine path was saved. */
  onEmulatorPathSaved?: (emulatorId: string, exePath: string) => void;
}

const DOWNLOAD: Record<string, string> = {
  godot: 'https://godotengine.org/download/archive/',
  love: 'https://love2d.org/',
};

export const PortLaunchDialog: React.FC<PortLaunchDialogProps> = ({
  target,
  isNative,
  libraryPath,
  onClose,
  onAddLog,
  onEmulatorPathSaved,
}) => {
  const { t, tf } = useI18n();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<PortLaunchResponse | null>(null);

  const run = useCallback(async () => {
    if (!isNative) return;
    setBusy(true);
    try {
      const resp = await fetch('/api/native/ports/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relativePath: target.relativePath,
          romFileName: target.romFileName || '',
          paths: target.paths || [],
          libraryPath,
        }),
      });
      const data: PortLaunchResponse = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
      setRes(data);
      if (data.ok) {
        onAddLog?.(
          tf('pl.log.ok', {
            title: target.title,
            engine: data.engine === 'godot' ? 'Godot' : 'LÖVE',
            cmd: data.commandLine || '',
          })
        );
      } else if (data.code === 'linux-only') {
        onAddLog?.(tf('pl.log.linux', { title: target.title }));
      }
    } catch (err) {
      setRes({ ok: false, error: String(err) });
    } finally {
      setBusy(false);
    }
  }, [isNative, libraryPath, onAddLog, target, tf]);

  // Запуск один раз при открытии (иначе новый onAddLog у родителя запускал бы игру повторно).
  // Run once on open (a new parent onAddLog would otherwise start the game again).
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reveal = async () => {
    if (!res?.scriptPath) return;
    try {
      await fetch('/api/native/romcheck/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: res.scriptPath }),
      });
    } catch {}
  };

  const pickEngine = async () => {
    if (!res?.emulatorId) return;
    try {
      const resp = await fetch('/api/native/emulators/browse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emulatorId: res.emulatorId,
          emulatorName: res.engine === 'godot' ? 'Godot' : 'LÖVE (love.exe)',
        }),
      });
      const data = await resp.json().catch(() => null);
      if (data?.ok && data.exePath) {
        onEmulatorPathSaved?.(res.emulatorId, data.exePath);
        await run();
      }
    } catch {}
  };

  const engineName = res?.engine === 'godot' ? 'Godot' : 'LÖVE';
  const btn =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800';
  const primary =
    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700';

  const linuxOnly = (
    <div className="space-y-2" data-testid="port-launch-linux">
      <p className="font-semibold text-slate-800 dark:text-slate-100">{t('pl.linuxTitle')}</p>
      <p>{t('pl.linuxText')}</p>
      <p className="text-slate-500 dark:text-slate-400">{t('pl.linuxPcHint')}</p>
    </div>
  );

  let body: React.ReactNode = null;
  if (!isNative) {
    body = (
      <div className="space-y-2">
        <p>{t('pl.browser')}</p>
      </div>
    );
  } else if (busy && !res) {
    body = (
      <p className="flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> {t('pl.checking')}
      </p>
    );
  } else if (res?.ok) {
    body = <p data-testid="port-launch-ok">{res.engine === 'godot' ? t('pl.okGodot') : t('pl.okLove')}</p>;
  } else if (res?.code === 'linux-only') {
    body = linuxOnly;
  } else if (res?.code === 'no-engine') {
    body = (
      <div className="space-y-2" data-testid="port-launch-engine">
        <p>{res.engine === 'godot' ? t('pl.noEngineGodot') : t('pl.noEngineLove')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} onClick={pickEngine}>
            {res.engine === 'godot' ? t('pl.pickGodot') : t('pl.pickLove')}
          </button>
          <a className={btn} href={DOWNLOAD[res.engine || 'godot']} target="_blank" rel="noreferrer">
            <ExternalLink className="w-3.5 h-3.5" /> {t('pl.download')} {engineName}
          </a>
        </div>
      </div>
    );
  } else if (res?.code === 'not-found') {
    body = (
      <div className="space-y-2" data-testid="port-launch-missing">
        <p>{tf('pl.notFoundFile', { file: target.romFileName || target.relativePath.split('/').pop() || '?' })}</p>
        {res.checked && res.checked.length > 0 && (
          <div>
            <p className="text-slate-500 dark:text-slate-400">{t('pl.checked')}</p>
            <ul className="mt-1 max-h-32 overflow-auto font-mono text-[11px] break-all" data-testid="port-launch-checked">
              {res.checked.slice(0, 8).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        <p>{t('pl.notFound')}</p>
      </div>
    );
  } else if (res) {
    body = <p className="text-rose-600">{tf('pl.err', { err: res.error || res.code || '?' })}</p>;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <MonitorPlay className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('pl.title')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{target.title}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('pl.close')} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 leading-relaxed">{body}</div>
        <div className="flex flex-wrap justify-end gap-2 p-4 border-t border-slate-200 dark:border-slate-800">
          {res?.scriptPath && (
            <button type="button" className={btn} onClick={reveal}>
              <FolderOpen className="w-3.5 h-3.5" /> {t('pl.openFolder')}
            </button>
          )}
          {isNative && res && !res.ok && res.code !== 'linux-only' && (
            <button type="button" className={btn} onClick={() => void run()} disabled={busy}>
              {t('pl.retry')}
            </button>
          )}
          <button type="button" className={primary} onClick={onClose}>
            {t('pl.close')}
          </button>
        </div>
      </div>
    </div>
  );
};

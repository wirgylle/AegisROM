import React, { useEffect, useState } from 'react';
import { Database, HardDrive } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { getDataLocation, subscribeDataLocation, type DataLocation } from '../core/dataLocation';

// Где база: режим данных (установленная / портабельная / отдельный профиль), папка данных
// приложения и открытый файл библиотеки. compact — одна строка под выбором базы.
// Where the database is: data mode, the app data folder and the open library file.
// compact is one line under the database picker.

export function useDataLocation(): DataLocation {
  const [loc, setLoc] = useState<DataLocation>(() => getDataLocation());
  useEffect(() => subscribeDataLocation(setLoc), []);
  return loc;
}

export function DataLocationInfo({ compact = false, dbPath }: { compact?: boolean; dbPath?: string }) {
  const { t } = useI18n();
  const loc = useDataLocation();
  const file = dbPath || loc.libraryFile;
  const modeLabel = t(`dataloc.mode.${loc.mode}`);
  const badgeCls =
    loc.mode === 'portable'
      ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
      : loc.mode === 'custom'
      ? 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200'
      : 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200';

  if (compact) {
    return (
      <div
        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 min-w-0"
        title={loc.appDir ? `${t('dataloc.appDir')}: ${loc.appDir}` : undefined}
        data-testid="data-location"
      >
        <span className={`px-1.5 py-0.5 rounded font-semibold ${badgeCls}`}>{modeLabel}</span>
        <span className="truncate min-w-0">
          {t('dataloc.file')}: <span className="font-mono">{file || t('dataloc.fileNone')}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2 text-xs" data-testid="data-location">
      <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
        <Database className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
        {t('dataloc.title')}
        <span className={`ml-1 px-1.5 py-0.5 rounded font-semibold ${badgeCls}`}>{modeLabel}</span>
      </div>
      <div className="text-slate-600 dark:text-slate-400">{t(`dataloc.modeDesc.${loc.mode}`)}</div>
      <div className="grid grid-cols-[auto,1fr] gap-x-2 gap-y-1">
        <span className="text-slate-500">{t('dataloc.file')}</span>
        <span className="font-mono break-all text-slate-800 dark:text-slate-200">{file || t('dataloc.fileNone')}</span>
        {loc.appDir && (
          <>
            <span className="text-slate-500 flex items-center gap-1">
              <HardDrive className="w-3 h-3" />
              {t('dataloc.appDir')}
            </span>
            <span className="font-mono break-all text-slate-800 dark:text-slate-200">{loc.appDir}</span>
          </>
        )}
      </div>
      <div className="text-slate-500 dark:text-slate-400">{t('dataloc.hint')}</div>
    </div>
  );
}

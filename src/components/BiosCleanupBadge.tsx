// Значок «BIOS в базе: N» в панели Библиотеки: записи BIOS, попавшие в базу как игры, убираются по подтверждению.
// "BIOS in database: N" badge in the Library bar: BIOS records that got in as games are removed after a confirm.
import React, { useState } from 'react';
import { Cpu } from 'lucide-react';
import { useI18n } from '../i18n/translations';

export function BiosCleanupBadge({ count, onRemove }: { count: number; onRemove: () => void }) {
  const { t, tf } = useI18n();
  const [confirming, setConfirming] = useState(false);
  if (count <= 0) return null;

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        title={t('bios.cleanup.hint')}
        className="h-8 px-2.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/40"
      >
        <Cpu className="w-3.5 h-3.5" />
        {tf('bios.cleanup.badge', { count })}
      </button>
    );
  }

  return (
    <div
      role="group"
      className="min-h-8 px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100 text-xs inline-flex flex-wrap items-center gap-2 max-w-full"
    >
      <span className="min-w-0">{t('bios.cleanup.hint')}</span>
      <button
        type="button"
        onClick={() => {
          setConfirming(false);
          onRemove();
        }}
        className="h-6 px-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
      >
        {tf('bios.cleanup.confirm', { count })}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="h-6 px-2 rounded-md border border-rose-300 dark:border-rose-700 font-semibold cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/40"
      >
        {t('bios.cleanup.cancel')}
      </button>
    </div>
  );
}
